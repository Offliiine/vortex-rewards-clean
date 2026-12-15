const PRIZES_RUBY = [175, 125, 100, 75, 50, 30, 20, 10, 10, 5];
const PRIZES_UPG = [250, 175, 125, 75, 50, 30, 15, 10, 10, 10];

function formatCoins(cents) {
  return (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " C";
}
function formatUSD(cents) {
  return "$" + (cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function renderPodium(containerId, players, prizes, formatter) {
  const el = document.getElementById(containerId);
  if (!players || players.length === 0) {
    el.innerHTML = "<p style='text-align:center;color:var(--text-muted);padding:2rem'>No data yet</p>";
    return;
  }
  const top3 = players.slice(0, 3);
  // Order: 2nd, 1st, 3rd for visual podium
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

function renderTable(tbodyId, players, prizes, formatter) {
  const tbody = document.getElementById(tbodyId);
  // Start from rank 4
  const rest = players.slice(3, 10);
  if (rest.length === 0) {
    tbody.innerHTML = "<tr><td colspan='4' style='text-align:center;padding:1.5rem;color:var(--text-muted)'>No additional players</td></tr>";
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

async function loadRuby() {
  try {
    const res = await fetch("/api/csgoruby");
    const data = await res.json();
    const players = data.players || [];
    renderPodium("podium-ruby", players, PRIZES_RUBY, formatCoins);
    renderTable("table-ruby", players, PRIZES_RUBY, formatCoins);
    if (data.endsAt) startCountdown(data.endsAt, "ruby");
  } catch (e) {
    console.error(e);
  }
}

async function loadUpgrader() {
  try {
    const res = await fetch("/api/upgrader");
    const data = await res.json();
    const players = data.players || [];
    renderPodium("podium-upgrader", players, PRIZES_UPG, formatUSD);
    renderTable("table-upgrader", players, PRIZES_UPG, formatUSD);
    if (data.endsAt) startCountdown(data.endsAt, "upg");
  } catch (e) {
    console.error(e);
  }
}

function startCountdown(iso, prefix) {
  const end = new Date(iso).getTime();
  function tick() {
    const now = Date.now();
    const diff = Math.max(0, end - now);
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    document.getElementById(`${prefix}-days`).textContent = String(d).padStart(2, "0");
    document.getElementById(`${prefix}-hours`).textContent = String(h).padStart(2, "0");
    document.getElementById(`${prefix}-mins`).textContent = String(m).padStart(2, "0");
    document.getElementById(`${prefix}-secs`).textContent = String(s).padStart(2, "0");
  }
  tick();
  setInterval(tick, 1000);
}

function copyCode() {
  navigator.clipboard.writeText("VORTEX");
  alert("Code VORTEX copied!");
}

// Case backgrounds
function setCases(platform) {
  const bg = document.getElementById("case-bg");
  if (!bg) return;
  const cases = platform === "csgoruby"
    ? ["assets/ruby-case1.png","assets/ruby-case2.png","assets/ruby-case3.png","assets/ruby-case4.png"]
    : ["assets/upg-case1.png","assets/upg-case2.png","assets/upg-case3.png","assets/upg-case4.png"];
  bg.innerHTML = cases.map((src) => `<img src="${src}" alt="" />`).join("");
}

// Tabs + theme switching
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".board").forEach((b) => b.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById("board-" + tab.dataset.tab).classList.add("active");

    document.body.classList.remove("theme-ruby", "theme-upgrader");
    if (tab.dataset.tab === "csgoruby") document.body.classList.add("theme-ruby");
    if (tab.dataset.tab === "upgrader") document.body.classList.add("theme-upgrader");
    setCases(tab.dataset.tab);
  });
});

// Initial cases
setCases("csgoruby");
document.body.classList.add("theme-ruby");

// Load settings (links, socials, theme)
async function loadSettings() {
  try {
    const res = await fetch("/api/settings");
    const s = await res.json();
    if (s.rubyPlayLink) document.getElementById("ruby-play").href = s.rubyPlayLink;
    if (s.upgPlayLink) document.getElementById("upg-play").href = s.upgPlayLink;
    // Socials
    const nav = document.getElementById("nav-socials");
    const footer = document.getElementById("footer-socials");
    let html = "";
    if (s.discord) html += `<a href="${s.discord}" class="btn btn-discord" target="_blank">Discord</a>`;
    if (s.twitter) html += `<a href="${s.twitter}" class="btn btn-outline btn-sm" target="_blank">X</a>`;
    if (s.instagram) html += `<a href="${s.instagram}" class="btn btn-outline btn-sm" target="_blank">IG</a>`;
    if (s.youtube) html += `<a href="${s.youtube}" class="btn btn-outline btn-sm" target="_blank">YT</a>`;
    nav.innerHTML = html;
    footer.innerHTML = html;
  } catch (e) {}
}

loadRuby();
loadUpgrader();
loadSettings();
setInterval(loadRuby, 60000);
setInterval(loadUpgrader, 60000);
