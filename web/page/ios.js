// serve-sim's side of an iOS screen: the relay gives its address, then the page talks to it directly.
import { usageOf } from './keys.js'

const [TOUCH, BUTTON, KEY, SCROLL] = [0x03, 0x04, 0x06, 0x0b]
const [DESCRIPTION, KEYFRAME, DELTA] = [1, 2, 3]
const [COMMAND, LETTER_V] = [0xe3, 0x19]
// A touch that begins under it is the swipe that goes home.
const HOME_EDGE = 0.97
const BOTTOM = 3
const encoder = new TextEncoder()
const hex = byte => byte.toString(16).padStart(2, '0')

export function iosDevice({ socket, video, signal, fail }) {
  let input = null
  let edge
  const send = (tag, body) => {
    if (input?.readyState !== WebSocket.OPEN) return
    const json = encoder.encode(JSON.stringify(body))
    const message = new Uint8Array(1 + json.length)
    message[0] = tag
    message.set(json, 1)
    input.send(message)
  }
  const held = new Set()
  const turnKey = (down, usage) => {
    down ? held.add(usage) : held.delete(usage)
    send(KEY, { type: down ? 'down' : 'up', usage })
  }
  const shortcut = usage => {
    turnKey(true, COMMAND)
    turnKey(true, usage)
    turnKey(false, usage)
    turnKey(false, COMMAND)
  }

  const readVideo = async url => {
    const answer = await fetch(url, { signal })
    if (!answer.ok) throw Error(`serve-sim answered ${answer.status}`)
    const reader = answer.body.getReader()
    let rest = new Uint8Array(0)
    for (;;) {
      const { value, done } = await reader.read()
      if (done) throw Error('the stream ended')
      const bytes = new Uint8Array(rest.length + value.length)
      bytes.set(rest)
      bytes.set(value, rest.length)
      const view = new DataView(bytes.buffer)
      let at = 0
      while (bytes.length - at >= 5) {
        const size = view.getUint32(at)
        if (bytes.length - at < 4 + size) break
        const payload = bytes.subarray(at + 5, at + 4 + size)
        const tag = bytes[at + 4]
        if (tag === DESCRIPTION) video.configure({ codec: `avc1.${[...payload.subarray(1, 4)].map(hex).join('')}`, description: payload.slice() })
        else if (tag === KEYFRAME || tag === DELTA) video.decode(tag === KEYFRAME, payload)
        at += 4 + size
      }
      rest = bytes.slice(at)
    }
  }

  const connect = ({ url, port, device, token }) => {
    const path = `helper/${device}`
    readVideo(`${url}/${path}/stream.avcc?token=${encodeURIComponent(token)}`).catch(error => {
      if (!signal.aborted) fail(`The screen was lost: ${error.message}.`)
    })
    input = new WebSocket(`ws://127.0.0.1:${port}/${path}/ws`, [`serve-sim.token.${token}`])
    signal.addEventListener('abort', () => input.close())
    input.addEventListener('close', () => fail('The screen was lost.'))
  }

  const paste = text => { if (socket.readyState === WebSocket.OPEN) socket.send(text) }

  return {
    receive() {},
    hear(message) {
      if (message.address) connect(JSON.parse(message.address))
      if (message.pasted) shortcut(LETTER_V)
    },
    touch(phase, { x, y }) {
      if (phase === 'down') edge = y > HOME_EDGE ? BOTTOM : undefined
      send(TOUCH, { type: { down: 'begin', move: 'move', up: 'end' }[phase], x, y, edge })
    },
    scroll(dx, dy, { x, y }) { send(SCROLL, { dx, dy, x, y }) },
    press(button) { send(BUTTON, { button }) },
    key(down, { code, metaKey }) {
      const usage = usageOf(code)
      if (usage === undefined) return false
      // macOS sends no keyup for a key held with Cmd.
      if (metaKey && down) shortcut(usage)
      else if (down || held.has(usage)) turnKey(down, usage)
      return true
    },
    releaseKeys() { for (const usage of held) turnKey(false, usage) },
    paste,
  }
}
