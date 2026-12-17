# Orbit — Spatial virtual office

Orbit is a Kumospace-style office. Walk around three illustrated floors, approach a teammate to connect, and use the dock to chat, react, or share your screen. The Meeting Room and individual Focus Pods have separate acoustic zones.

## Local development

Use Node.js 22.12+ (or a current LTS) and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:5173`. Vite switches to **Preview mode** without a Worker. Demo Teammates are on by default and simulate movement, proximity, reactions, and chat replies. This mode does not share state between browsers. Use WASD, the arrow keys, or click the floor to move. Use the map controls to pan, follow your avatar, or zoom.

To type-check the browser and Worker and preview the built static assets:

```sh
npm run build
npm run preview
```

## Local multiplayer with Cloudflare

```sh
npm run build
npx wrangler dev
```

Open the local URL printed by Wrangler, usually `http://localhost:8787`. Open the same invite link in two browser windows and turn off **Demo Teammates**. Check that both windows show **Live room**, then walk within range, send Room and Nearby messages, and try the mic or camera. Move into different Focus Pods to check that the proximity connection closes. Rebuild after changing the frontend when running Wrangler this way.

## Deploy to Cloudflare Workers

```sh
npx wrangler login
npm run build
npm run deploy
```

Open the deployed URL and use **Invite** to share your room. Wrangler runs on demand through `npx` and is not a project dependency. Use `npm run cf-typegen` to generate environment types if needed.

- **Static Assets:** Wrangler uploads `dist/` and binds it as `ASSETS`. The Worker handles health and WebSocket routes first, then serves the React app via `env.ASSETS.fetch(request)`.
- **Multiplayer:** `OFFICE_ROOM` points to `OfficeRoom`, created by the SQLite-backed `v1` migration. There is one Durable Object per `room` query parameter. Hibernatable WebSockets retain avatar state through socket attachments. Room chat history is temporary; Nearby messages are delivered only to eligible participants and are not replayed to new joiners.
- **Media:** Audio, camera, and screen video travel peer-to-peer over WebRTC. The Worker relays signaling, not media. Devices require HTTPS or localhost, browser permission, and a supported browser; screen capture is generally desktop-only. The default uses STUN; add a TURN service for participants whose networks block direct connections. Demo avatars do not transmit real audio or video.
- **Access:** Room links are not authentication. Acoustic zones limit in-app calls and Nearby chat, not access to the workspace. Put a private deployment behind access controls before sharing sensitive information.
