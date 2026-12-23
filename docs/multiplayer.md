# Multiplayer rooms

The Vercel website and Capacitor app use the same public service URL from `client/.env.production`. The value is public. Never add session tickets or credentials to this file. Development and HTTP LAN builds use their own Express server.

## Private launch

The [room service](https://dashboard.render.com/web/srv-dcluf80u01pc73f69br0) runs one Node process on Render. It builds from `main` with `npm ci --include=dev --no-audit --no-fund && npm run build:rooms` and runs `npm run start:rooms`. Its health path is `/healthz`. The production settings are

- `MULTIPLAYER_ORIGINS=https://mathracer2026.io,https://math-racers.vercel.app,capacitor://localhost`
- `MULTIPLAYER_MATCHMAKING=false`

Automatic server deployment is off. Deploy a tested backend commit from Render when the protocol changes. Keep web and app releases compatible with the server. The active room, single-use ticket and search queue all live in memory. A service restart ends active races. A second instance would require shared state or routing by room. Schedule updates between play sessions. The [free instance](https://render.com/docs/free) may take about a minute to wake.

The service issues an anonymous, single-use ticket for each entry attempt. The ticket expires in 30 seconds. The server assigns driver names and checks room membership, roles, settings, questions, power-ups, timing and results. No login, chat, player profile, Supabase write or public ranking is involved. Share room codes privately. Rooms expire after 10 minutes of inactivity outside a race or 30 minutes during a race.

## Verification and matching

Run `npm run check` and `npm test`. With `npm run dev`, open two independent sessions at `/multiplayer`. Host a race in one and enter the six-character code in the other. Check Ready, editing setup, the countdown, both finish orders, rematch and losing a connection. On the production service, check that `/api/multiplayer` returns version 2 with matching off, then repeat a private race from separate networks. For iOS, rebuild the web assets and run `npx cap copy ios` before testing the app on a device.

Development includes Find a Rival. For the private-only flow, run `MULTIPLAYER_MATCHMAKING=false npm run dev`. Public matching requires deliberately enabling the flag on Render and restarting the service. It pairs similar ability bands for 20 laps of addition, first within a band and then allowing adjacent bands after 15 seconds. A search stops after one minute. Only a band is sent, based on local addition fluency and subsequent match outcomes. The band is only a matchmaking hint.
