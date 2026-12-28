const SITES = {
  upgrader: {
    id: "upgrader",
    name: "Upgrader",
    title: "Upgrader wager race",
    logo: "assets/upgrader-logo.svg",
    endpoint: "/api/upgrader",
    join: "https://upgrader.com/r/VORTEX",
    joinLabel: "Join Upgrader",
    unit: "usd",
    note: "New Upgrader accounts can claim 3 free cases with code VORTEX.",
    perks: ["$750 bi-weekly leaderboard", "3 free cases with code VORTEX", "Standings refresh automatically"],
  },
  csgoruby: {
    id: "csgoruby",
    name: "CSGORuby",
    title: "CSGORuby wager race",
    logo: "assets/csgoruby-logo.png?v=2",
    endpoint: "/api/csgoruby",
    join: "https://csgoruby.com/ref/VORTEX",
    joinLabel: "Join CSGORuby",
    unit: "coins",
    note: "CSGORuby prizes are paid in coins.",
    perks: ["400 C leaderboard", "Play cases, battles, and upgrader", "Use code VORTEX on signup"],
  },
  packy: {
    id: "packy",
    name: "Packy.gg",
    title: "Packy.gg wager race",
    logo: "assets/packy-logo.svg",
    endpoint: "/api/packy",
    join: "https://packy.gg/r/vortex",
    joinLabel: "Join Packy.gg",
    unit: "usd",
    note: "Packy VIPs receive 0.5% rakeback and up to 10% lossback.",
    perks: ["$500 leaderboard", "0.5% rakeback for Packy VIPs", "Up to 10% lossback for Packy VIPs"],
  },
};

const ORDER = ["upgrader", "csgoruby", "packy"];
const boards = {};
let currentSite = "upgrader";
let countdownTimer = null;
let refreshTimer = null;
let heroAnimated = false;
let lastSecond = null;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatMoney(cents, unit) {
  const amount = (Number(cents) || 0) / 100;
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return unit === "coins" ? `${formatted} C` : `$${formatted}`;
}

