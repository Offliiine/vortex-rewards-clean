/**
 * VORTEX Rewards — Node server
 *
 * Features:
 * - Live CSGORuby + Upgrader leaderboards
 * - Simple password-protected Admin panel
 * - Manual overrides for players / prizes / end dates
 *
 * Run:
 *   CSGORUBY_API_KEY=xxx UPGRADER_API_KEY=yyy ADMIN_PASSWORD=yourpassword node server.mjs
 */

import express from "express";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { readFileSync, writeFileSync, existsSync } from "fs";
import crypto from "crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, "..", "public");
const dataFile = join(__dirname, "admin-data.json");

const RUBY_ENDPOINT = "https://api.csgoruby.com/affiliate/creator/get-stats";
const UPGRADER_ENDPOINT = "https://api.upgrader.com/affiliate/creator/get-stats"; // confirm with Upgrader if needed

const RUBY_CACHE_MS = 60_000;
const UPGRADER_CACHE_MS = 300_000;

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "vortexadmin";
const tokens = new Set(); // simple in-memory tokens

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

// ========== ADMIN DATA STORAGE ==========
function loadAdminData() {
  if (!existsSync(dataFile)) {
    return {
      rubyEndsAt: null,
      upgraderEndsAt: null,
      rubyPrizes: [175, 125, 100, 75, 50, 30, 20, 10, 10, 5],
      upgraderPrizes: [250, 175, 125, 75, 50, 30, 15, 10, 10, 10],
      rubyPlayers: [],
      upgraderPlayers: [],
      packyPlayers: [],
      packyEndsAt: null,
      rubyPlayLink: "https://csgoruby.com/r/VORTEX",
      upgPlayLink: "https://upgrader.com/",
      discord: "",
      twitter: "",
      instagram: "",
      youtube: "",
    };
  }
  return JSON.parse(readFileSync(dataFile, "utf8"));
}

function saveAdminData(data) {
  writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

let adminData = loadAdminData();

// ========== CACHES ==========
let rubyCache = { at: 0, body: null };
let upgraderCache = { at: 0, body: null };

// ========== API FETCHERS ==========
async function fetchRubyLeaderboard() {
  const key = process.env.CSGORUBY_API_KEY;
  if (!key) throw new Error("CSGORUBY_API_KEY is not set");

  const response = await fetch(RUBY_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apikey: key }),
  });
  const json = await response.json();
  if (json.error) throw new Error(json.msg || json.error || "CSGORuby API error");

  const data = json.data;
  const pool = data.leaderboard?.config?.value ?? 0;
  const prizeAmount = (r) =>
    r.winnings != null ? r.winnings : Math.floor((pool * (r.percentage ?? 0)) / 100);

  return {
    players: data.summarizedBets || [],
    prizes: (data.leaderboard?.rewards || []).map((r) => ({
      place: r.place,
      amount: prizeAmount(r),
    })),
    endsAt: data.dateRange?.to || data.leaderboard?.currentEntry?.end || null,
  };
}

async function fetchUpgraderLeaderboard() {
  const key = process.env.UPGRADER_API_KEY;
  if (!key) throw new Error("UPGRADER_API_KEY is not set");

  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const fromDate = new Date(now);
  fromDate.setDate(fromDate.getDate() - 14);
  const from = fromDate.toISOString().slice(0, 10);

  const response = await fetch(UPGRADER_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apikey: key, from, to }),
  });
  const json = await response.json();
  if (json.error) throw new Error(json.msg || json.error || "Upgrader API error");

  const data = json.data;
  const players = (data.summarizedBets || []).map((p, i) => ({
    rank: i + 1,
    user: p.user,
    wager: p.wager,
    bets: p.bets,
  }));

  return { players, endsAt: data.dateRange?.to || null };
}

// ========== PUBLIC API ROUTES ==========
const PACKY_ENDPOINT = "https://packy.gg/v1/affiliate/leaderboard/external";
const PACKY_CACHE_MS = 60_000;

let packyCache = { at: 0, body: null };

