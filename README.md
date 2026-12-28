# simdeck

Lists, starts and stops iOS simulators and Android emulators, in light mode (less RAM) or full mode. Written in Blood 0.0.25. For now it is the local server only.

Needs an Apple silicon Mac, Xcode, the Android SDK, [simslim](https://github.com/MobAI-App/simslim) and [avdslim](https://github.com/kdbhalala/avdslim).

```sh
blood test
blood build -o simdeck && ./simdeck
```

It listens on `127.0.0.1` and prints one JSON line, `{"url", "token"}`. Set `SIMDECK_PORT` or `SIMDECK_TOKEN` to choose them.

## API

Every request needs `Authorization: Bearer <token>`.

| Request | Body |
|---|---|
| `GET /api/devices` | |
| `POST /api/devices/{ios\|android}/{id}/start` | `{"mode": "light"\|"full", "window": false}` |
| `POST /api/devices/{ios\|android}/{id}/switch` | the same |
| `POST /api/devices/{ios\|android}/{id}/stop` | |

An action answers `202` at once, or `409` while another runs on the device. Follow it in the list: `busy` says what is under way, `error` how the last one failed. `window` opens the tool's own window; without it the device runs headless.
