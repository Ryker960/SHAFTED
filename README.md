# SHAFTED

A browser-based WebXR horror, mining, and social sandbox foundation built for
Meta Quest Browser and desktop browser testing.

## Requirements

- Node.js 20 or newer
- npm 10 or newer

## Run locally

```sh
npm install
npm run dev
```

Vite serves the client at <http://localhost:5173>; the authoritative
WebSocket room listens on `ws://localhost:2567`. The client automatically
connects to the local room. Desktop users can test movement with WASD and the
mouse; use a WebXR-capable browser and headset for controller input.

## Workspace

- `client/` — Vite, TypeScript, Three.js, WebXR, Cannon-es, and spatial audio
- `server/` — TypeScript authoritative multiplayer room over WebSocket
- `shared/` — network message types, validation, and shared constants

## Build

```sh
npm run build
```

The WebXR experience is served over HTTPS in production. Localhost is treated
as a secure context by modern browsers.
