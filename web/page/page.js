import { start } from './host.js'

const READ_EVERY_MS = 3000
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
    } catch {
      notice('The server does not answer. Trying again…')
    } finally {
      reading = false
    }
  }

  const JOB_BYTES = 4096
  const nextJob = () =>
    withBytes(new Uint8Array(JOB_BYTES), at => {
      const length = exports.take_job(handle, at, JOB_BYTES) >>> 0
      return length ? JSON.parse(decoder.decode(new Uint8Array(exports.memory.buffer, at, length))) : null
    })

  const sendJobs = async () => {
    if (ui.dead) return
    for (let job = nextJob(); job; job = nextJob()) {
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
  document.addEventListener('visibilitychange', readIfShown)
  setInterval(readIfShown, READ_EVERY_MS)
  await read()
}

main().catch(error => {
  const line = document.getElementById('error')
  line.hidden = false
  line.textContent = error?.message ?? String(error)
})
