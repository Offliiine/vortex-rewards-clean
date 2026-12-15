// ========== PRIZE STRUCTURE ==========
const RUBY_PRIZES = [175, 125, 100, 75, 50, 30, 20, 10, 10, 5];     // Coins
const UPGRADER_PRIZES = [250, 175, 125, 75, 50, 30, 15, 10, 10, 10]; // USD

// Fallback end dates (used if API doesn't supply one)
const FALLBACK_ENDS = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();

// ========== SAMPLE DATA (shown only if API is offline) ==========
const sampleRuby = [
  { rank: 1, user: { username: "Hi****er", avatar: null }, wager: 328402 },
  { rank: 2, user: { username: "S****.", avatar: null }, wager: 81744 },
  { rank: 3, user: { username: "im****..", avatar: null }, wager: 72848 },
  { rank: 4, user: { username: "e****.", avatar: null }, wager: 37092 },
  { rank: 5, user: { username: "n****.", avatar: null }, wager: 28800 },
  { rank: 6, user: { username: "vo****..", avatar: null }, wager: 7625 },
  { rank: 7, user: { username: "ja****..", avatar: null }, wager: 6316 },
  { rank: 8, user: { username: "カ****..", avatar: null }, wager: 5720 },
  { rank: 9, user: { username: "pr****..", avatar: null }, wager: 5100 },
  { rank: 10, user: { username: "xx****.", avatar: null }, wager: 4984 },
];

const sampleUpgrader = [
  { rank: 1, user: { username: "Hi****er", avatar: null }, wager: 328402 },
  { rank: 2, user: { username: "S****.", avatar: null }, wager: 81744 },
  { rank: 3, user: { username: "im****..", avatar: null }, wager: 72848 },
  { rank: 4, user: { username: "e****.", avatar: null }, wager: 37092 },
  { rank: 5, user: { username: "n****.", avatar: null }, wager: 28800 },
  { rank: 6, user: { username: "vo****..", avatar: null }, wager: 7625 },
  { rank: 7, user: { username: "ja****..", avatar: null }, wager: 6316 },
  { rank: 8, user: { username: "カ****..", avatar: null }, wager: 5720 },
  { rank: 9, user: { username: "pr****..", avatar: null }, wager: 5100 },
  { rank: 10, user: { username: "xx****.", avatar: null }, wager: 4984 },
];

// ========== HELPERS ==========
function formatCoins(cents) {
  const coins = cents / 100;
  return coins.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " C";
}

function formatUSD(cents) {
  // Upgrader also returns cents
  const dollars = cents / 100;
  return "$" + dollars.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getPrize(prizes, rank) {
  return prizes[rank - 1] ?? 0;
}

function avatarHtml(user) {
  if (user?.avatar) return `<img src="${user.avatar}" alt="" />`;
  const initial = (user?.username || "?").charAt(0).toUpperCase();
  return initial;
}

// ========== RENDER ==========
function renderPodium(containerId, players, prizes, isCoins = true) {
  const el = document.getElementById(containerId);
  if (!el) return;

  const order = [1, 0, 2]; // visual: 2nd | 1st | 3rd
  const top3 = players.slice(0, 3);

  el.innerHTML = order
    .map((idx) => {
      const p = top3[idx];
      if (!p) return `<div class="podium-card empty"></div>`;

      const rank = p.rank;
      const prize = getPrize(prizes, rank);
      const wagerStr = isCoins ? formatCoins(p.wager) : formatUSD(p.wager);
      const prizeStr = isCoins ? prize + " C" : "$" + prize;

      return `
        <div class="podium-card ${rank === 1 ? "first" : ""}">
          <div class="rank-badge">#${rank}</div>
          <div class="avatar">${avatarHtml(p.user)}</div>
          <div class="username">${p.user.username}</div>
          <div class="wagered-label">Wagered</div>
          <div class="wagered-value">${wagerStr}</div>
          <div class="prize-value">${prizeStr}</div>
        </div>
      `;
    })
    .join("");
}

function renderTable(tbodyId, players, prizes, isCoins = true) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;

  tbody.innerHTML = players
    .map((p) => {
      const prize = getPrize(prizes, p.rank);
      const wagerStr = isCoins ? formatCoins(p.wager) : formatUSD(p.wager);
      const prizeStr = isCoins ? (prize ? prize + " C" : "—") : prize ? "$" + prize : "—";

      return `
        <tr>
          <td class="place-cell">#${p.rank}</td>
          <td>
            <div class="user-cell">
              <div class="user-avatar">${avatarHtml(p.user)}</div>
              <span>${p.user.username}</span>
            </div>
          </td>
          <td class="wager-cell">${wagerStr}</td>
          <td class="prize-cell">${prizeStr}</td>
        </tr>
      `;
    })
    .join("");
}

