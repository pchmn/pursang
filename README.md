# simdeck

Lists, starts and stops iOS simulators and Android emulators, in light mode (less RAM) or full mode, and shows their screen in its window, with touch and keyboard. Written in Blood 0.0.25: one interface, drawn by a Mac app and by a page in WebAssembly that the ivin plugin shows.

Needs an Apple silicon Mac, Xcode 26, the Android SDK, [simslim](https://github.com/MobAI-App/simslim) and [avdslim](https://github.com/kdbhalala/avdslim). To build the page, `wasm-ld` too (`brew install lld`).

```sh
blood test
./build.sh                  # writes dist/simdeck.app
rm -rf /Applications/simdeck.app && ditto dist/simdeck.app /Applications/simdeck.app
```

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

In `web/page`, `abi.js`, `editor.js`, `host.js`, `render.js`, `trap.js`, `window.js` and `ui.wgsl` come from Blood 0.0.25 (`pkg/ui/web/js`, `pkg/ui/linux/shaders.wgsl.inc`; see its `LICENSE`). Lines marked `simdeck:` in `host.js` and `window.js` are ours, and `host.js` no longer starts by itself: copy them again with the toolchain's version.

## In ivin

```sh
ln -s "$PWD/ivin" ~/.ivin/plugins/simdeck
```

The plugin runs the server that `/Applications/simdeck.app` holds. Set `simdeck.folder` to the `Contents/Resources` of another build to use that one.

An agent, or a script in one of ivin's sessions, starts a device and shows it beside that session with:

```sh
ivin run simdeck.show --args '{"device": "ios"}'
```

`device` is a name, or `ios` or `android` for the one that runs, else the one `simdeck.iosDevice` or `simdeck.androidDevice` names. It starts light unless `mode` is `full`, and the answer comes once it is on, with its UDID or adb serial as `target`.

## Starting an emulator

An emulator saves its state when it stops. The next start resumes it, apps open included, when that state comes from its last session and has the same mode and RAM. Otherwise it boots afresh through avdslim, which cannot resume. `restart` always boots afresh.

## Server

`simdeck-server`, in the app's `Contents/Resources`, listens on `127.0.0.1` and prints one JSON line, `{"url", "token"}`. Set `SIMDECK_PORT` or `SIMDECK_TOKEN` to choose them, `SIMDECK_TOOLS` and `SIMDECK_WEB` to the `tools` and `web` folders beside it; the page is then at `<url>/#token=<token>`.

Every request to the API needs `Authorization: Bearer <token>`.

| Request | Body |
|---|---|
| `GET /api/devices` | |
| `POST /api/devices/{ios\|android}/{id}/start` | `{"mode": "light"\|"full", "window": false}` |
| `POST /api/devices/{ios\|android}/{id}/switch` | the same |
| `POST /api/devices/{ios\|android}/{id}/restart` | the same |
| `POST /api/devices/{ios\|android}/{id}/stop` | |
| `GET /api/screens` | |
| `POST /api/pages/{page}/screens` | `{"platform": "ios"\|"android", "id"}` |
| `POST /api/pages/{page}/screens/take` | |

An action answers `202` at once, or `409` while another runs on the device. Follow it in the list: `busy` says what is under way, `error` how the last one failed. `window` opens the tool's own window; without it the device runs headless.

The page opened with `&page=<name>` in its address opens the screens posted to `/api/pages/<name>/screens`, which it takes at each reading.

`GET /api/screens` gives the port of the screens. A screen is one WebSocket, `ws://127.0.0.1:<port>/{ios|android}/{id}` with the subprotocol `simdeck.<token>`: the capture runs while it is open, four at a time at most. An iOS screen sends H.264, each binary message opening with 1 (the decoder's `avcC` description), 2 (a key frame) or 3 (another frame); it takes touches, keys, characters and Home as `server/ios.blood` reads them, and pastes any text sent to it. An Android one passes scrcpy's video and control bytes through. Either can answer `{"error"}`.
