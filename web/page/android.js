// scrcpy 4.0's side of an Android screen, both ways through the relay.
const [KEYCODE, TEXT, TOUCH, SCROLL, SET_CLIPBOARD] = [0, 1, 2, 3, 9]
const ACTION = { down: 0, up: 1, move: 2 }
const CODES = {
  home: 3, back: 4, recents: 187, ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22, Tab: 61,
  Enter: 66, Backspace: 67, PageUp: 92, PageDown: 93, Escape: 111, Delete: 112, Home: 122, End: 123,
}
const LETTER_A = 29
const SHIFT = 0x1
const CTRL = 0x1000
// Before the packets: a filler byte, the device's name and the codec's.
const PREFIX = 1 + 64 + 4
const HEADER = 12
// scrcpy types a letter with one of these accents; anything else past ASCII goes through the clipboard.
const TYPED_ACCENT = /^[a-z][\u0300-\u0303\u0308]$/i
const canType = char => char < '\x80' || TYPED_ACCENT.test(char.normalize('NFD'))
const encoder = new TextEncoder()
const hex = byte => byte.toString(16).padStart(2, '0')

// The profile and level sit right after the byte that opens the SPS, whose type is 7.
const codecOf = config => {
  for (let i = 0; i + 6 < config.length; i++) {
    if (config[i] === 0 && config[i + 1] === 0 && config[i + 2] === 1 && (config[i + 3] & 0x1f) === 7) {
      return `avc1.${[...config.subarray(i + 4, i + 7)].map(hex).join('')}`
    }
  }
  return null
}

const joined = (a, b) => {
  const out = new Uint8Array(a.length + b.length)
  out.set(a)
  out.set(b, a.length)
  return out
}

export function androidDevice({ socket, video, fail }) {
  let held = new Uint8Array(0)
  let started = false
  let config = new Uint8Array(0)

  const send = bytes => { if (socket.readyState === WebSocket.OPEN) socket.send(bytes) }
  const message = (size, fill) => {
    const view = new DataView(new ArrayBuffer(size))
    fill(view)
    send(view.buffer)
  }
  const keycode = (down, code, meta = 0) => message(14, view => {
    view.setUint8(0, KEYCODE)
    view.setUint8(1, down ? ACTION.down : ACTION.up)
    view.setInt32(2, code)
    view.setInt32(10, meta)
  })
  const position = (view, at, { x, y, width, height }) => {
    view.setInt32(at, Math.round(x * (width - 1)))
    view.setInt32(at + 4, Math.round(y * (height - 1)))
    view.setUint16(at + 8, width)
    view.setUint16(at + 10, height)
  }
  const paste = text => {
    const bytes = encoder.encode(text)
    const out = new Uint8Array(14 + bytes.length)
    const view = new DataView(out.buffer)
    view.setUint8(0, SET_CLIPBOARD)
    view.setUint8(9, 1)
    view.setUint32(10, bytes.length)
    out.set(bytes, 14)
    send(out)
  }
  const type = char => {
    const bytes = encoder.encode(char)
    const out = new Uint8Array(5 + bytes.length)
    out[0] = TEXT
    new DataView(out.buffer).setUint32(1, bytes.length)
    out.set(bytes, 5)
    send(out)
  }

  const takePacket = (flags, payload) => {
    if (flags & 0x40) {
      config = payload.slice()
      const codec = codecOf(config)
      if (!codec) return fail('The emulator sent a picture this page cannot read.')
      return video.configure({ codec })
    }
    const key = (flags & 0x20) !== 0
    video.decode(key, key ? joined(config, payload) : payload)
  }

  return {
    hear() {},
    receive(bytes) {
      held = held.length ? joined(held, bytes) : bytes
      let at = 0
      if (!started) {
        if (held.length < PREFIX) return
        started = true
        at = PREFIX
      }
      const view = new DataView(held.buffer, held.byteOffset, held.length)
      while (held.length - at >= HEADER) {
        // The size of a new picture, which the frames already carry.
        if (held[at] & 0x80) { at += HEADER; continue }
        const size = view.getUint32(at + 8)
        if (held.length - at < HEADER + size) break
        takePacket(held[at], held.subarray(at + HEADER, at + HEADER + size))
        at += HEADER + size
      }
      held = held.slice(at)
    },
    touch(phase, point) {
      message(32, view => {
        view.setUint8(0, TOUCH)
        view.setUint8(1, ACTION[phase])
        position(view, 10, point)
        view.setUint16(22, phase === 'up' ? 0 : 0xffff)
        view.setUint32(24, 1)
        view.setUint32(28, phase === 'up' ? 0 : 1)
      })
    },
    scroll(dx, dy, point) {
      // scrcpy reads them as fractions of 16 wheel notches.
      const notches = part => Math.max(-0x8000, Math.min(0x7fff, Math.round((part * 10 / 16) * 0x8000)))
      message(21, view => {
        view.setUint8(0, SCROLL)
        position(view, 1, point)
        view.setInt16(13, notches(-dx))
        view.setInt16(15, notches(-dy))
      })
    },
    press(button) {
      keycode(true, CODES[button])
      keycode(false, CODES[button])
    },
    key(down, event) {
      if (event.key in CODES && event.key.length > 1) {
        keycode(down, CODES[event.key], event.shiftKey ? SHIFT : 0)
        return true
      }
      if ([...event.key].length !== 1) return false
      if (event.metaKey) {
        const letter = event.key.toLowerCase().charCodeAt(0) - 97
        if (letter < 0 || letter > 25) return false
        // macOS sends no keyup for a key held with Cmd.
        if (down) for (const pressed of [true, false]) keycode(pressed, LETTER_A + letter, CTRL)
        return true
      }
      if (down) (canType(event.key) ? type : paste)(event.key)
      return true
    },
    releaseKeys() {},
    paste,
  }
}
