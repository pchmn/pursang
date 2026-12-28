# simdeck

Lists, starts and stops iOS simulators and Android emulators, in light mode (less RAM) or full mode. Written in Blood 0.0.25: one interface, drawn by a Mac app and by a page in WebAssembly that the ivin plugin shows.

Needs an Apple silicon Mac, Xcode, the Android SDK, [simslim](https://github.com/MobAI-App/simslim) and [avdslim](https://github.com/kdbhalala/avdslim). To build the page, `wasm-ld` too (`brew install lld`).

```sh
blood test
./build.sh                  # writes dist/
open dist/simdeck.app
```

| Folder | What it holds |
|---|---|
| `core` | the devices, the tools that drive them, the jobs under way |
| `view` | the interface, with no access to the machine |
| `app` | the Mac app: `view` over `core`, in one process |
| `server` | the local server: `core` over HTTP, and the page's files |
| `web` | the page: `view` in WebAssembly, and the JavaScript around it |
| `ivin` | the ivin plugin, which starts the server and shows its page |

In `web/page`, every file but `index.html` and `page.js` comes from Blood 0.0.25 (`pkg/ui/web/js`, `pkg/ui/linux/shaders.wgsl.inc`; see its `LICENSE`). Lines marked `simdeck:` in `host.js` and `window.js` are ours, and `host.js` no longer starts by itself: copy them again with the toolchain's version.

## In ivin

```sh
ln -s "$PWD/ivin" ~/.ivin/plugins/simdeck
ivin settings set simdeck.folder "$PWD/dist"
```

## Server

`dist/simdeck-server` listens on `127.0.0.1` and prints one JSON line, `{"url", "token"}`. Set `SIMDECK_PORT` or `SIMDECK_TOKEN` to choose them, and `SIMDECK_WEB` to the page's folder; the page is then at `<url>/#token=<token>`.

Every request to the API needs `Authorization: Bearer <token>`.

| Request | Body |
|---|---|
| `GET /api/devices` | |
| `POST /api/devices/{ios\|android}/{id}/start` | `{"mode": "light"\|"full", "window": false}` |
| `POST /api/devices/{ios\|android}/{id}/switch` | the same |
| `POST /api/devices/{ios\|android}/{id}/stop` | |

An action answers `202` at once, or `409` while another runs on the device. Follow it in the list: `busy` says what is under way, `error` how the last one failed. `window` opens the tool's own window; without it the device runs headless.
