# VORTEX Rewards

Live leaderboard site for CSGORuby + Upgrader under code **VORTEX**.

Includes a simple **Admin Panel** so you can edit rankings, prizes, and end dates without coding.

---

## How to run (first time)

1. Open a terminal in the `vortex-rewards` folder
2. Run these commands one by one:

```bash
npm install
```

```bash
export CSGORUBY_API_KEY="your_csgoruby_key"
export UPGRADER_API_KEY="your_upgrader_key"
export ADMIN_PASSWORD="choose_a_password"
```

```bash
npm start
```

3. Open your browser:
   - Public site → http://localhost:3000
   - Admin panel → http://localhost:3000/admin.html

---

## Admin Panel

Go to: **http://localhost:3000/admin.html**

Default password (if you didn’t set one): `vortexadmin`  
**Change it** by setting `ADMIN_PASSWORD` when you start the server.

### What you can do in the Admin Panel

- Change the end date of each leaderboard
- Edit the prize amounts for every place
- Manually override the entire player ranking (useful if the API is wrong or delayed)
- Clear the override to go back to live API data

Changes appear on the public page within a few seconds.

---

## Prize Structure (default)

| Place | CSGORuby | Upgrader |
|-------|----------|----------|
| 1st   | 175 C    | $250     |
| 2nd   | 125 C    | $175     |
| 3rd   | 100 C    | $125     |
| 4th   | 75 C     | $75      |
| 5th   | 50 C     | $50      |
| 6th   | 30 C     | $30      |
| 7th   | 20 C     | $15      |
| 8th   | 10 C     | $10      |
| 9th   | 10 C     | $10      |
| 10th  | 5 C      | $10      |

You can change these anytime in the Admin Panel.

---

## Putting it online later

Once you’re happy with how it looks, we can put it on a free host (Railway, Render, etc.) so you get a real public link.

Just say “put it online” and I’ll guide you.
