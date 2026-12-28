export type Platform = "ios" | "android"

export interface Device {
  readonly id: string
  readonly platform: Platform
  readonly name: string
  readonly running: boolean
  readonly busy: string | null
  readonly error: string | null
}

export interface Shown {
  readonly platform: Platform
  readonly name: string
  // A simulator's UDID or an emulator's adb serial.
  readonly target: string
}

const plain = (name: string) => name.replaceAll("_", " ").trim().toLowerCase()

const isPlatform = (wanted: string): wanted is Platform => wanted === "ios" || wanted === "android"

// `wanted` is a device's name or id, or a platform: then the one that runs, else the user's usual one.
export const pickDevice = (devices: ReadonlyArray<Device>, wanted: string, usual: Record<Platform, string>): Device | undefined => {
  if (isPlatform(wanted)) {
    const same = devices.filter((device) => device.platform === wanted)
    const named = same.find((device) => plain(device.name) === plain(usual[wanted]))
    const isOn = (device: Device) => device.running || device.busy !== null
    return named && isOn(named) ? named : (same.find(isOn) ?? named)
  }
  return devices.find((device) => device.id === wanted || plain(device.name) === plain(wanted))
}
