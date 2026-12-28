/**
 * VORTEX Rewards
 *
 * Live CSGORuby, Upgrader, and Packy.gg leaderboards for code VORTEX.
 * Admin overrides stay available at /admin.html.
 *
 * Env (Railway):
 *   PORT, CSGORUBY_API_KEY, UPGRADER_API_KEY, PACKY_API_KEY,
 *   PACKY_CUSTOM_KEY, ADMIN_PASSWORD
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
const UPGRADER_ENDPOINT = "https://api.upgrader.com/affiliate/creator/get-stats";
const PACKY_ENDPOINT = "https://packy.gg/v1/affiliate/leaderboard/external";

const RUBY_CACHE_MS = 60_000;
const UPGRADER_CACHE_MS = 300_000;
const PACKY_CACHE_MS = 60_000;

const DEFAULT_RUBY_PRIZES = [175, 95, 55, 25, 15, 10, 10, 5, 5, 5];
const DEFAULT_UPGRADER_PRIZES = [250, 175, 125, 75, 50, 30, 15, 10, 10, 10];
const DEFAULT_PACKY_PRIZES = [175, 100, 65, 45, 30, 25, 20, 15, 15, 10];

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "vortexadmin";
const tokens = new Set();

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;

function defaultAdminData() {
  return {
    rubyEndsAt: null,
    upgraderEndsAt: null,
    packyEndsAt: null,
    rubyStartsAt: null,
    upgraderStartsAt: null,
    packyStartsAt: null,
    rubyPrizes: [...DEFAULT_RUBY_PRIZES],
    upgraderPrizes: [...DEFAULT_UPGRADER_PRIZES],
    packyPrizes: [...DEFAULT_PACKY_PRIZES],
    rubyPlayers: [],
    upgraderPlayers: [],
    packyPlayers: [],
    rubyPlayLink: "https://csgoruby.com/r/VORTEX",
    upgPlayLink: "https://upgrader.com/",
    discord: "",
    twitter: "",
    instagram: "",
    youtube: "",
  };
}

function loadAdminData() {
  if (!existsSync(dataFile)) return defaultAdminData();
  try {
    return { ...defaultAdminData(), ...JSON.parse(readFileSync(dataFile, "utf8")) };
  } catch (err) {
    console.error("[admin-data]", err.message);
    return defaultAdminData();
  }
}

function saveAdminData(data) {
  writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

let adminData = loadAdminData();

const caches = {
  ruby: { at: 0, body: null, inflight: null },
  upgrader: { at: 0, body: null, inflight: null },
  packy: { at: 0, body: null, inflight: null },
};

function toCents(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

function dollarsToCents(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

function prizeList(amounts) {
  return (amounts || []).map((amount, i) => ({
    place: i + 1,
    amount: dollarsToCents(amount),
  }));
}

function poolFromPrizes(prizes) {
  return (prizes || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

function previewPoolCents(value, prizes) {
  if (value == null || value === "") return poolFromPrizes(prizes);
  const n = Number(value);
  if (!Number.isFinite(n)) return poolFromPrizes(prizes);
  if (String(value).includes(".") || n < 1000) return dollarsToCents(n);
  return Math.round(n);
}

function usernameOf(player) {
  return (
    player?.user?.username ||
    player?.username ||
    player?.name ||
    player?.user?.name ||
    "Hidden User"
  );
}

function avatarOf(player) {
  return player?.user?.avatar || player?.avatar || player?.image_url || null;
}

function wagerOf(player) {
  const raw = player?.wager ?? player?.wagered ?? player?.total_wagered ?? player?.amount ?? 0;
  return toCents(raw);
}

function normalizePlayers(players) {
  const list = (players || []).map((p) => ({
    user: {
      id: p?.user?.id ?? p?.id ?? null,
      username: String(usernameOf(p)),
      avatar: avatarOf(p),
    },
    wager: wagerOf(p),
    bets: Number(p?.bets) || 0,
    rank: Number(p?.rank) || 0,
  }));

  list.sort((a, b) => {
    if (b.wager !== a.wager) return b.wager - a.wager;
    if (a.rank && b.rank) return a.rank - b.rank;
    return 0;
  });

  return list.map((p, i) => ({ ...p, rank: i + 1 }));
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function ymd(date) {
  return date.toISOString().slice(0, 10);
}

function publicCors(req, res, next) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
}

async function cachedFetch(cache, ttl, loader) {
  const fresh = cache.body && Date.now() - cache.at < ttl;
  if (fresh) return cache.body;
  if (cache.inflight) return cache.inflight;

  cache.inflight = (async () => {
    try {
      const body = await loader();
      cache.body = body;
      cache.at = Date.now();
      return body;
    } catch (err) {
      console.error(err.message);
      if (cache.body) return cache.body;
      throw err;
    } finally {
      cache.inflight = null;
    }
  })();

  return cache.inflight;
}

async function fetchRubyLeaderboard() {
  const key = process.env.CSGORUBY_API_KEY;
  if (!key) throw new Error("[CSGORuby] CSGORUBY_API_KEY is not set");

  const response = await fetch(RUBY_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apikey: key }),
  });
  if (!response.ok) throw new Error(`[CSGORuby] HTTP ${response.status}`);
  const json = await response.json();
  if (json.error) throw new Error(`[CSGORuby] ${json.msg || json.error || "API error"}`);

  const data = json.data || {};
  return {
    players: normalizePlayers(data.summarizedBets || data.players || []),
    endsAt: data.dateRange?.to || data.leaderboard?.currentEntry?.end || null,
    startsAt: data.dateRange?.from || data.leaderboard?.currentEntry?.start || null,
  };
}

function upgraderWindow() {
  const now = new Date();
  const start = parseDate(adminData.upgraderStartsAt);
  const end = parseDate(adminData.upgraderEndsAt);
  const toDate = end && end < now ? end : now;
  let fromDate = start;
  if (!fromDate) {
    fromDate = new Date(toDate);
    fromDate.setDate(fromDate.getDate() - 14);
  }
  return { from: ymd(fromDate), to: ymd(toDate) };
}

async function fetchUpgraderLeaderboard() {
  const key = process.env.UPGRADER_API_KEY;
  if (!key) throw new Error("[Upgrader] UPGRADER_API_KEY is not set");

  const { from, to } = upgraderWindow();
  const response = await fetch(UPGRADER_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apikey: key, from, to }),
  });
  if (!response.ok) throw new Error(`[Upgrader] HTTP ${response.status}`);
  const json = await response.json();
  if (json.error) throw new Error(`[Upgrader] ${json.msg || json.error || "API error"}`);

  const data = json.data || {};
  return {
    players: normalizePlayers(data.summarizedBets || data.players || []),
    endsAt: data.dateRange?.to || null,
    startsAt: data.dateRange?.from || null,
  };
}

async function fetchPackyLeaderboard() {
  const apiKey = process.env.PACKY_API_KEY;
  const customKey = process.env.PACKY_CUSTOM_KEY;
  if (!apiKey) throw new Error("[Packy] PACKY_API_KEY is not set");

  const headers = { "X-API-Key": apiKey };
  if (customKey) headers["x-custom-key"] = customKey;

  const response = await fetch(PACKY_ENDPOINT, { headers });
  if (!response.ok) throw new Error(`[Packy] HTTP ${response.status}`);
  const json = await response.json();
  if (!json.success) throw new Error(`[Packy] ${json.message || "API error"}`);

  const boards = json.data?.leaderboards || [];
  const active = boards.find((b) => b.time_status === "active") || boards[0];
  if (!active) return { players: [], endsAt: null, startsAt: null, prizes: [], pool: null };

  const players = normalizePlayers(
    (active.entries || []).map((e) => ({
      rank: e.rank,
      user: { username: e.username || "Hidden User", avatar: e.image_url || null },
      wager: dollarsToCents(e.total_wagered_usd || 0),
    }))
  );

  const prizes = (active.prize_tiers || []).map((t) => ({
    place: Number(t.position) || 0,
    amount: dollarsToCents(t.prize_amount_usd || 0),
  }));

  return {
    players,
    prizes,
    endsAt: active.end_date || null,
    startsAt: active.start_date || null,
    pool: active.total_prize_usd != null ? dollarsToCents(active.total_prize_usd) : poolFromPrizes(prizes),
  };
}

function overridePlayers(rows) {
  return normalizePlayers(
    (rows || []).map((p) => ({
      rank: p.rank,
      user: { username: p.username, avatar: null },
      wager: dollarsToCents(p.wager),
    }))
  );
}

async function loadPreviewSnapshot(name) {
  const dir = process.env.VORTEX_PREVIEW_DIR;
  if (!dir) return null;
  const file = join(dir, `${name}.json`);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8"));
}

function sendBoard(res, payload) {
  res.json(payload);
}

app.options(["/api/csgoruby", "/api/upgrader", "/api/packy", "/api/settings", "/api/health"], publicCors);

app.get("/api/csgoruby", publicCors, async (req, res) => {
  try {
    const prizes = prizeList(adminData.rubyPrizes?.length ? adminData.rubyPrizes : DEFAULT_RUBY_PRIZES);
    if (adminData.rubyPlayers?.length) {
      return sendBoard(res, {
        players: overridePlayers(adminData.rubyPlayers),
        prizes,
        pool: poolFromPrizes(prizes),
        endsAt: adminData.rubyEndsAt,
        startsAt: adminData.rubyStartsAt,
        unit: "coins",
        source: "override",
      });
    }

    let body = null;
    try {
      body = await cachedFetch(caches.ruby, RUBY_CACHE_MS, fetchRubyLeaderboard);
    } catch (err) {
      const preview = await loadPreviewSnapshot("csgoruby");
      if (preview) body = { players: normalizePlayers(preview.players), endsAt: preview.endsAt, startsAt: preview.startsAt };
      else throw err;
    }

    sendBoard(res, {
      players: body.players || [],
      prizes,
      pool: poolFromPrizes(prizes),
      endsAt: adminData.rubyEndsAt || body.endsAt || null,
      startsAt: adminData.rubyStartsAt || body.startsAt || null,
      unit: "coins",
      source: "api",
    });
  } catch (err) {
    res.status(500).json({ error: err.message, players: [], prizes: [], endsAt: null });
  }
});

app.get("/api/upgrader", publicCors, async (req, res) => {
  try {
    const prizes = prizeList(adminData.upgraderPrizes?.length ? adminData.upgraderPrizes : DEFAULT_UPGRADER_PRIZES);
    if (adminData.upgraderPlayers?.length) {
      return sendBoard(res, {
        players: overridePlayers(adminData.upgraderPlayers),
        prizes,
        pool: poolFromPrizes(prizes),
        endsAt: adminData.upgraderEndsAt,
        startsAt: adminData.upgraderStartsAt,
        unit: "usd",
        source: "override",
      });
    }

    let body = null;
    try {
      body = await cachedFetch(caches.upgrader, UPGRADER_CACHE_MS, fetchUpgraderLeaderboard);
    } catch (err) {
      const preview = await loadPreviewSnapshot("upgrader");
      if (preview) body = { players: normalizePlayers(preview.players), endsAt: preview.endsAt, startsAt: preview.startsAt };
      else throw err;
    }

    sendBoard(res, {
      players: body.players || [],
      prizes,
      pool: poolFromPrizes(prizes),
      endsAt: adminData.upgraderEndsAt || body.endsAt || null,
      startsAt: adminData.upgraderStartsAt || body.startsAt || null,
      unit: "usd",
      source: "api",
    });
  } catch (err) {
    res.status(500).json({ error: err.message, players: [], prizes: [], endsAt: null });
  }
});

app.get("/api/packy", publicCors, async (req, res) => {
  try {
    const fallbackPrizes = prizeList(adminData.packyPrizes?.length ? adminData.packyPrizes : DEFAULT_PACKY_PRIZES);
    if (adminData.packyPlayers?.length) {
      return sendBoard(res, {
        players: overridePlayers(adminData.packyPlayers),
        prizes: fallbackPrizes,
        pool: poolFromPrizes(fallbackPrizes),
        endsAt: adminData.packyEndsAt,
        startsAt: adminData.packyStartsAt,
        unit: "usd",
        source: "override",
      });
    }

    let body = null;
    try {
      body = await cachedFetch(caches.packy, PACKY_CACHE_MS, fetchPackyLeaderboard);
    } catch (err) {
      const preview = await loadPreviewSnapshot("packy");
      if (preview) {
        body = {
          players: normalizePlayers(preview.players),
          prizes: preview.prizes || fallbackPrizes,
          pool: previewPoolCents(preview.pool, preview.prizes || fallbackPrizes),
          endsAt: preview.endsAt,
          startsAt: preview.startsAt,
        };
      } else {
        throw err;
      }
    }

    const prizes = body.prizes?.length ? body.prizes : fallbackPrizes;
    sendBoard(res, {
      players: body.players || [],
      prizes,
      pool: body.pool || poolFromPrizes(prizes),
      endsAt: adminData.packyEndsAt || body.endsAt || null,
      startsAt: adminData.packyStartsAt || body.startsAt || null,
      unit: "usd",
      source: "live",
    });
  } catch (err) {
    res.status(500).json({ error: err.message, players: [], prizes: [], endsAt: null });
  }
});

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.replace("Bearer ", "");
  if (!tokens.has(token)) return res.status(401).json({ error: "Unauthorized" });
  next();
}

app.post("/api/admin/login", (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) return res.status(401).json({ error: "Wrong password" });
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
  const keys = ["rubyStartsAt", "rubyEndsAt", "upgraderStartsAt", "upgraderEndsAt", "packyStartsAt", "packyEndsAt"];
  for (const key of keys) {
    if (req.body?.[key] !== undefined) adminData[key] = req.body[key];
  }
  caches.upgrader.at = 0;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.post("/api/admin/prizes", requireAdmin, (req, res) => {
  const { rubyPrizes, upgraderPrizes, packyPrizes } = req.body || {};
  if (rubyPrizes) adminData.rubyPrizes = rubyPrizes;
  if (upgraderPrizes) adminData.upgraderPrizes = upgraderPrizes;
  if (packyPrizes) adminData.packyPrizes = packyPrizes;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.post("/api/admin/players", requireAdmin, (req, res) => {
  const { rubyPlayers, upgraderPlayers, packyPlayers } = req.body || {};
  if (rubyPlayers !== undefined) adminData.rubyPlayers = rubyPlayers;
  if (upgraderPlayers !== undefined) adminData.upgraderPlayers = upgraderPlayers;
  if (packyPlayers !== undefined) adminData.packyPlayers = packyPlayers;
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.get("/api/settings", publicCors, (req, res) => {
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
  const keys = ["rubyPlayLink", "upgPlayLink", "discord", "twitter", "instagram", "youtube"];
  for (const key of keys) {
    if (req.body?.[key] !== undefined) adminData[key] = req.body[key];
  }
  saveAdminData(adminData);
  res.json({ ok: true });
});

app.get("/api/health", publicCors, (req, res) => {
  res.json({
    ok: true,
    csgorubyKey: Boolean(process.env.CSGORUBY_API_KEY),
    upgraderKey: Boolean(process.env.UPGRADER_API_KEY),
    packyKey: Boolean(process.env.PACKY_API_KEY),
    hasAdminPassword: Boolean(process.env.ADMIN_PASSWORD),
  });
});

app.use(express.static(publicDir));
app.get("*", (req, res) => {
  res.sendFile(join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n  VORTEX Rewards → http://localhost:${PORT}`);
  console.log(`  Admin panel   → http://localhost:${PORT}/admin.html`);
  console.log(`  CSGORuby key  : ${Boolean(process.env.CSGORUBY_API_KEY)}`);
  console.log(`  Upgrader key  : ${Boolean(process.env.UPGRADER_API_KEY)}`);
  console.log(`  Packy key     : ${Boolean(process.env.PACKY_API_KEY)}`);
  console.log(`  Admin pass    : ${ADMIN_PASSWORD === "vortexadmin" ? "vortexadmin (default — change it!)" : "custom"}\n`);
});