// ========== COUNTDOWN ==========
const countdownIntervals = {};

function startCountdown(endIso, ids, key) {
  if (countdownIntervals[key]) clearInterval(countdownIntervals[key]);

  const end = new Date(endIso).getTime();

  function tick() {
    const now = Date.now();
    let diff = Math.max(0, end - now);

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    diff -= days * 1000 * 60 * 60 * 24;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    diff -= hours * 1000 * 60 * 60;
    const mins = Math.floor(diff / (1000 * 60));
    diff -= mins * 1000 * 60;
    const secs = Math.floor(diff / 1000);

    const d = document.getElementById(ids.days);
    const h = document.getElementById(ids.hours);
    const m = document.getElementById(ids.mins);
    const s = document.getElementById(ids.secs);
    if (d) d.textContent = String(days).padStart(2, "0");
    if (h) h.textContent = String(hours).padStart(2, "0");
    if (m) m.textContent = String(mins).padStart(2, "0");
    if (s) s.textContent = String(secs).padStart(2, "0");
  }

  tick();
  countdownIntervals[key] = setInterval(tick, 1000);
}

// ========== DATA LOADING ==========
async function loadRubyData() {
  try {
    const res = await fetch("/api/csgoruby");
    if (!res.ok) throw new Error("API not available");
    const data = await res.json();

    const players = (data.players || []).map((p) => ({
      rank: p.rank,
      user: p.user,
      wager: p.wager,
    }));

    // Prefer API prizes if present, else our fixed list
    const prizes =
      data.prizes && data.prizes.length
        ? data.prizes.map((p) => p.amount / 100)
        : RUBY_PRIZES;

    const endsAt = data.endsAt || FALLBACK_ENDS;

    renderPodium("podium-ruby", players, prizes, true);
    renderTable("table-ruby", players, prizes, true);
    startCountdown(endsAt, {
      days: "ruby-days",
      hours: "ruby-hours",
      mins: "ruby-mins",
      secs: "ruby-secs",
    }, "ruby");
  } catch (err) {
    console.warn("Using sample CSGORuby data:", err.message);
    renderPodium("podium-ruby", sampleRuby, RUBY_PRIZES, true);
    renderTable("table-ruby", sampleRuby, RUBY_PRIZES, true);
    startCountdown(FALLBACK_ENDS, {
      days: "ruby-days",
      hours: "ruby-hours",
      mins: "ruby-mins",
      secs: "ruby-secs",
    }, "ruby");
  }
}

async function loadUpgraderData() {
  try {
    const res = await fetch("/api/upgrader");
    if (!res.ok) throw new Error("API not available");
    const data = await res.json();

    const players = (data.players || []).map((p) => ({
      rank: p.rank,
      user: p.user,
      wager: p.wager, // cents
    }));

    const endsAt = data.endsAt || FALLBACK_ENDS;

    renderPodium("podium-upgrader", players, UPGRADER_PRIZES, false);
    renderTable("table-upgrader", players, UPGRADER_PRIZES, false);
    startCountdown(endsAt, {
      days: "upg-days",
      hours: "upg-hours",
      mins: "upg-mins",
      secs: "upg-secs",
    }, "upgrader");
  } catch (err) {
    console.warn("Using sample Upgrader data:", err.message);
    renderPodium("podium-upgrader", sampleUpgrader, UPGRADER_PRIZES, false);
    renderTable("table-upgrader", sampleUpgrader, UPGRADER_PRIZES, false);
    startCountdown(FALLBACK_ENDS, {
      days: "upg-days",
      hours: "upg-hours",
      mins: "upg-mins",
      secs: "upg-secs",
    }, "upgrader");
  }
}

// ========== TABS ==========
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".board").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("board-" + btn.dataset.tab).classList.add("active");
  });
});

// ========== COPY CODE ==========
function copyCode() {
  navigator.clipboard.writeText("VORTEX").then(() => {
    const btn = document.querySelector(".btn-outline");
    if (!btn) return;
    const original = btn.textContent;
    btn.textContent = "Copied!";
    setTimeout(() => (btn.textContent = original), 1500);
  });
}

// ========== INIT ==========
loadRubyData();
loadUpgraderData();

// Refresh CSGORuby every 60s, Upgrader every 5 min
setInterval(loadRubyData, 60_000);
setInterval(loadUpgraderData, 300_000);
