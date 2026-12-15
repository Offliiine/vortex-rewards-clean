const PRIZES_RUBY = [175, 125, 100, 75, 50, 30, 20, 10, 10, 5];
const PRIZES_UPG = [250, 175, 125, 75, 50, 30, 15, 10, 10, 10];

let currentPlatform = "csgoruby";
let currentEndsAt = null;

function formatCoins(cents) {
  return (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " C";
}
function formatUSD(cents) {
  return "$" + (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function setCases(platform) {
  const bg = document.getElementById("case-bg");
  if (!bg) return;
  const cases = platform === "csgoruby"
    ? ["assets/ruby-case1.png","assets/ruby-case2.png","assets/ruby-case3.png","assets/ruby-case4.png"]
    : ["assets/upg-case1.png","assets/upg-case2.png","assets/upg-case3.png","assets/upg-case4.png"];
  bg.innerHTML = cases.map((src) => `<img src="${src}" alt="" />`).join("");
}

function renderPodium(players, prizes, formatter) {
  const el = document.getElementById("podium");
  if (!players || players.length === 0) {
    el.innerHTML = "<p style='text-align:center;color:var(--muted);padding:2rem'>No data yet</p>";
    return;
  }
  const top3 = players.slice(0, 3);
  const ordered = [top3[1], top3[0], top3[2]].filter(Boolean);
  const places = [2, 1, 3];
  el.innerHTML = ordered.map((p, i) => {
    const place = places[i];
    const prize = prizes[place - 1] || 0;
    const name = p.user?.username || "—";
    const wager = formatter(p.wager || 0);
    return `
      <div class="podium-card place-${place}">
        <div class="place-badge">#${place}</div>
        <div class="podium-user">${name}</div>
        <div class="podium-wager">${wager}</div>
        <div class="podium-prize">${formatter(prize * 100)}</div>
      </div>`;
  }).join("");
}

function renderTable(players, prizes, formatter) {
  const tbody = document.getElementById("lb-table");
  const rest = players.slice(3, 10);
  if (rest.length === 0) {
    tbody.innerHTML = "<tr><td colspan='4' style='text-align:center;padding:1.5rem;color:var(--muted)'>No additional players</td></tr>";
    return;
  }
  tbody.innerHTML = rest.map((p, i) => {
    const place = i + 4;
    const prize = prizes[place - 1] || 0;
    const name = p.user?.username || "—";
    const wager = formatter(p.wager || 0);
    return `
      <tr>
        <td>#${place}</td>
        <td>${name}</td>
        <td>${wager}</td>
        <td class="prize-cell">${formatter(prize * 100)}</td>
      </tr>`;
  }).join("");
}

function startCountdown(iso) {
  currentEndsAt = iso;
  function tick() {
    if (!currentEndsAt) return;
    const end = new Date(currentEndsAt).getTime();
    const diff = Math.max(0, end - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    document.getElementById("cd-days").textContent = String(d).padStart(2, "0");
    document.getElementById("cd-hours").textContent = String(h).padStart(2, "0");
    document.getElementById("cd-mins").textContent = String(m).padStart(2, "0");
    document.getElementById("cd-secs").textContent = String(s).padStart(2, "0");
  }
  tick();
  if (!window._cdInterval) window._cdInterval = setInterval(tick, 1000);
}

async function loadPlatform(platform) {
  currentPlatform = platform;
  const isRuby = platform === "csgoruby";
  document.body.classList.remove("theme-ruby", "theme-upgrader");
  document.body.classList.add(isRuby ? "theme-ruby" : "theme-upgrader");

  document.getElementById("lb-title").textContent = isRuby ? "CSGORUBY WAGER RACE" : "UPGRADER WAGER RACE";
  document.getElementById("lb-subtitle").innerHTML = `WAGER ON <span>${isRuby ? "CSGORUBY" : "UPGRADER"}</span> TO CLIMB THE LEADERBOARD`;
  document.getElementById("pool-amount").textContent = isRuby ? "600 C" : "$750";

  const joinBtn = document.getElementById("join-btn");
  if (joinBtn) {
    joinBtn.href = isRuby ? "https://csgoruby.com/ref/VORTEX" : "https://upgrader.com/r/VORTEX";
    joinBtn.textContent = isRuby ? "JOIN CSGORUBY WITH CODE VORTEX" : "JOIN UPGRADER WITH CODE VORTEX";
  }

  try {
    const res = await fetch(isRuby ? "/api/csgoruby" : "/api/upgrader");
    const data = await res.json();
    const players = data.players || [];
    const prizes = isRuby ? PRIZES_RUBY : PRIZES_UPG;
    const formatter = isRuby ? formatCoins : formatUSD;
    renderPodium(players, prizes, formatter);
    renderTable(players, prizes, formatter);
    if (data.endsAt) startCountdown(data.endsAt);
  } catch (e) {
    console.error(e);
  }
}

document.querySelectorAll(".plat-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".plat-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadPlatform(btn.dataset.tab);
  });
});

function copyCode() {
  navigator.clipboard.writeText("VORTEX");
  alert("Code VORTEX copied!");
}

async function loadSettings() {
  try {
    const res = await fetch("/api/settings");
    const s = await res.json();
    const nav = document.getElementById("nav-socials");
    const footer = document.getElementById("footer-socials");
    let html = "";
    if (s.discord) html += `<a href="${s.discord}" class="btn btn-discord" target="_blank">DISCORD</a>`;
    if (s.twitter) html += `<a href="${s.twitter}" class="btn btn-outline" target="_blank">X</a>`;
    nav.innerHTML = html;
    footer.innerHTML = html;
  } catch (e) {}
}

loadPlatform("csgoruby");
loadSettings();
setInterval(() => loadPlatform(currentPlatform), 60000);
