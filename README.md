<img src="docs/icon.png" width="128" alt="Pursang's icon, a red horse coming out of a phone">

# Pursang

iOS simulators and Android emulators for the Mac, in pure [Blood](https://github.com/anomalyco/blood).

*Pur-sang* is French for thoroughbred, literally "pure blood": light, fast, and written in one language, from the window down to the video.

<p>
  <img src="docs/list.png" width="300" alt="The list of Android emulators, one of them running">
  <img src="docs/screen.png" width="300" alt="An iPhone simulator's screen in the window">
</p>

- **Light by default.** Devices start slimmed down, with [simslim](https://github.com/MobAI-App/simslim) and [avdslim](https://github.com/kdbhalala/avdslim). Full mode is one click away.
- **The screen in the window.** Touch, scroll, type and paste, on iOS and Android, with no Simulator or emulator window.
- **Android resumes** where you left it, in seconds.
- **Beside your agent.** The same interface runs in WebAssembly as a plugin of ivin, where an agent can start a device and show it to you.

It reads the simulator through Xcode's private frameworks, so an Xcode update can break it. Tried with Xcode 26 and iPhone simulators; iPads and landscape are untested.

## Install

It needs an Apple silicon Mac with macOS 15 or later, and, for the devices themselves, Xcode 26 and [simslim](https://github.com/MobAI-App/simslim) for iOS, the Android SDK and [avdslim](https://github.com/kdbhalala/avdslim) for Android.

Download the DMG from the [latest release](https://github.com/pchmn/pursang/releases/latest) and drag Pursang to Applications. The app is not notarized by Apple, so macOS blocks it the first time: open it once, then allow it in System Settings > Privacy & Security > Open Anyway. If it stays blocked, run `xattr -dr com.apple.quarantine /Applications/Pursang.app`.

### From source

It also needs Blood 0.0.25, and `wasm-ld` for the page (`brew install lld`).

```sh
./build.sh                  # writes dist/Pursang.app
rm -rf /Applications/Pursang.app && ditto dist/Pursang.app /Applications/Pursang.app
```

`./dmg.sh` builds `dist/Pursang-<version>.dmg`, with the version of `app/Info.plist`. `blood test` runs the tests.

## In ivin

```sh
ln -s "$PWD/ivin" ~/.ivin/plugins/pursang
```

The plugin runs the server that `/Applications/Pursang.app` holds. Set `pursang.folder` to the `Contents/Resources` of another build to use that one.

Every session's agent gets the tool `pursang_show`, which starts a device and shows it beside the session. An agent started before the plugin offered it gets it at its next start. A script in one of ivin's sessions does the same with:

```sh
ivin run pursang.show --args '{"device": "ios"}'
```

`device` is a name, or `ios` or `android` for the one that runs, else the one `pursang.iosDevice` or `pursang.androidDevice` names. It starts light unless `mode` is `full`, and the answer comes once it is on, with its UDID or adb serial as `target`.

## Starting an emulator

An emulator saves its state when it stops. The next start resumes it, apps open included, when that state comes from its last session and has the same mode and RAM. Otherwise it boots afresh through avdslim, which cannot resume. `restart` always boots afresh.

## Server

`pursang-server`, in the app's `Contents/Resources`, listens on `127.0.0.1` and prints one JSON line, `{"url", "token"}`. Set `PURSANG_PORT` or `PURSANG_TOKEN` to choose them, `PURSANG_TOOLS` and `PURSANG_WEB` to the `tools` and `web` folders beside it; the page is then at `<url>/#token=<token>`.

Every request to the API needs `Authorization: Bearer <token>`.

| Request | Body |
|---|---|
| `GET /api/devices` | |
| `POST /api/devices/{ios\|android}/{id}/start` | `{"mode": "light"\|"full", "window": false}` |
| `POST /api/devices/{ios\|android}/{id}/switch` | the same |
| `POST /api/devices/{ios\|android}/{id}/restart` | the same |
| `POST /api/devices/{ios\|android}/{id}/stop` | |
| `POST /api/devices/{ios\|android}/{id}/screenshot` | |
| `GET /api/screens` | |
| `POST /api/pages/{page}/screens` | `{"platform": "ios"\|"android", "id"}` |
| `POST /api/pages/{page}/screens/take` | |

The list follows a device that starts or stops at once, and its RAM every 30 s.

The server reads the devices only when asked for the list, and answers with the last reading. To get one made after a request, ask again until `checked` is greater than the `turn` of that request's answer.

An action answers `202` at once, or `409` while another runs on the device. Follow it in the list: `busy` says what is under way, `error` how the last one failed. `window` opens the tool's own window; without it the device runs headless.

A screenshot goes to the Mac's clipboard as a PNG of the device's own size: `204` once it is there, or `502` with why not.

The page opened with `&page=<name>` in its address opens the screens posted to `/api/pages/<name>/screens`, which it takes at each reading.

`GET /api/screens` gives the port of the screens. A screen is one WebSocket, `ws://127.0.0.1:<port>/{ios|android}/{id}` with the subprotocol `pursang.<token>`: the capture runs while it is open, four at a time at most. An iOS screen sends H.264, each binary message opening with 1 (the decoder's `avcC` description), 2 (a key frame) or 3 (another frame); it takes touches, keys, characters and Home as `server/ios.blood` reads them, and pastes any text sent to it. An Android one passes scrcpy's video and control bytes through. Either can answer `{"error"}`.

## The code

| Folder | What it holds |
|---|---|
| `core` | the devices, the tools that drive them, the jobs under way |
| `view` | the interface, with no access to the machine. Titles are set in [Instrument Serif](https://github.com/Instrument/instrument-serif) (`view/fonts`, OFL), as [Bloodify](https://github.com/awesamarth/bloodify) prepared it; its look follows that app's |
| `app` | the Mac app: `view` over `core`, in one process. It draws an iOS simulator's own surface, with no video in between, and decodes scrcpy's video for Android |
| `server` | the local server: `core` over HTTP, and the page's files |
| `web` | the page: `view` in WebAssembly, and the JavaScript around it |
| `sim` | an iOS simulator's screen, touches and keys, through Xcode's private frameworks; follows what [serve-sim](https://github.com/expo/expo-device-hub/tree/main/packages/serve-sim) (Apache-2.0) found of them |
| `tools` | what resumes an emulator, and what shares its screen: [scrcpy](https://github.com/Genymobile/scrcpy)'s server, which `build.sh` downloads |
| `ivin` | the ivin plugin, which starts the server and shows its page |

In `web/page`, `abi.js`, `editor.js`, `host.js`, `render.js`, `trap.js`, `window.js` and `ui.wgsl` come from Blood 0.0.25 (`pkg/ui/web/js`, `pkg/ui/linux/shaders.wgsl.inc`; see its `LICENSE`). Lines marked `pursang:` in `host.js` and `window.js` are ours, and `host.js` no longer starts by itself: copy them again with the toolchain's version.

## License

[MIT](LICENSE). Pursang also builds on:

- [Blood](https://github.com/anomalyco/blood)'s web host, in `web/page` (MIT, `web/page/LICENSE`)
- [serve-sim](https://github.com/expo/expo-device-hub/tree/main/packages/serve-sim), whose way of reading and driving a simulator `sim` rewrites in Blood (Apache-2.0, `licenses/`)
- [scrcpy](https://github.com/Genymobile/scrcpy)'s server, downloaded by `build.sh` (Apache-2.0, `licenses/`)
- [Instrument Serif](https://github.com/Instrument/instrument-serif) (OFL, `view/fonts/OFL.txt`), and the look of [Bloodify](https://github.com/awesamarth/bloodify) (MIT)
- a [Phosphor](https://github.com/phosphor-icons/core) icon in the plugin (MIT)
