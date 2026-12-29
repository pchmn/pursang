// A device's screen: its H.264 decoded onto a canvas, and the canvas's touches and keys sent back.
import { androidDevice } from './android.js'
import { iosDevice } from './ios.js'

/**
 * Opens a screen. `onPicture` is called at the first frame, `onClosed` once, with why, unless `close` was called.
 */
export function openScreen({ relay, token, platform, id, onPicture, onClosed }) {
  const canvas = document.createElement('canvas')
  canvas.className = 'screen'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', 'Device screen')
  document.body.append(canvas)
  const ink = canvas.getContext('2d', { alpha: false })
  const abort = new AbortController()
  let rect = null
  let closed = false
  let decoder = null
  let pictured = false

  const place = () => {
    const ready = rect && pictured
    canvas.style.visibility = ready ? 'visible' : 'hidden'
    if (!ready) return
    const [x, y, w, h] = rect
    const scale = Math.min(w / canvas.width, h / canvas.height)
    const [width, height] = [canvas.width * scale, canvas.height * scale]
    // As `corner_of` in view/screen.blood.
    const [short, long] = [Math.min(width, height), Math.max(width, height)]
    const radius = short * (long / short < 1.9 ? 0.03 : platform === 'android' ? 0.045 : 0.13)
    Object.assign(canvas.style, { borderRadius: `${radius}px`, left: `${x + (w - width) / 2}px`, top: `${y + (h - height) / 2}px`, width: `${width}px`, height: `${height}px` })
  }

  const end = why => {
    if (closed) return
    closed = true
    abort.abort()
    if (decoder && decoder.state !== 'closed') decoder.close()
    canvas.remove()
    if (why !== undefined) onClosed(why)
  }

  const show = frame => {
    if (closed) return frame.close()
    if (canvas.width !== frame.displayWidth || canvas.height !== frame.displayHeight) {
      canvas.width = frame.displayWidth
      canvas.height = frame.displayHeight
      place()
    }
    ink.drawImage(frame, 0, 0)
    frame.close()
    if (pictured) return
    pictured = true
    onPicture()
    place()
    canvas.focus({ preventScroll: true })
  }

  const video = {
    configure(config) {
      if (closed) return
      if (decoder && decoder.state !== 'closed') decoder.close()
      decoder = new VideoDecoder({ output: show, error: error => end(`The picture could not be read: ${error.message}`) })
      decoder.configure({ optimizeForLatency: true, ...config })
      video.waiting = true
    },
    // A new decoder refuses anything before a key frame.
    waiting: true,
    decode(key, data) {
      if (closed || decoder?.state !== 'configured' || (video.waiting && !key)) return
      video.waiting = false
      decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: performance.now() * 1000, data }))
    },
  }

  const socket = new WebSocket(`${relay}/${platform}/${encodeURIComponent(id)}`, [`pursang.${token}`])
  socket.binaryType = 'arraybuffer'
  abort.signal.addEventListener('abort', () => socket.close())
  const device = (platform === 'ios' ? iosDevice : androidDevice)({ socket, video, signal: abort.signal, fail: end })
  let said = ''
  socket.addEventListener('message', ({ data }) => {
    if (closed) return
    if (typeof data !== 'string') return device.receive(new Uint8Array(data))
    const message = JSON.parse(data)
    if (message.error && !pictured) said = message.error
    device.hear(message)
  })
  socket.addEventListener('close', () => end(said))

  const listen = (type, take, options) => canvas.addEventListener(type, take, { signal: abort.signal, ...options })
  const point = event => {
    const box = canvas.getBoundingClientRect()
    const inside = value => Math.min(1, Math.max(0, value))
    return { x: inside((event.clientX - box.left) / box.width), y: inside((event.clientY - box.top) / box.height), width: canvas.width, height: canvas.height }
  }
  let finger = null
  listen('pointerdown', event => {
    if (event.button !== 0 || finger !== null) return
    finger = event.pointerId
    canvas.setPointerCapture(finger)
    device.touch('down', point(event))
  })
  listen('pointermove', event => { if (event.pointerId === finger) device.touch('move', point(event)) })
  for (const type of ['pointerup', 'pointercancel']) {
    listen(type, event => {
      if (event.pointerId !== finger) return
      finger = null
      device.touch('up', point(event))
    })
  }
  listen('wheel', event => {
    event.preventDefault()
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
    const box = canvas.getBoundingClientRect()
    device.scroll((event.deltaX * unit) / box.width, (event.deltaY * unit) / box.height, point(event))
  }, { passive: false })
  const key = down => event => {
    // Left to the browser, which answers with the `paste` event below.
    if (event.metaKey && event.key.toLowerCase() === 'v') return
    if (device.key(down, event)) event.preventDefault()
  }
  listen('keydown', key(true))
  listen('keyup', key(false))
  listen('blur', () => device.releaseKeys())
  listen('paste', event => {
    event.preventDefault()
    const text = event.clipboardData.getData('text/plain')
    if (text) device.paste(text)
  })

  return {
    close: () => end(),
    place: next => {
      const back = !rect && next && pictured
      rect = next
      place()
      if (back) canvas.focus({ preventScroll: true })
    },
    focus: () => canvas.focus({ preventScroll: true }),
    press: button => {
      device.press(button)
      canvas.focus({ preventScroll: true })
    },
  }
}
