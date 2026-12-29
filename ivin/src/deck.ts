import type { ServerContext } from "@ivin/plugin-api/server"
import { spawn, type ChildProcess } from "node:child_process"
import type { DeckState } from "./rules/deckState.ts"
import { pageUrl } from "./rules/pageUrl.ts"

const READY_TIMEOUT_MS = 10_000
const STOP_DELAY_MS = 30_000

// The server would outlive a killed ivin: this stops it when the pipe ivin holds on its stdin closes.
const STOP_WITH_IVIN = `exec 3<&0; (cat <&3 >/dev/null 2>&1; kill $$ 2>/dev/null) >/dev/null 2>&1 & exec "$0"`

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

const whenReady = (child: ChildProcess) =>
  new Promise<string>((resolve, reject) => {
    let output = ""
    let errors = ""
    const timer = setTimeout(() => reject(new Error("The pursang server did not start within 10 s.")), READY_TIMEOUT_MS)
    child.stdout.on("data", (chunk) => {
      output += chunk.toString()
      const url = pageUrl(output)
      if (url === null) return
      clearTimeout(timer)
      resolve(url)
    })
    child.stderr.on("data", (chunk) => {
      errors = (errors + chunk.toString()).slice(-600)
    })
    child.on("error", reject)
    child.on("exit", (code) => {
      clearTimeout(timer)
      reject(new Error(`The pursang server stopped (exit code ${code}). ${errors.trim()}`))
    })
  })

export const makeDeck = (ctx: ServerContext) => {
  let state: DeckState | null = null
  let child: ChildProcess | null = null
  let stopTimer: ReturnType<typeof setTimeout> | undefined
  // Changes at each stop, so a start still under way knows it was stopped.
  let run = 0
  // Whether a view shows it: only then does something else stop it later.
  let held = false

  const stop = (reason: string) => {
    clearTimeout(stopTimer)
    if (child !== null) console.log(`The pursang server stops: ${reason}.`)
    run += 1
    child?.kill("SIGTERM")
    child = null
    state = null
  }

  const start = async () => {
    const thisRun = run
    const folder = await ctx.settings.get("folder")
    if (typeof folder !== "string" || folder === "") {
      throw new Error("Set the Resources folder of Pursang.app: ivin settings set pursang.folder <path>/Pursang.app/Contents/Resources")
    }
    // ctx.exec sees the login shell's PATH, which this process does not have.
    const { stdout } = await ctx.exec("node", ["-p", "process.env.PATH"])
    if (run !== thisRun) return
    const started = spawn("/bin/sh", ["-c", STOP_WITH_IVIN, `${folder}/pursang-server`], {
      env: { ...process.env, PATH: stdout.trim(), PURSANG_WEB: `${folder}/web`, PURSANG_TOOLS: `${folder}/tools` },
    })
    child = started
    const url = await whenReady(started)
    if (run !== thisRun) return
    state = { state: "ready", url }
    started.on("exit", (code, signal) => {
      if (child === started) stop(`it ended by itself (exit code ${code}, signal ${signal})`)
    })
  }

  // Delayed, so closing a view and opening it again keeps the server.
  const release = () => {
    held = false
    clearTimeout(stopTimer)
    stopTimer = setTimeout(() => stop(`no view was open for ${STOP_DELAY_MS / 1000} s`), STOP_DELAY_MS)
  }

  ctx.signal.addEventListener("abort", () => stop("ivin unloads the plugin"))

  return {
    hold: () => {
      held = true
    },
    releaseUnlessHeld: () => {
      if (!held) release()
    },
    open: (): DeckState => {
      clearTimeout(stopTimer)
      const current = state
      if (current !== null) {
        // Reported once: the next call starts over.
        if (current.state === "failed") state = null
        return current
      }
      state = { state: "starting" }
      const thisRun = run
      start().catch((error: unknown) => {
        if (run !== thisRun) return
        stop("it did not start")
        console.error(error)
        state = { state: "failed", message: messageOf(error) }
      })
      return { state: "starting" }
    },
    release,
  }
}
