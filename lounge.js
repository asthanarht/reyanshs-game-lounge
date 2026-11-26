/**
 * Reyansh's Game Lounge — Interactive 3D Portal & Live Arcade Controller
 */

(function () {
  "use strict";

  const STORAGE_KEYS = {
    FAVS: "reyansh_lounge_favs_v1",
    PLAYS: "reyansh_lounge_plays_v1",
    CUSTOM_GAMES: "reyansh_lounge_custom_games_v1"
  };

  let favorites = loadJSON(STORAGE_KEYS.FAVS, ["bunny-star-hop-3d", "helios-fall-3d"]);
  let playCounts = loadJSON(STORAGE_KEYS.PLAYS, {
    "bunny-star-hop-3d": 12,
    "helios-fall-3d": 8
  });
  let customGames = loadJSON(STORAGE_KEYS.CUSTOM_GAMES, []);

  let activeFilter = "all";
  let searchQuery = "";
  let activeTheaterGameId = null;

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function getAllGames() {
    const base = Array.isArray(window.REYANSH_GAMES) ? window.REYANSH_GAMES : [];
    return [...base, ...customGames];
  }

  // =========================================================================
  // RENDER GAME CARDS & STATS
  // =========================================================================
  function updateHeaderStats() {
    const all = getAllGames();
    const totalPlays = Object.values(playCounts).reduce((acc, n) => acc + (Number(n) || 0), 0);
    const elGames = document.getElementById("stat-total-games");
    const elPlays = document.getElementById("stat-total-plays");
    if (elGames) elGames.textContent = String(all.length);
    if (elPlays) elPlays.textContent = String(totalPlays);
  }

  function renderGamesGrid() {
    const grid = document.getElementById("games-grid");
    if (!grid) return;

    const all = getAllGames();
    const q = searchQuery.trim().toLowerCase();

    const filtered = all.filter((g) => {
      if (activeFilter === "favorites" && !favorites.includes(g.id)) return false;
      if (activeFilter !== "all" && activeFilter !== "favorites" && g.category !== activeFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${g.title} ${g.subtitle} ${g.category} ${g.description} ${(g.tags || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });

    grid.innerHTML = "";

    filtered.forEach((game) => {
      const isFav = favorites.includes(game.id);
      const plays = playCounts[game.id] || 0;

      const card = document.createElement("article");
      card.className = "game-card";
      card.innerHTML = `
        <div class="card-preview">
          <canvas class="card-art-canvas" data-art="${escapeAttr(game.artStyle || "custom")}" width="560" height="240"></canvas>
          <div class="card-top-badges">
            <span class="card-badge">${escapeHTML(game.badge || "3D Game")}</span>
            <button type="button" class="fav-btn ${isFav ? "is-fav" : ""}" data-fav-id="${escapeAttr(game.id)}" aria-label="Favorite ${escapeAttr(game.title)}">
              ${isFav ? "★ Favorited" : "☆ Favorite"}
            </button>
          </div>
        </div>
        <div class="card-body">
          <div class="card-meta-row">
            <span class="card-category">${escapeHTML(game.category || "3D Arcade")}</span>
            <span>${escapeHTML(game.engine || "WebGL 3D")} · <strong data-play-count="${escapeAttr(game.id)}">${plays}</strong> launches</span>
          </div>
          <h3 class="card-title">${escapeHTML(game.title)}</h3>
          <p class="card-subtitle">${escapeHTML(game.subtitle || "")}</p>
          <p class="card-desc">${escapeHTML(game.description || "")}</p>
          ${
            Array.isArray(game.highlights) && game.highlights.length
              ? `<ul class="card-highlights">${game.highlights
                  .map((h) => `<li>${escapeHTML(h)}</li>`)
                  .join("")}</ul>`
              : ""
          }
          <div class="card-tags">
            ${(game.tags || []).map((t) => `<span class="tag-chip">${escapeHTML(t)}</span>`).join("")}
          </div>
          <div class="card-controls-box">
            <strong>Controls:</strong> ${escapeHTML(game.controls || "WASD / Arrows & Mouse")}
          </div>
          <div class="card-actions">
            <button type="button" class="btn-play-inline" data-play-inline="${escapeAttr(game.id)}">
              ▶ Play Now in Lounge
            </button>
            <a href="${escapeAttr(game.playUrl)}" target="_blank" rel="noopener noreferrer" class="btn-launch-tab" data-launch-tab="${escapeAttr(game.id)}">
              Fullscreen Tab ↗
            </a>
            <button type="button" class="btn-repo-link" data-share-game="${escapeAttr(game.id)}" title="Copy direct link to play this game inside Reyansh's Game Lounge">
              🔗 Share
            </button>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });

    initCardCanvases();
    updateHeaderStats();
  }

  // =========================================================================
  // ANIMATED 2D/3D CARD ART PREVIEWS
  // =========================================================================
  let cardCanvases = [];

  function initCardCanvases() {
    cardCanvases = Array.from(document.querySelectorAll(".card-art-canvas")).map((canvas) => ({
      canvas,
      ctx: canvas.getContext("2d"),
      style: canvas.getAttribute("data-art") || "custom"
    }));
  }

  function renderCardArt(timeMs) {
    const t = timeMs * 0.001;
    cardCanvases.forEach(({ canvas, ctx, style }) => {
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (style === "bunny-island") {
        // Sunny sky & sparkling ocean preview for Bunny Star Hop 3D
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#0c4a6e");
        sky.addColorStop(0.65, "#0284c7");
        sky.addColorStop(1, "#0369a1");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Floating clouds
        ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 150 + t * 22) % (w + 120)) - 60;
          const cy = 38 + (i % 2) * 24;
          ctx.beginPath();
          ctx.arc(cx, cy, 22, 0, Math.PI * 2);
          ctx.arc(cx + 18, cy - 5, 18, 0, Math.PI * 2);
          ctx.arc(cx - 18, cy + 2, 16, 0, Math.PI * 2);
          ctx.fill();
        }

        // Sunny 3D island mound
        ctx.fillStyle = "#fde68a";
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.88, 210, 44, 0, 0, Math.PI * 2);
        ctx.fill();

        const meadow = ctx.createLinearGradient(0, h * 0.55, 0, h);
        meadow.addColorStop(0, "#34d399");
        meadow.addColorStop(1, "#059669");
        ctx.fillStyle = meadow;
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.84, 185, 38, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bouncy spotted mushroom on left
        const mx = w * 0.27;
        const my = h * 0.72;
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(mx - 6, my, 12, 18);
        ctx.fillStyle = "#fb7185";
        ctx.beginPath();
        ctx.arc(mx, my, 22, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(mx - 8, my - 8, 4, 0, Math.PI * 2);
        ctx.arc(mx + 7, my - 10, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Hopping 3D Bunny silhouette in center
        const hopY = Math.abs(Math.sin(t * 3.2)) * 34;
        const bx = w * 0.5;
        const by = h * 0.72 - hopY;

        // Shadow
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath();
        ctx.ellipse(bx, h * 0.76, Math.max(8, 20 - hopY * 0.25), 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bunny body & head
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(bx, by, 18, 15, 0, 0, Math.PI * 2);
        ctx.arc(bx + 4, by - 16, 13, 0, Math.PI * 2);
        ctx.fill();

        // Ears
        ctx.beginPath();
        ctx.ellipse(bx, by - 34, 4.5, 12, -0.15, 0, Math.PI * 2);
        ctx.ellipse(bx + 9, by - 34, 4.5, 12, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f472b6";
        ctx.beginPath();
        ctx.ellipse(bx, by - 34, 2.2, 8, -0.15, 0, Math.PI * 2);
        ctx.ellipse(bx + 9, by - 34, 2.2, 8, 0.15, 0, Math.PI * 2);
        ctx.fill();

        // Spinning golden stars
        for (let s = 0; s < 5; s++) {
          const sx = w * 0.18 + s * 88;
          const sy = 68 + Math.sin(t * 2.5 + s) * 14;
          drawStar(ctx, sx, sy, 5, 12, 5.5, t * 1.8 + s, s === 2 ? "#38bdf8" : "#fbbf24");
        }
      } else if (style === "helios-dyson") {
        // Deep space Dyson Ring & collapsing white dwarf for Helios Fall 3D
        const space = ctx.createRadialGradient(w * 0.72, h * 0.44, 8, w * 0.72, h * 0.44, 260);
        space.addColorStop(0, "#e0f2fe");
        space.addColorStop(0.18, "#38bdf8");
        space.addColorStop(0.45, "#1e1b4b");
        space.addColorStop(1, "#050812");
        ctx.fillStyle = space;
        ctx.fillRect(0, 0, w, h);

        // Rotating Dyson Ring ellipses
        ctx.save();
        ctx.translate(w * 0.72, h * 0.44);
        ctx.rotate(t * 0.35);
        ctx.strokeStyle = "rgba(251, 191, 36, 0.75)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 92, 34, 0.35, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 74, 26, -0.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Star-Skiff firing plasma toward Dyson ring
        const sx = w * 0.26 + Math.sin(t * 2.1) * 18;
        const sy = h * 0.56 + Math.cos(t * 1.7) * 12;

        // Plasma bolts
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 3;
        const boltOffset = (t * 260) % 180;
        ctx.beginPath();
        ctx.moveTo(sx + 24 + boltOffset, sy - boltOffset * 0.12);
        ctx.lineTo(sx + 44 + boltOffset, sy - (boltOffset + 20) * 0.12);
        ctx.stroke();

        // Ship hull
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-0.12);
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.lineTo(-16, -13);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-16, 13);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      } else {
        // Custom game dynamic arcade grid
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, "#0f172a");
        bg.addColorStop(1, "#1e1b4b");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        drawStar(ctx, w * 0.5, h * 0.5, 5, 36, 16, t, "#fbbf24");
      }
    });
  }

  function drawStar(ctx, cx, cy, spikes, outerR, innerR, rotation, color) {
    let rot = (Math.PI / 2) * 3 + rotation;
    const step = Math.PI / spikes;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // EMBEDDED ARCADE THEATER PLAYER
  // =========================================================================
  function launchInLounge(gameId) {
    const game = getAllGames().find((g) => g.id === gameId);
    if (!game) return;

    activeTheaterGameId = game.id;
    playCounts[game.id] = (playCounts[game.id] || 0) + 1;
    saveJSON(STORAGE_KEYS.PLAYS, playCounts);
    renderGamesGrid();

    const theater = document.getElementById("arcade-theater");
    const iframe = document.getElementById("theater-iframe");
    const titleEl = document.getElementById("theater-game-title");
    const engineEl = document.getElementById("theater-engine-tag");
    const controlsEl = document.getElementById("theater-controls-hint");
    const newTabEl = document.getElementById("btn-theater-newtab");
    const switchWrap = document.getElementById("theater-quick-switch");

    if (titleEl) titleEl.textContent = game.title;
    if (engineEl) engineEl.textContent = game.engine || "3D WebGL";
    if (controlsEl) controlsEl.textContent = `Controls: ${game.controls || "WASD / Arrows"}`;
    if (newTabEl) newTabEl.href = game.playUrl;
    if (iframe) {
      iframe.onload = () => {
        try {
          iframe.focus();
          if (iframe.contentWindow) iframe.contentWindow.focus();
        } catch (_) {}
      };
      iframe.src = game.playUrl;
    }

    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("play", game.id);
      window.history.replaceState({}, "", nextUrl.toString());
    } catch (_) {}

    if (switchWrap) {
      switchWrap.innerHTML = getAllGames()
        .map(
          (g) =>
            `<button type="button" class="switch-pill ${
              g.id === game.id ? "active" : ""
            }" data-switch-game="${escapeAttr(g.id)}">${escapeHTML(g.title)}</button>`
        )
        .join("");
    }

    if (theater) {
      theater.hidden = false;
      theater.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function closeTheater() {
    const theater = document.getElementById("arcade-theater");
    const iframe = document.getElementById("theater-iframe");
    if (iframe) iframe.src = "about:blank";
    if (theater) theater.hidden = true;
    activeTheaterGameId = null;
  }

  // =========================================================================
  // THREE.JS 3D HERO BANNER SCENE
  // =========================================================================
  let heroRenderer = null;
  let heroScene = null;
  let heroCamera = null;
  let bunnyStarGroup = null;
  let heliosRingGroup = null;
  let mouseNormX = 0;
  let mouseNormY = 0;

  function initHero3D() {
    const canvas = document.getElementById("lounge-3d-canvas");
    if (!canvas || typeof THREE === "undefined") return;

    heroRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    heroRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    heroScene = new THREE.Scene();
    heroCamera = new THREE.PerspectiveCamera(42, 2, 0.1, 200);
    heroCamera.position.set(0, 1.5, 16);

    const amb = new THREE.AmbientLight(0xdbeafe, 0.85);
    heroScene.add(amb);

    const keyLight = new THREE.DirectionalLight(0xfef08a, 1.35);
    keyLight.position.set(8, 14, 12);
    heroScene.add(keyLight);

    const cyanLight = new THREE.PointLight(0x38bdf8, 1.8, 30);
    cyanLight.position.set(5, 2, 6);
    heroScene.add(cyanLight);

    // 1. Star Island & Golden Star Trophy (Left-Center)
    bunnyStarGroup = new THREE.Group();
    bunnyStarGroup.position.set(-1.5, -0.4, 0);

    const islandGeo = new THREE.CylinderGeometry(2.1, 1.5, 0.7, 24);
    const islandMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.4,
      metalness: 0.1
    });
    const islandMesh = new THREE.Mesh(islandGeo, islandMat);
    islandMesh.position.y = -1.3;
    bunnyStarGroup.add(islandMesh);

    const starGeo = new THREE.OctahedronGeometry(1.15, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.7
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.position.y = 0.35;
    bunnyStarGroup.add(starMesh);

    const hoopGeo = new THREE.TorusGeometry(1.85, 0.07, 12, 48);
    const hoopMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const hoopMesh = new THREE.Mesh(hoopGeo, hoopMat);
    hoopMesh.rotation.x = Math.PI * 0.38;
    bunnyStarGroup.add(hoopMesh);

    heroScene.add(bunnyStarGroup);

    // 2. Aethelgard Dyson Ring & Collapsing Star (Right)
    heliosRingGroup = new THREE.Group();
    heliosRingGroup.position.set(4.5, 0.3, -1);

    const coreGeo = new THREE.SphereGeometry(0.85, 24, 24);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    heliosRingGroup.add(new THREE.Mesh(coreGeo, coreMat));

    const ring1Geo = new THREE.TorusGeometry(2.1, 0.12, 16, 64);
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.5,
      metalness: 0.8,
      roughness: 0.2
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = 1.1;
    heliosRingGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(2.7, 0.07, 12, 64);
    const ring2Mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.y = 0.8;
    ring2.rotation.x = 0.5;
    heliosRingGroup.add(ring2);

    heroScene.add(heliosRingGroup);

    resizeHero3D();
    window.addEventListener("resize", resizeHero3D);
    window.addEventListener("mousemove", (e) => {
      mouseNormX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseNormY = (e.clientY / window.innerHeight - 0.5) * 2;
    });
  }

  function resizeHero3D() {
    if (!heroRenderer || !heroCamera) return;
    const banner = document.querySelector(".hero-banner");
    if (!banner) return;
    const rect = banner.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(220, Math.floor(rect.height));
    heroRenderer.setSize(w, h, false);
    heroCamera.aspect = w / h;
    heroCamera.updateProjectionMatrix();
  }

  function tickLoop(now) {
    renderCardArt(now);

    if (heroRenderer && heroScene && heroCamera) {
      const t = now * 0.001;
      if (bunnyStarGroup) {
        bunnyStarGroup.rotation.y = t * 0.8 + mouseNormX * 0.35;
        bunnyStarGroup.position.y = -0.35 + Math.sin(t * 2.2) * 0.22;
      }
      if (heliosRingGroup) {
        heliosRingGroup.rotation.y = -t * 0.6 + mouseNormX * 0.4;
        heliosRingGroup.rotation.z = t * 0.35 + mouseNormY * 0.25;
      }
      heroRenderer.render(heroScene, heroCamera);
    }

    requestAnimationFrame(tickLoop);
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  function bindEvents() {
    document.addEventListener("click", (e) => {
      const playInlineBtn = e.target.closest("[data-play-inline]");
      if (playInlineBtn) {
        launchInLounge(playInlineBtn.getAttribute("data-play-inline"));
        return;
      }

      const switchBtn = e.target.closest("[data-switch-game]");
      if (switchBtn) {
        launchInLounge(switchBtn.getAttribute("data-switch-game"));
        return;
      }

      const launchTabLink = e.target.closest("[data-launch-tab]");
      if (launchTabLink) {
        const id = launchTabLink.getAttribute("data-launch-tab");
        playCounts[id] = (playCounts[id] || 0) + 1;
        saveJSON(STORAGE_KEYS.PLAYS, playCounts);
        updateHeaderStats();
        return;
      }

      const favBtn = e.target.closest("[data-fav-id]");
      if (favBtn) {
        const id = favBtn.getAttribute("data-fav-id");
        if (favorites.includes(id)) {
          favorites = favorites.filter((f) => f !== id);
        } else {
          favorites.push(id);
        }
        saveJSON(STORAGE_KEYS.FAVS, favorites);
        renderGamesGrid();
        return;
      }

      const shareGameBtn = e.target.closest("[data-share-game]");
      if (shareGameBtn) {
        const id = shareGameBtn.getAttribute("data-share-game");
        const shareUrl = `https://asthanarht.github.io/reyanshs-game-lounge/?play=${encodeURIComponent(id)}`;
        copyTextWithFeedback(shareGameBtn, shareUrl, "✓ Link Copied!", "🔗 Share");
      }
    });

    const shareLoungeBtn = document.getElementById("btn-share-lounge");
    if (shareLoungeBtn) {
      shareLoungeBtn.addEventListener("click", () => {
        copyTextWithFeedback(
          shareLoungeBtn,
          "https://asthanarht.github.io/reyanshs-game-lounge/",
          "✓ Lounge Link Copied!",
          "🔗 Copy Link for Friends"
        );
      });
    }

    const copyInlineBtn = document.getElementById("btn-copy-inline-url");
    if (copyInlineBtn) {
      copyInlineBtn.addEventListener("click", () => {
        copyTextWithFeedback(
          copyInlineBtn,
          "https://asthanarht.github.io/reyanshs-game-lounge/",
          "✓ Copied!",
          "Copy URL"
        );
      });
    }

    // Filter pills
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        activeFilter = pill.getAttribute("data-filter") || "all";
        renderGamesGrid();
      });
    });

    // Search input
    const searchInput = document.getElementById("game-search");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchQuery = searchInput.value || "";
        renderGamesGrid();
      });
    }

    // Hero buttons
    const btnBunny = document.getElementById("btn-hero-play-bunny");
    if (btnBunny) btnBunny.addEventListener("click", () => launchInLounge("bunny-star-hop-3d"));

    const btnHelios = document.getElementById("btn-hero-play-helios");
    if (btnHelios) btnHelios.addEventListener("click", () => launchInLounge("helios-fall-3d"));

    // Surprise Me button
    const btnSurprise = document.getElementById("btn-surprise-me");
    if (btnSurprise) {
      btnSurprise.addEventListener("click", () => {
        const all = getAllGames();
        if (!all.length) return;
        const pick = all[Math.floor(Math.random() * all.length)];
        launchInLounge(pick.id);
      });
    }

    // Creator Guide scroll
    const btnGuide = document.getElementById("btn-creator-guide");
    if (btnGuide) {
      btnGuide.addEventListener("click", () => {
        const panel = document.getElementById("creator-guide-panel");
        if (panel) panel.scrollIntoView({ behavior: "smooth" });
      });
    }

    // Theater controls
    const btnCloseTheater = document.getElementById("btn-theater-close");
    if (btnCloseTheater) btnCloseTheater.addEventListener("click", closeTheater);

    const btnReloadTheater = document.getElementById("btn-theater-reload");
    if (btnReloadTheater) {
      btnReloadTheater.addEventListener("click", () => {
        if (activeTheaterGameId) launchInLounge(activeTheaterGameId);
      });
    }

    const btnFullscreenTheater = document.getElementById("btn-theater-fullscreen");
    if (btnFullscreenTheater) {
      btnFullscreenTheater.addEventListener("click", () => {
        const wrap = document.getElementById("theater-viewport-wrap");
        if (!wrap) return;
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else if (wrap.requestFullscreen) {
          wrap.requestFullscreen().catch(() => {});
        }
      });
    }

    // Add Game Modal
    const modal = document.getElementById("add-game-modal");
    const openModalBtns = [
      document.getElementById("btn-open-add-modal"),
      document.getElementById("btn-guide-add-game")
    ];
    openModalBtns.forEach((btn) => {
      if (btn) {
        btn.addEventListener("click", () => {
          if (modal) modal.hidden = false;
        });
      }
    });

    const closeModalBtn = document.getElementById("btn-close-modal");
    if (closeModalBtn) {
      closeModalBtn.addEventListener("click", () => {
        if (modal) modal.hidden = true;
      });
    }

    const form = document.getElementById("add-game-form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const title = document.getElementById("input-title").value.trim();
        const subtitle = document.getElementById("input-subtitle").value.trim();
        const playUrl = document.getElementById("input-play-url").value.trim();
        const repoUrl = document.getElementById("input-repo-url").value.trim();
        const category = document.getElementById("input-category").value;
        const tags = document
          .getElementById("input-tags")
          .value.split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const controls = document.getElementById("input-controls").value.trim();
        const description = document.getElementById("input-desc").value.trim();

        const id = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");

        const newGame = {
          id: id || `game-${Date.now()}`,
          title,
          subtitle,
          playUrl,
          repoUrl,
          category,
          tags,
          badge: "Reyansh Studio",
          artStyle: "custom",
          engine: "Browser 3D",
          description,
          controls,
          highlights: []
        };

        customGames.push(newGame);
        saveJSON(STORAGE_KEYS.CUSTOM_GAMES, customGames);
        renderGamesGrid();

        const snippetBox = document.getElementById("snippet-box");
        const snippetOut = document.getElementById("snippet-output");
        if (snippetBox && snippetOut) {
          snippetOut.textContent = JSON.stringify(newGame, null, 2);
          snippetBox.hidden = false;
        }
      });
    }

    const copyBtn = document.getElementById("btn-copy-snippet");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const snippetOut = document.getElementById("snippet-output");
        if (!snippetOut) return;
        navigator.clipboard.writeText(snippetOut.textContent).then(() => {
          copyBtn.textContent = "Copied!";
          setTimeout(() => {
            copyBtn.textContent = "Copy Code";
          }, 1800);
        });
      });
    }
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(str) {
    return escapeHTML(str).replace(/'/g, "&#39;");
  }

  function copyTextWithFeedback(btn, text, copiedLabel, defaultLabel) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (btn) {
      btn.textContent = copiedLabel;
      setTimeout(() => {
        btn.textContent = defaultLabel;
      }, 2000);
    }
  }

  // Boot
  renderGamesGrid();
  bindEvents();
  initHero3D();
  requestAnimationFrame(tickLoop);

  // Auto-open game if ?play=<game-id> is in the shared URL
  try {
    const params = new URLSearchParams(window.location.search);
    const playId = params.get("play");
    if (playId && getAllGames().some((g) => g.id === playId)) {
      setTimeout(() => launchInLounge(playId), 200);
    }
  } catch (_) {}
})();