function formatPool(cents, unit) {
  const amount = (Number(cents) || 0) / 100;
  if (unit === "coins") {
    return `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} C`;
  }
  return `$${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function prizeFor(prizes, rank) {
  const row = (prizes || []).find((p) => Number(p.place) === rank);
  return row ? Number(row.amount) || 0 : 0;
}

function parseEnd(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function remainingParts(iso) {
  const end = parseEnd(iso);
  if (!end) return null;
  const diff = Math.max(0, end.getTime() - Date.now());
  return {
    d: Math.floor(diff / 86400000),
    h: Math.floor((diff % 86400000) / 3600000),
    m: Math.floor((diff % 3600000) / 60000),
    s: Math.floor((diff % 60000) / 1000),
    compact: `${Math.floor(diff / 86400000)}d ${Math.floor((diff % 86400000) / 3600000)}h`,
  };
}

function initials(name) {
  return escapeHtml(String(name || "?").charAt(0).toUpperCase());
}

function avatarHtml(player) {
  const name = player?.user?.username || "?";
  const src = player?.user?.avatar;
  if (src) {
    return `<span class="avatar" data-initial="${initials(name)}"><img src="${escapeHtml(src)}" alt="" crossorigin="anonymous" referrerpolicy="no-referrer" /></span>`;
  }
  return `<span class="avatar">${initials(name)}</span>`;
}

function bindAvatars(root = document) {
  root.querySelectorAll(".avatar img").forEach((img) => {
    const fallback = () => {
      const wrap = img.parentElement;
      if (wrap) wrap.textContent = wrap.dataset.initial || "?";
    };
    img.addEventListener("error", fallback, { once: true });
    img.addEventListener("load", () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let total = 0;
        for (let i = 0; i < data.length; i += 4) total += data[i] + data[i + 1] + data[i + 2];
        if (total / (data.length / 4) < 12) fallback();
      } catch {
        // Cross-origin avatars that cannot be sampled stay as loaded images.
      }
    }, { once: true });
  });
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove("show"), 1800);
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText("VORTEX");
    document.querySelectorAll(".copy-state").forEach((el) => {
      el.textContent = "Copied";
    });
    showToast("Code VORTEX copied");
    setTimeout(() => {
      document.querySelectorAll(".copy-state").forEach((el) => {
        el.textContent = "Copy";
      });
    }, 1600);
  } catch {
    showToast("Code: VORTEX");
  }
}

function animateNumber(el, to, formatter) {
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || heroAnimated) {
    el.textContent = formatter(to);
    return;
  }
  const start = performance.now();
  const duration = 1100;
  function frame(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatter(to * eased);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderHero() {
  const cash = (boards.upgrader?.pool || 75000) + (boards.packy?.pool || 50000);
  const coins = boards.csgoruby?.pool || 40000;
  animateNumber(document.getElementById("hero-cash"), cash / 100, (n) =>
    `$${Math.round(n).toLocaleString("en-US")}`
  );
  animateNumber(document.getElementById("hero-coins"), coins / 100, (n) =>
    `${Math.round(n).toLocaleString("en-US")} C`
  );
  heroAnimated = true;

  document.getElementById("hero-sites").innerHTML = ORDER.map((id) => {
    const site = SITES[id];
    const board = boards[id] || {};
    return `
      <button class="site-pill ${id === currentSite ? "active" : ""}" data-site="${id}" type="button">
        <img src="${site.logo}" alt="${site.name}" />
        <strong>${formatPool(board.pool || 0, site.unit)}</strong>
      </button>`;
  }).join("");
}

function renderSwitch() {
  document.getElementById("site-switch").innerHTML = ORDER.map((id) => {
    const site = SITES[id];
    return `
      <button class="switch-btn ${id === currentSite ? "active" : ""}" data-site="${id}" type="button" role="tab" aria-selected="${id === currentSite}">
        <img src="${site.logo}" alt="${site.name}" />
      </button>`;
  }).join("");
}

function tickerItem(id) {
  const site = SITES[id];
  const board = boards[id] || {};
  const leader = board.players?.[0];
  const left = remainingParts(board.endsAt);
  const name = leader?.user?.username || "Waiting";
  return `
    <div class="ticker-item">
      <img src="${site.logo}" alt="" />
      <b>${escapeHtml(name)}</b>
      leads with ${leader ? formatMoney(leader.wager, site.unit) : "—"}
      <em>${formatPool(board.pool || 0, site.unit)}</em>
      <span>${left ? `${left.compact} left` : "Live"}</span>
      <i class="ticker-sep" aria-hidden="true"></i>
    </div>`;
}

function renderTicker() {
  const sequence = ORDER.map(tickerItem).join("");
  let block = sequence;
  const track = document.getElementById("ticker-track");
  track.innerHTML = block;
  while (track.scrollWidth < window.innerWidth * 1.4 && block.length < sequence.length * 6) {
    block += sequence;
    track.innerHTML = block;
  }
  track.innerHTML = block + block;
}

function joinSiteMarkup(siteId) {
  if (siteId === "upgrader") {
    return `<span class="join-site"><span class="brand-a">up</span><span class="brand-b">grader</span></span>`;
  }
  if (siteId === "csgoruby") {
    return `<span class="join-site"><span class="brand-b">CSGO</span> <span class="brand-a">RUBY</span></span>`;
  }
  return `<span class="join-site"><span class="brand-b">PACKY.</span><span class="brand-a">GG</span></span>`;
}

function joinButtonMarkup(site) {
  return `<span class="join-kicker">Join</span>${joinSiteMarkup(site.id)}`;
}

function renderBonuses() {
  document.getElementById("bonus-grid").innerHTML = ORDER.map((id) => {
    const site = SITES[id];
    const board = boards[id] || {};
    return `
      <article class="bonus-card">
        <img src="${site.logo}" alt="${site.name}" />
        <h3>${site.name}</h3>
        <p>${formatPool(board.pool || 0, site.unit)} prize pool under code VORTEX.</p>
        <ul>${site.perks.map((perk) => `<li>${perk}</li>`).join("")}</ul>
        <div class="bonus-actions">
          <a class="btn join-btn join-btn-${site.id}" href="${site.join}" target="_blank" rel="noopener">${joinButtonMarkup(site)}</a>
          <button class="btn btn-ghost copy-code" type="button">Copy VORTEX</button>
        </div>
      </article>`;
  }).join("");
}

function renderBoard() {
  const site = SITES[currentSite];
  const board = boards[currentSite] || { players: [], prizes: [], pool: 0 };
  const players = board.players || [];
  const prizes = board.prizes || [];

  document.body.classList.remove("theme-upgrader", "theme-csgoruby", "theme-packy");
  document.body.classList.add(`theme-${currentSite}`);
  document.getElementById("board-title").textContent = site.title;
  document.getElementById("board-sub").innerHTML = `Play on ${site.name} with code <strong>VORTEX</strong> to climb this board.`;
  document.getElementById("board-pool").textContent = formatPool(board.pool || 0, site.unit);
  document.getElementById("site-note").textContent = site.note;
  const join = document.getElementById("join-btn");
  join.href = site.join;
  join.className = `btn join-btn join-btn-${site.id}`;
  join.innerHTML = joinButtonMarkup(site);
  join.setAttribute("aria-label", site.joinLabel);

  const podium = document.getElementById("podium");
  const tbody = document.getElementById("lb-table");
  if (!players.length) {
    podium.innerHTML = `<p class="empty">Standings will appear here as soon as the race has players.</p>`;
    tbody.innerHTML = `<tr><td class="empty" colspan="4">No ranked players yet.</td></tr>`;
  } else {
    const top = [players[0], players[1], players[2]];
    podium.innerHTML = top
      .map((player, i) => {
        if (!player) return `<div class="podium-card empty">Open seat</div>`;
        const place = i + 1;
        return `
          <article class="podium-card place-${place}">
            <div class="place-badge">#${place}</div>
            ${avatarHtml(player)}
            <div class="podium-user">${escapeHtml(player.user?.username || "Hidden User")}</div>
            <div class="podium-wager">${formatMoney(player.wager, site.unit)} wagered</div>
            <div class="podium-prize">${formatMoney(prizeFor(prizes, place), site.unit)}</div>
          </article>`;
      })
      .join("");

    const rest = players.slice(3, 10);
    tbody.innerHTML = rest.length
      ? rest
          .map((player) => `
            <tr>
              <td><span class="rank-chip">#${player.rank}</span></td>
              <td><div class="player-cell">${avatarHtml(player)}${escapeHtml(player.user?.username || "Hidden User")}</div></td>
              <td>${formatMoney(player.wager, site.unit)}</td>
              <td class="prize-cell">${formatMoney(prizeFor(prizes, player.rank), site.unit)}</td>
            </tr>`)
          .join("")
      : `<tr><td class="empty" colspan="4">No additional paid places filled yet.</td></tr>`;
  }

  bindAvatars(document.getElementById("board-stage"));
  startCountdown(board.endsAt);
  renderHero();
  renderSwitch();
  renderTicker();
  renderBonuses();
}

function startCountdown(iso) {
  if (countdownTimer) clearInterval(countdownTimer);
  lastSecond = null;
  const tick = () => {
    const parts = remainingParts(iso);
    const secs = document.getElementById("cd-secs");
    document.getElementById("cd-days").textContent = parts ? String(parts.d).padStart(2, "0") : "--";
    document.getElementById("cd-hours").textContent = parts ? String(parts.h).padStart(2, "0") : "--";
    document.getElementById("cd-mins").textContent = parts ? String(parts.m).padStart(2, "0") : "--";
    secs.textContent = parts ? String(parts.s).padStart(2, "0") : "--";
    if (parts && lastSecond !== null && lastSecond !== parts.s) {
      secs.parentElement.classList.remove("tick");
      void secs.parentElement.offsetWidth;
      secs.parentElement.classList.add("tick");
    }
    lastSecond = parts ? parts.s : null;
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

async function fetchBoard(id) {
  const res = await fetch(SITES[id].endpoint);
  if (!res.ok) throw new Error(`${id} ${res.status}`);
  const data = await res.json();
  boards[id] = {
    players: data.players || [],
    prizes: data.prizes || [],
    pool: data.pool || 0,
    endsAt: data.endsAt || null,
  };
}

async function loadAll() {
  await Promise.all(
    ORDER.map(async (id) => {
      try {
        await fetchBoard(id);
      } catch (err) {
        console.error(err);
        boards[id] = boards[id] || { players: [], prizes: [], pool: 0, endsAt: null };
      }
    })
  );
  renderBoard();
}

async function selectSite(id) {
  if (!SITES[id] || id === currentSite) {
    document.getElementById("leaderboard").scrollIntoView({ behavior: "smooth" });
    return;
  }
  const stage = document.getElementById("board-stage");
  stage.classList.add("is-switching");
  currentSite = id;
  await new Promise((r) => setTimeout(r, 200));
  renderBoard();
  requestAnimationFrame(() => stage.classList.remove("is-switching"));
}

function bindUi() {
  document.body.addEventListener("click", (event) => {
    const copy = event.target.closest(".copy-code");
    if (copy) copyCode();
    const siteBtn = event.target.closest("[data-site]");
    if (siteBtn) selectSite(siteBtn.dataset.site);
  });

  const toggle = document.getElementById("nav-toggle");
  const links = document.getElementById("nav-links");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  links.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => links.classList.remove("open"))
  );

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) entry.target.classList.add("in");
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  setTimeout(() => {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in"));
  }, 1600);
}

function startAmbient() {
  const canvas = document.getElementById("ambient");
  const ctx = canvas.getContext("2d");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let particles = [];
  let raf = 0;
  let pointer = { x: 0.5, y: 0.2 };

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const count = Math.min(64, Math.floor((canvas.width * canvas.height) / 30000));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.35,
      v: Math.random() * 0.22 + 0.04,
      a: Math.random() * 0.4 + 0.08,
      drift: Math.random() * 0.3 - 0.15,
    }));
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const glow = ctx.createRadialGradient(
      pointer.x * canvas.width,
      pointer.y * canvas.height,
      0,
      pointer.x * canvas.width,
      pointer.y * canvas.height,
      280
    );
    glow.addColorStop(0, "rgba(83, 252, 24, 0.07)");
    glow.addColorStop(1, "rgba(83, 252, 24, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const p of particles) {
      p.y -= p.v;
      p.x += p.drift;
      if (p.y < -4) p.y = canvas.height + 4;
      if (p.x < -4) p.x = canvas.width + 4;
      if (p.x > canvas.width + 4) p.x = -4;
      ctx.beginPath();
      ctx.fillStyle = `rgba(83, 252, 24, ${p.a})`;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!reduce) raf = requestAnimationFrame(draw);
  }

  resize();
  draw();
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", (event) => {
    pointer = { x: event.clientX / window.innerWidth, y: event.clientY / window.innerHeight };
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else if (!reduce) draw();
  });
}

bindUi();
startAmbient();
loadAll();
refreshTimer = setInterval(loadAll, 60000);
window.addEventListener("resize", () => {
  if (Object.keys(boards).length) renderTicker();
});
