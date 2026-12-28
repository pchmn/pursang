import { start } from './host.js'
import { openScreen } from './screen.js'

const READ_EVERY_MS = 3000
const RETRY_SCREEN_MS = 3000
// Long enough to come back to a page left for a moment without starting the capture again.
const HIDDEN_SCREEN_MS = 20_000
const SCREEN_SLOT = 1
// In the fragment, which the browser never sends.
const token = new URLSearchParams(location.hash.slice(1)).get('token') ?? ''
const decoder = new TextDecoder()
const encoder = new TextEncoder()

const ask = (path, init = {}) =>
  fetch(path, { ...init, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })

async function main() {
  const surface = await start()
  const { ui } = surface
  const { exports, handle, guard } = ui

  const withBytes = (bytes, use) => {
    const size = Math.max(bytes.length, 1)
    const at = exports.blood_alloc(size, 16) >>> 0
    if (!at) throw Error('out of memory')
    try {
      new Uint8Array(exports.memory.buffer, at, bytes.length).set(bytes)
      return guard(() => use(at, bytes.length))
    } finally {
      if (!ui.dead) exports.blood_free(at, size)
    }
  }

  const notice = text => {
    withBytes(encoder.encode(text), (at, length) => exports.show_notice(handle, at, length))
    surface.redraw()
  }

  let reading = false
  const read = async () => {
    if (reading) return
    reading = true
    try {
      const answer = await ask('/api/devices')
      if (answer.status === 401) return notice('The server refused this page: open it again from the address the server printed.')
      if (!answer.ok) return notice(`The server answered with an error (${answer.status}).`)
      const bytes = new Uint8Array(await answer.arrayBuffer())
      if (!withBytes(bytes, (at, length) => exports.load_listing(handle, at, length))) return notice('This page does not match the server: reload it.')
      surface.redraw()
      followScreen()
    } catch {
      notice('The server does not answer. Trying again…')
    } finally {
      reading = false
    }
  }

  const JSON_BYTES = 4096
  const take = write =>
    withBytes(new Uint8Array(JSON_BYTES), at => {
      const length = write(handle, at, JSON_BYTES) >>> 0
      return length ? JSON.parse(decoder.decode(new Uint8Array(exports.memory.buffer, at, length))) : null
    })

  const noteScreen = text => {
    withBytes(encoder.encode(text), (at, length) => exports.note_screen(handle, at, length))
    surface.redraw()
  }

  let relay = null
  let screen = null
  let rect = null
  let hiddenSince = 0
  const closeScreen = () => {
    screen?.opened?.close()
    clearTimeout(screen?.retry)
    screen = null
  }
  const connectScreen = async wanted => {
    noteScreen('Connecting to the screen…')
    try {
      relay ??= `ws://127.0.0.1:${(await (await ask('/api/screens')).json()).port}`
    } catch {
      if (screen === wanted) wanted.retry = setTimeout(connectScreen, RETRY_SCREEN_MS, wanted)
      return
    }
    if (screen !== wanted) return
    wanted.opened = openScreen({
      relay, token, platform: wanted.platform, id: wanted.id,
      onPicture: () => noteScreen(''),
      onClosed: why => {
        wanted.opened = null
        noteScreen(why || 'The screen was lost. Trying again…')
        wanted.retry = setTimeout(connectScreen, RETRY_SCREEN_MS, wanted)
      },
    })
    wanted.opened.place(rect)
  }
  // Opens, changes or closes the screen to match what the interface shows.
  const followScreen = () => {
    if (ui.dead) return closeScreen()
    const wanted = hiddenSince && Date.now() - hiddenSince > HIDDEN_SCREEN_MS ? null : take(exports.live_screen)
    if (wanted?.id === screen?.id && wanted?.platform === screen?.platform) return
    closeScreen()
    if (!wanted) return
    screen = wanted
    void connectScreen(wanted)
  }
  surface.onFrame = frame => {
    const slot = frame.surfaces.find(({ slotId, visible }) => slotId === SCREEN_SLOT && visible)
    rect = slot ? slot.rect : null
    screen?.opened?.place(rect)
  }

  const sendJobs = async () => {
    if (ui.dead) return
    followScreen()
    for (let button = take(exports.take_press); button; button = take(exports.take_press)) screen?.opened?.press(button)
    for (let job = take(exports.take_job); job; job = take(exports.take_job)) {
      // A refusal means another action holds the device: the next reading shows which.
      await ask(job.path, { method: 'POST', body: JSON.stringify({ mode: job.mode, window: job.window }) }).catch(() => {})
      await read()
    }
  }
  for (const type of ['pointerup', 'keyup', 'click']) window.addEventListener(type, () => setTimeout(sendJobs))

  const light = matchMedia('(prefers-color-scheme: light)')
  const useTheme = () => {
    guard(() => exports.use_light_theme(handle, light.matches ? 1 : 0))
    surface.redraw()
  }
  light.addEventListener('change', useTheme)
  useTheme()

  const readIfShown = () => { if (!document.hidden && !ui.dead) void read() }
  document.addEventListener('visibilitychange', () => {
    hiddenSince = document.hidden ? Date.now() : 0
    readIfShown()
  })
  setInterval(() => document.hidden ? followScreen() : readIfShown(), READ_EVERY_MS)
  await read()
}

main().catch(error => {
  const line = document.getElementById('error')
  line.hidden = false
  line.textContent = error?.message ?? String(error)
})
