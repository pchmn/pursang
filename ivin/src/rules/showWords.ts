import type { AgentToolWords } from "@ivin/plugin-api/ui"

const PLATFORM_NAMES: Readonly<Record<string, string>> = { ios: "the iOS simulator", android: "the Android emulator" }

export const SHOW_WORDS: AgentToolWords = {
  icon: "app-window",
  label: ({ device }, succeeded) => {
    const name = typeof device === "string" ? (PLATFORM_NAMES[device] ?? device) : "a device"
    return `${succeeded ? "Started" : "Starting"} ${name}`
  },
  summary: { running: "starting a device", done: "started a device" },
}
