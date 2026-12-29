import { start } from './host.js'
import { openScreen } from './screen.js'

const READ_EVERY_MS = 3000
const RETRY_SCREEN_MS = 3000
// Long enough to come back to a page left for a moment without starting the capture again.
const HIDDEN_SCREEN_MS = 20_000
// An Android screen takes about a second to open: it stays open behind the other platform's. An iOS one opens at once.
const LEFT_SCREEN_MS = 300_000
const SCREEN_SLOT = 1
const COPIED_MS = 1500
// In the fragment, which the browser never sends.
const address = new URLSearchParams(location.hash.slice(1))
const token = address.get('token') ?? ''
// The name another program asks this page by.
const pageName = address.get('page')
const SHOWN_KEY = `pursang.shown:${pageName}`
const decoder = new TextDecoder()
const encoder = new TextEncoder()

const ask = (path, init = {}) =>
  fetch(path, { ...init, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) })

async function main() {
  // The interface is drawn once: a font that comes later would not show.
  await document.fonts.load('16px Titles').catch(() => {})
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

  const openDevice = device =>
    withBytes(encoder.encode(JSON.stringify(device)), (at, length) => exports.open_screen(handle, at, length))

  let restored = !pageName
  // A page loaded again, as when ivin wakes it, comes back to the screen it showed.
  const restoreScreen = ({ devices, loading }) => {
    const saved = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? 'null')
    const device = saved && devices.find(({ platform, id }) => platform === saved.platform && id === saved.id)
    if (!device && loading) return
    restored = true
    // The interface would wait for an off device to start.
    if (device?.running || device?.busy) openDevice(saved)
  }
  const saveScreen = screen => {
    if (!pageName || !restored) return
    if (screen) localStorage.setItem(SHOWN_KEY, JSON.stringify({ platform: screen.platform, id: screen.id }))
    else localStorage.removeItem(SHOWN_KEY)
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
      if (!restored) restoreScreen(JSON.parse(decoder.decode(bytes)))
      if (pageName) {
        const asked = await ask(`/api/pages/${encodeURIComponent(pageName)}/screens/take`, { method: 'POST' })
        if (asked.ok) for (const device of await asked.json()) {
          restored = true
          openDevice(device)
        }
      }
      surface.redraw()
      followScreens()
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
  let shown = null
  let rect = null
  let hiddenSince = 0
  // By platform.
  const screens = new Map()
  const note = (screen, text) => {
    screen.note = text
    if (screen === shown) noteScreen(text)
  }
  const closeScreen = screen => {
    screens.delete(screen.platform)
    screen.opened?.close()
    clearTimeout(screen.retry)
  }
  const isOpen = screen => screens.get(screen.platform) === screen
  const connectScreen = async screen => {
    const retry = () => { screen.retry = setTimeout(connectScreen, RETRY_SCREEN_MS, screen) }
    note(screen, 'Connecting to the screen…')
    try {
      relay ??= `ws://127.0.0.1:${(await (await ask('/api/screens')).json()).port}`
    } catch {
      if (isOpen(screen)) retry()
      return
    }
    if (!isOpen(screen)) return
    screen.opened = openScreen({
      relay, token, platform: screen.platform, id: screen.id,
      onPicture: () => note(screen, ''),
      onClosed: why => {
        screen.opened = null
        note(screen, why || 'The screen was lost. Trying again…')
        retry()
      },
    })
    screen.opened.place(screen === shown ? rect : null)
  }
  // Opens, changes or closes the screens to match the interface.
  const followScreens = () => {
    const resting = ui.dead || (hiddenSince && Date.now() - hiddenSince > HIDDEN_SCREEN_MS)
    const live = resting ? [] : take(exports.live_screens)
    for (const screen of [...screens.values()]) {
      const wanted = live.find(({ platform, id }) => platform === screen.platform && id === screen.id)
      screen.leftAt = wanted?.shown ? null : screen.leftAt ?? Date.now()
      const kept = wanted?.shown || (wanted && screen.platform === 'android' && Date.now() - screen.leftAt < LEFT_SCREEN_MS)
      if (!kept) closeScreen(screen)
    }
    const wanted = live.find(screen => screen.shown)
    if (!resting) saveScreen(wanted)
    const before = shown
    shown = wanted ? screens.get(wanted.platform) ?? null : null
    if (shown && shown === before) return
    before?.opened?.place(null)
    if (shown) return noteScreen(shown.note)
    if (!wanted) return
    shown = { platform: wanted.platform, id: wanted.id }
    screens.set(shown.platform, shown)
    void connectScreen(shown)
  }
  surface.onFrame = frame => {
    const slot = frame.surfaces.find(({ slotId, visible }) => slotId === SCREEN_SLOT && visible)
    rect = slot ? slot.rect : null
    shown?.opened?.place(rect)
  }

  let copiedTimer
  const showCopied = copied => {
    guard(() => exports.show_copied(handle, copied))
    surface.redraw()
  }
  const copyScreenshot = async ({ platform, id }) => {
    try {
      const answer = await ask(`/api/devices/${platform}/${encodeURIComponent(id)}/screenshot`, { method: 'POST' })
      if (!answer.ok) return notice((await answer.json()).message ?? 'No screenshot.')
    } catch {
      return notice('No screenshot: the server does not answer.')
    }
    showCopied(true)
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(showCopied, COPIED_MS, false)
  }

  const sendJobs = async () => {
    if (ui.dead) return
    followScreens()
    for (let button = take(exports.take_press); button; button = take(exports.take_press)) shown?.opened?.press(button)
    if (guard(() => exports.take_screenshot(handle)) && shown) {
      shown.opened?.focus()
      void copyScreenshot(shown)
    }
    for (let job = take(exports.take_job); job; job = take(exports.take_job)) {
      // A refusal means another action holds the device: the next reading shows which.
      await ask(job.path, { method: 'POST', body: JSON.stringify({ mode: job.mode, window: job.window }) }).catch(() => {})
      await read()
    }
  }
  for (const type of ['pointerup', 'keyup', 'click']) window.addEventListener(type, () => setTimeout(sendJobs))

  const readIfShown = () => { if (!document.hidden && !ui.dead) void read() }
  document.addEventListener('visibilitychange', () => {
    hiddenSince = document.hidden ? Date.now() : 0
    readIfShown()
  })
  setInterval(() => document.hidden ? followScreens() : readIfShown(), READ_EVERY_MS)
  await read()
}

main().catch(error => {
  const line = document.getElementById('error')
  line.hidden = false
  line.textContent = error?.message ?? String(error)
})
