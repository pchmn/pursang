// The page's side of server/ios.blood.
import { usageOf } from './keys.js'

const [TOUCH, KEY, HOME, CHAR] = [1, 2, 3, 4]
const PHASE = { down: 0, move: 1, up: 2 }
const [DESCRIPTION, KEYFRAME] = [1, 2]
const COMMAND = 0xe3
const MODIFIERS = [0xe0, 0xe1, 0xe2, 0xe4, 0xe5, 0xe6]
// A touch that begins under it is the swipe that goes home.
const HOME_EDGE = 0.97
const BOTTOM = 3
const hex = byte => byte.toString(16).padStart(2, '0')

export function iosDevice({ socket, video, signal }) {
  let edge = 0
  const send = data => { if (socket.readyState === WebSocket.OPEN) socket.send(data) }
  const turnTouch = (phase, x, y) => {
    const view = new DataView(new ArrayBuffer(7))
    view.setUint8(0, TOUCH)
    view.setUint8(1, PHASE[phase])
    view.setUint8(2, edge)
    view.setUint16(3, Math.round(x * 0xffff))
    view.setUint16(5, Math.round(y * 0xffff))
    send(view.buffer)
  }
  const wheel = wheelFinger(turnTouch)
  signal.addEventListener('abort', wheel.lift)

  const held = new Set()
  const turnKey = (down, usage) => {
    down ? held.add(usage) : held.delete(usage)
    send(new Uint8Array([KEY, down ? 1 : 0, usage]))
  }

  return {
    hear() {},
    receive(bytes) {
      const payload = bytes.subarray(1)
      if (bytes[0] === DESCRIPTION) video.configure({ codec: `avc1.${[...payload.subarray(1, 4)].map(hex).join('')}`, description: payload.slice() })
      else video.decode(bytes[0] === KEYFRAME, payload)
    },
    touch(phase, { x, y }) {
      if (phase === 'down') {
        wheel.lift()
        edge = y > HOME_EDGE ? BOTTOM : 0
      }
      turnTouch(phase, x, y)
      if (phase === 'up') edge = 0
    },
    scroll: wheel.scroll,
    press() { send(new Uint8Array([HOME])) },
    key(down, { key, code, metaKey, ctrlKey, shiftKey, altKey }) {
      // The server knows which key makes a character in the simulator, whose layout may not be the Mac's.
      if ([...key].length === 1 && key !== ' ') {
        if (!down) return true
        const view = new DataView(new ArrayBuffer(6))
        view.setUint8(0, CHAR)
        view.setUint8(1, metaKey || ctrlKey ? ctrlKey | (shiftKey << 1) | (altKey << 2) | (metaKey << 3) : 0)
        view.setUint32(2, (metaKey || ctrlKey ? key.toLowerCase() : key).codePointAt(0))
        // Its stroke brings its own Shift and Option.
        for (const usage of MODIFIERS) if (held.has(usage)) turnKey(false, usage)
        send(view.buffer)
        return true
      }
      const usage = usageOf(code)
      if (usage === undefined) return false
      // macOS sends no keyup for a key held with Cmd.
      if (metaKey && down) {
        turnKey(true, COMMAND)
        turnKey(true, usage)
        turnKey(false, usage)
        turnKey(false, COMMAND)
      } else if (down || held.has(usage)) turnKey(down, usage)
      return true
    },
    releaseKeys() { for (const usage of held) turnKey(false, usage) },
    paste: send,
  }
}

const STEP_MS = 20
const IDLE_MS = 100
// Dragging from the very edge would open the notifications or go home.
const MARGIN = 0.08
const MAX_PENDING = 4
const inside = value => Math.min(1 - MARGIN, Math.max(MARGIN, value))
const capped = value => Math.min(MAX_PENDING, Math.max(-MAX_PENDING, value))

// The simulator has no wheel: a finger drags the content instead.
function wheelFinger(turnTouch) {
  let at = null
  let anchor = null
  let [leftX, leftY] = [0, 0]
  let last = 0
  let timer = 0

  const lift = () => {
    clearInterval(timer)
    timer = 0;
    [leftX, leftY] = [0, 0]
    if (at) turnTouch('up', at.x, at.y)
    at = null
  }
  const step = () => {
    if (!leftX && !leftY) {
      if (performance.now() - last > IDLE_MS) lift()
      return
    }
    if (!at) {
      at = anchor
      return turnTouch('down', at.x, at.y)
    }
    const next = { x: inside(at.x - leftX), y: inside(at.y - leftY) }
    leftX -= at.x - next.x
    leftY -= at.y - next.y
    if (Math.abs(leftX) < 1e-6) leftX = 0
    if (Math.abs(leftY) < 1e-6) leftY = 0
    at = next
    turnTouch('move', at.x, at.y)
    if (!leftX && !leftY) return
    // Out of room: lift, and take the content again from the other side.
    turnTouch('up', at.x, at.y)
    at = null
    anchor = {
      x: leftX ? (leftX > 0 ? 1 - MARGIN : MARGIN) : next.x,
      y: leftY ? (leftY > 0 ? 1 - MARGIN : MARGIN) : next.y,
    }
  }

  return {
    lift,
    scroll(dx, dy, { x, y }) {
      last = performance.now()
      leftX = capped(leftX + dx)
      leftY = capped(leftY + dy)
      if (timer) return
      anchor = { x: inside(x), y: inside(y) }
      timer = setInterval(step, STEP_MS)
    },
  }
}
