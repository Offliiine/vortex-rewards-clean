const PRIZES_RUBY = [175, 125, 100, 75, 50, 30, 20, 10, 10, 5];
const PRIZES_UPG = [250, 175, 125, 75, 50, 30, 15, 10, 10, 10];
const PRIZES_PACKY = [175, 100, 65, 45, 30, 25, 20, 15, 15, 10];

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
  if (window._cdInterval) clearInterval(window._cdInterval);
  currentEndsAt = iso;
  function tick() {
    if (!currentEndsAt) {
      document.getElementById("cd-days").textContent = "--";
      document.getElementById("cd-hours").textContent = "--";
      document.getElementById("cd-mins").textContent = "--";
      document.getElementById("cd-secs").textContent = "--";
      return;
    }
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
  window._cdInterval = setInterval(tick, 1000);
}

async function loadPlatform(platform) {
  currentPlatform = platform;
  const isRuby = platform === "csgoruby";
  const isUpg = platform === "upgrader";
  const isPacky = platform === "packy";

  document.body.classList.remove("theme-ruby", "theme-upgrader", "theme-packy");
  if (isRuby) document.body.classList.add("theme-ruby");
  if (isUpg) document.body.classList.add("theme-upgrader");
  if (isPacky) document.body.classList.add("theme-packy");

  const titles = {
    csgoruby: "CSGORUBY WAGER RACE",
    upgrader: "UPGRADER WAGER RACE",
    packy: "PACKY.GG WAGER RACE",
  };
  const names = { csgoruby: "CSGORUBY", upgrader: "UPGRADER", packy: "PACKY.GG" };
  const pools = { csgoruby: "600 C", upgrader: "$750", packy: "500" };
  const links = {
    csgoruby: "https://csgoruby.com/ref/VORTEX",
    upgrader: "https://upgrader.com/r/VORTEX",
    packy: "https://packy.gg/r/vortex",
  };

  document.getElementById("lb-title").textContent = titles[platform] || "LEADERBOARD";
  document.getElementById("lb-subtitle").innerHTML = `WAGER ON <span>${names[platform] || platform}</span> TO CLIMB THE LEADERBOARD`;
  document.getElementById("pool-amount").textContent = data.pool ? "$" + data.pool : (pools[platform] || "—");

  const packyNote = document.getElementById("packy-note");
  if (packyNote) packyNote.style.display = isPacky ? "block" : "none";

  const joinBtn = document.getElementById("join-btn");
  const joinTexts = {
    csgoruby: "JOIN CSGORUBY WITH CODE VORTEX",
    upgrader: "JOIN UPGRADER WITH CODE VORTEX",
    packy: "JOIN PACKY.GG WITH CODE VORTEX",
  };
  if (joinBtn) {
    joinBtn.href = links[platform];
    joinBtn.textContent = joinTexts[platform];
  }

  try {
    const endpoint = isRuby ? "/api/csgoruby" : isUpg ? "/api/upgrader" : "/api/packy";
    const res = await fetch(endpoint);
    const data = await res.json();
    const players = data.players || [];
    const prizes = isRuby ? PRIZES_RUBY : isUpg ? PRIZES_UPG : PRIZES_PACKY;
    const formatter = isRuby ? formatCoins : formatUSD;
    renderPodium(players, prizes, formatter);
    renderTable(players, prizes, formatter);
    if (data.endsAt) {
      startCountdown(data.endsAt);
    } else if (isPacky) {
      if (window._cdInterval) clearInterval(window._cdInterval);
      currentEndsAt = null;
      document.getElementById("cd-days").textContent = "COMING";
      document.getElementById("cd-hours").textContent = "SOON";
      document.getElementById("cd-mins").textContent = "--";
      document.getElementById("cd-secs").textContent = "--";
    }
  } catch (e) {
    console.error(e);
  }
}

document.querySelectorAll(".plat-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    console.log("Switching to:", tab);
    document.querySelectorAll(".plat-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    loadPlatform(tab);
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
