# VORTEX Rewards

Live leaderboard site for CSGORuby, Upgrader, and Packy.gg under code **VORTEX**.

## Run locally

```bash
npm install
export CSGORUBY_API_KEY="your_csgoruby_key"
export UPGRADER_API_KEY="your_upgrader_key"
export PACKY_API_KEY="your_packy_key"
export ADMIN_PASSWORD="choose_a_password"
npm start
```

- Public site: http://localhost:3000
- Admin panel: http://localhost:3000/admin.html

## Railway

Keep the existing environment variables:

- `PORT`
- `CSGORUBY_API_KEY`
- `UPGRADER_API_KEY`
- `PACKY_API_KEY`
- `PACKY_CUSTOM_KEY`
- `ADMIN_PASSWORD`

Start command remains `npm start`.

## Public APIs

These routes send `Access-Control-Allow-Origin: *` so the OBS overlay can read live standings:

- `/api/csgoruby`
- `/api/upgrader`
- `/api/packy`

Wager and prize amounts are returned in hundredths (cents or coin-cents).
