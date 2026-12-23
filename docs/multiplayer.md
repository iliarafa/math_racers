# Multiplayer rooms

The Vercel website and Capacitor app use the same public service URL from `client/.env.production`. The value is public. Never add session tickets or credentials to this file. Development and HTTP LAN builds use their own Express server.

## Production rooms and matchmaking

The [room service](https://dashboard.render.com/web/srv-dcluf80u01pc73f69br0) runs one Node process on Render. It builds from `main` with `npm ci --include=dev --no-audit --no-fund && npm run build:rooms` and runs `npm run start:rooms`. Its health path is `/healthz`. The production settings are

- `MULTIPLAYER_ORIGINS=https://mathracer2026.io,https://math-racers.vercel.app,capacitor://localhost`
- `MULTIPLAYER_MATCHMAKING=true`

Automatic server deployment is off. Deploy a tested backend commit from Render when the protocol changes. Keep web and app releases compatible with the server. The active room, single-use ticket and search queue all live in memory. A service restart ends active races. A second instance would require shared state or routing by room. Schedule updates between play sessions. The [free instance](https://render.com/docs/free) may take about a minute to wake.

The service issues an anonymous, single-use ticket for each entry attempt. The ticket expires in 30 seconds. The server assigns driver names and checks room membership, roles, settings, questions, power-ups, timing and results. No login, chat, player profile, Supabase write or public ranking is involved. Share room codes privately. Rooms expire after 10 minutes of inactivity outside a race or 30 minutes during a race.

## Find a Rival

Drivers race 20 laps of Addition at Silverstone with power-ups off. The server looks for the same skill band first. After either driver has waited 15 seconds, it also accepts an adjacent band and sets the questions to the lower of the two levels. A search ends after one minute. The lights start automatically when two drivers match.

The initial rating uses recent Addition accuracy and response times. When both drivers finish, the winner gains 0.25 and the loser drops 0.25, bounded between 0 and 4. Each profile keeps its rating on the device. Only the rounded band is sent when searching. Private races and retirements leave ratings unchanged.

## Verification and rollback

Run `npm run check` and `npm test`. With `npm run dev`, open two independent sessions at `/multiplayer`. Choose Find a Rival in both, finish a race and verify results and rating changes. For private rooms, host a race in one session and enter the six-character code in the other. Check Ready, editing setup, the countdown, both finish orders, rematch and losing a connection. For iOS, rebuild the web assets and run `npx cap copy ios` before testing the app on a device.

Check that [the production endpoint](https://math-racer-rooms.onrender.com/api/multiplayer) returns `{"version":2,"matching":true}`. To switch back to private rooms only, set `MULTIPLAYER_MATCHMAKING=false` on Render, save and deploy, then verify `matching` is false. Reopen Multiplayer to refresh the menu. For local private-only testing, run `MULTIPLAYER_MATCHMAKING=false npm run dev`.