async function fetchPackyLeaderboard() {
  const apiKey = process.env.PACKY_API_KEY;
  const customKey = process.env.PACKY_CUSTOM_KEY;
  if (!apiKey) throw new Error("PACKY_API_KEY is not set");

  const headers = { "X-API-Key": apiKey };
  if (customKey) headers["x-custom-key"] = customKey;

  const response = await fetch(PACKY_ENDPOINT, { headers });
  const json = await response.json();
  if (!json.success) throw new Error(json.message || "Packy API error");

  const boards = json.data?.leaderboards || [];
  const active = boards.find((b) => b.time_status === "active") || boards[0];
  if (!active) return { players: [], endsAt: null, prizes: [] };

  const players = (active.entries || []).map((e) => ({
    rank: e.rank,
    user: { username: e.username || "—", avatar: e.image_url },
    wager: Math.round(parseFloat(e.total_wagered_usd || "0") * 100),
  }));

  const prizes = (active.prize_tiers || []).map((t) => ({
    place: t.position,
    amount: Math.round(parseFloat(t.prize_amount_usd || "0") * 100),
  }));

  return {
    players,
    prizes,
    endsAt: active.end_date || null,
    pool: active.total_prize_usd || null,
  };
}

app.get("/api/packy", async (req, res) => {
  try {
    if (adminData.packyPlayers && adminData.packyPlayers.length > 0) {
      return res.json({
        players: adminData.packyPlayers.map((p) => ({
          rank: p.rank,
          user: { username: p.username, avatar: null },
          wager: Math.round(p.wager * 100),
        })),
        endsAt: adminData.packyEndsAt,
        source: "override",
      });
    }

    if (Date.now() - packyCache.at > PACKY_CACHE_MS || !packyCache.body) {
      packyCache.at = Date.now();
      try {
        packyCache.body = await fetchPackyLeaderboard();
      } catch (err) {
        console.error("[Packy]", err.message);
        if (!packyCache.body) return res.json({ players: [], endsAt: null, source: "error" });
      }
    }

    const body = packyCache.body || { players: [], endsAt: null };
    res.json({ ...body, source: "live" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/csgoruby", async (req, res) => {
  try {
    // Prefer manual override if set
    if (adminData.rubyPlayers && adminData.rubyPlayers.length > 0) {
      return res.json({
        players: adminData.rubyPlayers.map((p) => ({
          rank: p.rank,
          user: { username: p.username, avatar: null },
          wager: Math.round(p.wager * 100), // convert display coins → cents for frontend
        })),
        prizes: adminData.rubyPrizes.map((amount, i) => ({ place: i + 1, amount: amount * 100 })),
        endsAt: adminData.rubyEndsAt,
        source: "override",
      });
    }

    if (Date.now() - rubyCache.at > RUBY_CACHE_MS || !rubyCache.body) {
      rubyCache.at = Date.now();
      try {
        rubyCache.body = await fetchRubyLeaderboard();
      } catch (err) {
        console.error("[CSGORuby]", err.message);
      }
    }

    const body = rubyCache.body || { players: [], prizes: [], endsAt: null };
    res.json({
      ...body,
      endsAt: adminData.rubyEndsAt || body.endsAt,
      prizes: adminData.rubyPrizes
        ? adminData.rubyPrizes.map((a, i) => ({ place: i + 1, amount: a * 100 }))
        : body.prizes,
      source: "api",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/upgrader", async (req, res) => {
  try {
    if (adminData.upgraderPlayers && adminData.upgraderPlayers.length > 0) {
      return res.json({
        players: adminData.upgraderPlayers.map((p) => ({
          rank: p.rank,
          user: { username: p.username, avatar: null },
          wager: Math.round(p.wager * 100), // dollars → cents
        })),
        endsAt: adminData.upgraderEndsAt,
        source: "override",
      });
    }

    if (Date.now() - upgraderCache.at > UPGRADER_CACHE_MS || !upgraderCache.body) {
      upgraderCache.at = Date.now();
      try {
        upgraderCache.body = await fetchUpgraderLeaderboard();
      } catch (err) {
        console.error("[Upgrader]", err.message);
      }
    }

    const body = upgraderCache.body || { players: [], endsAt: null };
    res.json({
      ...body,
      endsAt: adminData.upgraderEndsAt || body.endsAt,
      source: "api",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== ADMIN AUTH ==========
function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.replace("Bearer ", "");
  if (!tokens.has(token)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.post("/api/admin/login", (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Wrong password" });
  }
  const token = crypto.randomBytes(24).toString("hex");
  tokens.add(token);
  res.json({ token });
});

app.get("/api/admin/data", requireAdmin, (req, res) => {
  res.json(adminData);
});

app.post("/api/admin/packy-api", requireAdmin, (req, res) => {
  const { packyApiKey, packyEndpoint } = req.body || {};
  if (packyApiKey !== undefined) adminData.packyApiKey = packyApiKey;
  if (packyEndpoint !== undefined) adminData.packyEndpoint = packyEndpoint;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.post("/api/admin/dates", requireAdmin, (req, res) => {
  const { rubyStartsAt, rubyEndsAt, upgraderStartsAt, upgraderEndsAt, packyStartsAt, packyEndsAt } = req.body || {};
  if (rubyStartsAt !== undefined) adminData.rubyStartsAt = rubyStartsAt;
  if (rubyEndsAt !== undefined) adminData.rubyEndsAt = rubyEndsAt;
  if (upgraderStartsAt !== undefined) adminData.upgraderStartsAt = upgraderStartsAt;
  if (upgraderEndsAt !== undefined) adminData.upgraderEndsAt = upgraderEndsAt;
  if (packyStartsAt !== undefined) adminData.packyStartsAt = packyStartsAt;
  if (packyEndsAt !== undefined) adminData.packyEndsAt = packyEndsAt;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.post("/api/admin/prizes", requireAdmin, (req, res) => {
  const { rubyPrizes, upgraderPrizes } = req.body || {};
  if (rubyPrizes) adminData.rubyPrizes = rubyPrizes;
  if (upgraderPrizes) adminData.upgraderPrizes = upgraderPrizes;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.post("/api/admin/players", requireAdmin, (req, res) => {
  const { rubyPlayers, upgraderPlayers } = req.body || {};
  if (rubyPlayers !== undefined) adminData.rubyPlayers = rubyPlayers;
  if (upgraderPlayers !== undefined) adminData.upgraderPlayers = upgraderPlayers;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.get("/api/settings", (req, res) => {
  res.json({
    rubyPlayLink: adminData.rubyPlayLink || "",
    upgPlayLink: adminData.upgPlayLink || "",
    discord: adminData.discord || "",
    twitter: adminData.twitter || "",
    instagram: adminData.instagram || "",
    youtube: adminData.youtube || "",
  });
});

app.post("/api/admin/links", requireAdmin, (req, res) => {
  const { rubyPlayLink, upgPlayLink, discord, twitter, instagram, youtube } = req.body || {};
  if (rubyPlayLink !== undefined) adminData.rubyPlayLink = rubyPlayLink;
  if (upgPlayLink !== undefined) adminData.upgPlayLink = upgPlayLink;
  if (discord !== undefined) adminData.discord = discord;
  if (twitter !== undefined) adminData.twitter = twitter;
  if (instagram !== undefined) adminData.instagram = instagram;
  if (youtube !== undefined) adminData.youtube = youtube;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    csgorubyKey: Boolean(process.env.CSGORUBY_API_KEY),
    upgraderKey: Boolean(process.env.UPGRADER_API_KEY),
    hasAdminPassword: Boolean(process.env.ADMIN_PASSWORD),
  });
});

// Static + SPA
app.use(express.static(publicDir));
app.get("*", (req, res) => {
  res.sendFile(join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n  VORTEX Rewards → http://localhost:${PORT}`);
  console.log(`  Admin panel   → http://localhost:${PORT}/admin.html`);
  console.log(`  CSGORuby key  : ${Boolean(process.env.CSGORUBY_API_KEY)}`);
  console.log(`  Upgrader key  : ${Boolean(process.env.UPGRADER_API_KEY)}`);
  console.log(`  Admin pass    : ${ADMIN_PASSWORD === "vortexadmin" ? "vortexadmin (default — change it!)" : "custom"}\n`);
});
