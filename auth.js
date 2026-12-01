/* =========================================================
   Tela de acesso (e-mail e senha) + cena de plantas animadas
   ---------------------------------------------------------
   Atenção: este login protege o sistema neste navegador,
   mas não substitui um servidor com autenticação de verdade.
   ========================================================= */
(() => {
  const AUTH_KEY = "salao_auth_v1";
  const SESSION_KEY = "salao_session_v1";
  const LOCK_KEY = "salao_lock_v1";
  const REMEMBER_DAYS = 30;
  const MAX_TRIES = 5;
  const LOCK_SECONDS = 30;

  const $ = (s) => document.querySelector(s);
  const store = {
    get(k, area = localStorage) { try { return JSON.parse(area.getItem(k)); } catch (e) { return null; } },
    set(k, v, area = localStorage) { try { area.setItem(k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } },
    del(k, area = localStorage) { try { area.removeItem(k); } catch (e) { /* sem armazenamento */ } },
  };

  // ---------------- Hash de senha ----------------
  async function hashPassword(password, salt) {
    const text = `${salt}:${password}`;
    if (window.crypto?.subtle) {
      let buf = new TextEncoder().encode(text);
      for (let i = 0; i < 1000; i++) buf = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
      return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    // Alternativa simples se o navegador não tiver WebCrypto
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let r = 0; r < 500; r++) for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i) + r;
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    return "f" + (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }
  const newSalt = () => {
    const a = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 256));
    return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  // { users: [{ id, email, name, salt, hash, role, proId }] }
  function db() {
    const d = store.get(AUTH_KEY);
    if (!d) return { users: [] };
    if (!d.users && d.email) { // versão antiga: um único acesso
      const m = { users: [{ id: "u" + Date.now().toString(36), email: d.email, name: d.name, salt: d.salt, hash: d.hash, role: "admin", createdAt: d.createdAt }] };
      store.set(AUTH_KEY, m);
      return m;
    }
    return d;
  }
  const users = () => db().users;
  const account = () => users().length ? users()[0] : null;
  let current = null;
  function sessionUser() {
    const s = store.get(SESSION_KEY, sessionStorage) || store.get(SESSION_KEY);
    if (!s || (s.exp && s.exp < Date.now())) return null;
    return users().find((u) => u.id === s.userId) || null;
  }
  const hasSession = () => !!(current = sessionUser());

  // =========================================================
  // Cena de plantas
  // =========================================================
  const r = (a, b) => a + Math.random() * (b - a);
  const leafD = (l, w) => `M0 0C${w} ${-l * 0.25} ${w * 0.75} ${-l * 0.78} 0 ${-l}C${-w * 0.75} ${-l * 0.78} ${-w} ${-l * 0.25} 0 0Z`;
  let uidN = 0;

  // Ponto e ângulo numa curva quadrática
  function quad(p0, p1, p2, t) {
    const x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
    const y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
    const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    return { x, y, a: (Math.atan2(dy, dx) * 180) / Math.PI + 90 };
  }

  function frond({ len = 370, pairs = 14, bend = 40, maxL = 70, w = 14, spread = 58, fill, rib = "rgba(216,243,220,.35)" }) {
    const p0 = [100, 400], p1 = [100 - bend * 0.6, 400 - len * 0.55], p2 = [100 + bend, 400 - len];
    let out = `<path d="M${p0}Q${p1} ${p2}" stroke="${rib}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    for (let i = 1; i <= pairs; i++) {
      const t = 0.08 + (i / pairs) * 0.9;
      const pt = quad(p0, p1, p2, t);
      const size = maxL * Math.sin(Math.PI * (0.25 + t * 0.75)) * (1 - t * 0.35);
      [-1, 1].forEach((side) => {
        out += `<path d="${leafD(size, w * (size / maxL) + 2)}" fill="${fill}" transform="translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${(pt.a + side * spread * (1 - t * 0.25)).toFixed(1)})"/>`;
      });
    }
    out += `<path d="${leafD(maxL * 0.45, w * 0.6)}" fill="${fill}" transform="translate(${p2}) rotate(${quad(p0, p1, p2, 1).a.toFixed(1)})"/>`;
    return out;
  }

  function monstera(fill, light) {
    const id = `mm${uidN++}`;
    const L = 175, cx = 100, base = 225;
    let slits = "";
    for (let i = 0; i < 5; i++) {
      const y = base - 30 - i * 27;
      [-1, 1].forEach((s) => {
        slits += `<path d="M${cx + s * 14} ${y} Q${cx + s * 60} ${y - 8} ${cx + s * 130} ${y - 30 + i * 4}" stroke="#000" stroke-width="${5 - i * 0.5}" fill="none"/>`;
      });
      if (i > 0 && i < 4) [-1, 1].forEach((s) => { slits += `<ellipse cx="${cx + s * 30}" cy="${y - 13}" rx="6" ry="3.5" fill="#000" transform="rotate(${s * -20} ${cx + s * 30} ${y - 13})"/>`; });
    }
    const leaf = `M${cx} ${base}C${cx + 95} ${base - 5} ${cx + 112} ${base - L * 0.75} ${cx + 8} ${base - L}C${cx} ${base - L + 12} ${cx} ${base - L + 12} ${cx - 8} ${base - L}C${cx - 112} ${base - L * 0.75} ${cx - 95} ${base - 5} ${cx} ${base}Z`;
    return `<defs><mask id="${id}"><rect x="-50" y="-50" width="300" height="500" fill="#fff"/>${slits}</mask></defs>
      <path d="M100 400Q92 320 ${cx} ${base}" stroke="${light}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="${leaf}" fill="${fill}" mask="url(#${id})"/>
      <path d="M${cx} ${base}Q${cx + 4} ${base - L * 0.5} ${cx} ${base - L + 8}" stroke="${light}" stroke-width="2.5" fill="none" opacity=".7"/>`;
  }

  function bigLeaf(fill, light) {
    let veins = "";
    for (let i = 1; i < 9; i++) {
      const y = 400 - i * 38;
      veins += `<path d="M100 ${y}Q${100 - 28} ${y - 18} ${100 - 44 + i * 2} ${y - 40}M100 ${y}Q${100 + 28} ${y - 18} ${100 + 44 - i * 2} ${y - 40}" stroke="${light}" stroke-width="1.4" fill="none" opacity=".55"/>`;
    }
    return `<path d="${leafD(380, 70)}" fill="${fill}" transform="translate(100 400)"/>${veins}
      <path d="M100 400Q104 200 100 22" stroke="${light}" stroke-width="3" fill="none" opacity=".8"/>`;
  }

  function vine(fill, light, flowers) {
    let pts = [], d = "M100 400";
    for (let i = 1; i <= 12; i++) {
      const y = 400 - i * 31, x = 100 + Math.sin(i * 0.9) * 16;
      pts.push([x, y]); d += ` L${x.toFixed(1)} ${y}`;
    }
    let out = `<path d="${d}" stroke="${light}" stroke-width="2.4" fill="none" stroke-linejoin="round"/>`;
    pts.forEach(([x, y], i) => {
      const side = i % 2 ? 1 : -1;
      const s = 24 - i * 0.9;
      out += `<path d="${leafD(s, s * 0.75)}" fill="${fill}" transform="translate(${x.toFixed(1)} ${y}) rotate(${side * r(50, 75)})"/>`;
      if (flowers && i % 4 === 2) out += flowerSVG(x + side * 14, y - 6, 6, "#f6d6d0");
    });
    return out;
  }

  function grass(fill) {
    let out = "";
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 10, h = r(150, 330), b = r(-55, 55);
      out += `<path d="M${x - 4} 400Q${x + b * 0.4} ${400 - h * 0.5} ${x + b} ${400 - h}Q${x + b * 0.4 + 3} ${400 - h * 0.5} ${x + 4} 400Z" fill="${fill}"/>`;
    }
    return out;
  }

  function flowerSVG(x, y, s, color) {
    let p = "";
    for (let i = 0; i < 5; i++) p += `<ellipse cx="0" cy="${-s}" rx="${s * 0.62}" ry="${s}" fill="${color}" transform="rotate(${i * 72})"/>`;
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="bloom" style="animation-delay:${r(0, 3).toFixed(2)}s">${p}<circle r="${s * 0.45}" fill="#f2c14e"/></g></g>`;
  }

  function flowers(fill, light) {
    const colors = ["#f6d6d0", "#fbe7c6", "#ffffff", "#f3b7b0", "#e8d5f2"];
    let out = "";
    for (let i = 0; i < 7; i++) {
      const tx = 100 + r(-60, 60), ty = 400 - r(140, 330), cx = 100 + (tx - 100) * 0.3;
      out += `<path d="M100 400Q${cx} ${(400 + ty) / 2} ${tx.toFixed(1)} ${ty.toFixed(1)}" stroke="${light}" stroke-width="2.5" fill="none"/>`;
      out += `<path d="${leafD(30, 10)}" fill="${fill}" transform="translate(${((100 + tx) / 2).toFixed(1)} ${((400 + ty) / 2 + 30).toFixed(1)}) rotate(${tx > 100 ? 50 : -50})"/>`;
      out += flowerSVG(tx, ty, r(9, 14), colors[i % colors.length]);
    }
    return out;
  }

  const PALETTE = [
    { fill: "url(#pg0)", light: "#2d6a4f" },
    { fill: "url(#pg1)", light: "#95d5b2" },
    { fill: "url(#pg2)", light: "#d8f3dc" },
  ];

  function plantSVG(type, layer) {
    const { fill, light } = PALETTE[layer];
    switch (type) {
      case "fern": return frond({ fill, rib: light, len: 370, pairs: 15, maxL: 64, w: 13, spread: 62, bend: r(20, 60) });
      case "palm": return frond({ fill, rib: light, len: 380, pairs: 11, maxL: 150, w: 10, spread: 42, bend: r(40, 80) });
      case "monstera": return monstera(fill, light);
      case "leaf": return bigLeaf(fill, light);
      case "vine": return vine(fill, light, layer > 0);
      case "grass": return grass(fill);
      case "flowers": return flowers(fill, light);
    }
    return "";
  }

  // x, y em % da tela (ponto da base da planta); w em vmin; r = rotação; f = espelhada
  const PLANTS = [
    // fundo
    { t: "palm", x: -2, y: 108, w: 62, r: 38, L: 0 }, { t: "palm", x: 102, y: 108, w: 62, r: -38, L: 0, f: 1 },
    { t: "palm", x: -4, y: -6, w: 56, r: 140, L: 0 }, { t: "palm", x: 104, y: -6, w: 56, r: -140, L: 0, f: 1 },
    { t: "fern", x: -5, y: 55, w: 46, r: 72, L: 0 }, { t: "fern", x: 105, y: 48, w: 46, r: -72, L: 0, f: 1 },
    { t: "palm", x: 30, y: -8, w: 40, r: 170, L: 0 }, { t: "palm", x: 72, y: -8, w: 40, r: -170, L: 0, f: 1 },
    { t: "fern", x: 50, y: 112, w: 34, r: 0, L: 0 },
    // meio
    { t: "monstera", x: 7, y: 112, w: 44, r: 22, L: 1 }, { t: "monstera", x: 93, y: 112, w: 42, r: -26, L: 1, f: 1 },
    { t: "fern", x: 16, y: 110, w: 46, r: -6, L: 1 }, { t: "fern", x: 85, y: 110, w: 44, r: 8, L: 1, f: 1 },
    { t: "monstera", x: -5, y: 26, w: 34, r: 112, L: 1 }, { t: "monstera", x: 105, y: 30, w: 34, r: -112, L: 1, f: 1 },
    { t: "vine", x: 18, y: -2, w: 24, r: 180, L: 1 }, { t: "vine", x: 34, y: -2, w: 17, r: 180, L: 1 },
    { t: "vine", x: 64, y: -2, w: 21, r: 180, L: 1 }, { t: "vine", x: 82, y: -2, w: 27, r: 180, L: 1 },
    { t: "flowers", x: 27, y: 107, w: 24, r: 10, L: 1 }, { t: "flowers", x: 73, y: 107, w: 22, r: -12, L: 1, f: 1 },
    // frente
    { t: "leaf", x: 0, y: 106, w: 30, r: 42, L: 2 }, { t: "leaf", x: 100, y: 106, w: 30, r: -42, L: 2, f: 1 },
    { t: "grass", x: 36, y: 105, w: 20, r: 0, L: 2 }, { t: "grass", x: 64, y: 105, w: 20, r: 0, L: 2, f: 1 },
    { t: "fern", x: 1, y: -4, w: 40, r: 132, L: 2 }, { t: "fern", x: 99, y: -4, w: 40, r: -132, L: 2, f: 1 },
    { t: "flowers", x: 3, y: 82, w: 18, r: 62, L: 2 }, { t: "flowers", x: 97, y: 76, w: 18, r: -62, L: 2, f: 1 },
    { t: "vine", x: 50, y: -2, w: 13, r: 180, L: 2 },
  ];
  const AMP = { fern: 3, palm: 2.5, monstera: 2, leaf: 3.5, vine: 6, grass: 4, flowers: 4 };

  function buildScene() {
    const scene = $("#authScene");
    if (scene.childElementCount) return;
    let html = `<svg width="0" height="0" style="position:absolute"><defs>
      <linearGradient id="pg0" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#0a2416"/><stop offset="1" stop-color="#1f5139"/></linearGradient>
      <linearGradient id="pg1" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#1b4332"/><stop offset=".6" stop-color="#40916c"/><stop offset="1" stop-color="#52b788"/></linearGradient>
      <linearGradient id="pg2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2d6a4f"/><stop offset=".55" stop-color="#52b788"/><stop offset="1" stop-color="#b7e4c7"/></linearGradient>
    </defs></svg>`;
    [0, 1, 2].forEach((L) => {
      html += `<div class="layer layer-${L}" data-depth="${(L + 1) * 9}">`;
      PLANTS.filter((p) => p.L === L).forEach((p, i) => {
        const ox = (p.x < 50 ? -1 : 1) * r(25, 45), oy = p.y > 50 ? r(25, 45) : -r(25, 45);
        html += `<div class="plant" style="left:${p.x}%;top:${p.y}%;--w:${p.w}vmin;--r:${p.r}deg;--f:${p.f ? -1 : 1};
          --ox:${ox.toFixed(0)}vw;--oy:${oy.toFixed(0)}vh;--orot:${p.x < 50 ? -25 : 25}deg">
          <div class="exit"><div class="sway" style="--dur:${r(5, 9).toFixed(1)}s;--sd:${-r(0, 8).toFixed(1)}s;--amp:${AMP[p.t]}deg">
            <svg viewBox="0 0 200 400" style="--gd:${(0.1 + L * 0.25 + i * 0.07).toFixed(2)}s">${plantSVG(p.t, L)}</svg>
          </div></div></div>`;
      });
      html += `</div>`;
    });
    scene.innerHTML = html;

    // Partículas, folhas caindo e borboletas
    const parts = $("#authParticles");
    let ph = "";
    for (let i = 0; i < 28; i++) {
      ph += `<span class="mote" style="left:${r(0, 100)}%;--s:${r(3, 8).toFixed(1)}px;--d:${r(12, 24).toFixed(1)}s;--delay:${-r(0, 24).toFixed(1)}s;--dx:${r(-60, 60).toFixed(0)}px"></span>`;
    }
    const leafColors = ["#52b788", "#95d5b2", "#40916c", "#b7e4c7"];
    for (let i = 0; i < 9; i++) {
      ph += `<span class="drift" style="left:${r(5, 95)}%;--s:${r(14, 26).toFixed(0)}px;--d:${r(14, 26).toFixed(1)}s;--delay:${-r(0, 26).toFixed(1)}s;--dx:${r(-120, 120).toFixed(0)}px">
        <svg viewBox="-12 -26 24 28"><path d="${leafD(24, 9)}" fill="${leafColors[i % 4]}"/><path d="M0 0V-22" stroke="rgba(0,0,0,.2)" stroke-width="1"/></svg></span>`;
    }
    [["fly1", 26, 0, "#f6d6d0", "#e9a79c"], ["fly2", 32, -12, "#fbe7c6", "#e6b65c"]].forEach(([path, d, delay, c1, c2]) => {
      ph += `<span class="butterfly" style="--path:${path};--d:${d}s;--delay:${delay}s"><svg viewBox="-17 -15 34 30">
        <g class="wing l"><path d="M0 0C-6-12-16-14-16-6-16 0-8 2 0 0Z" fill="${c1}"/><path d="M0 1C-5 8-12 10-12 5-12 2-6 1 0 1Z" fill="${c2}"/></g>
        <g class="wing r"><path d="M0 0C6-12 16-14 16-6 16 0 8 2 0 0Z" fill="${c1}"/><path d="M0 1C5 8 12 10 12 5 12 2 6 1 0 1Z" fill="${c2}"/></g>
        <path d="M0-6V8" stroke="#3b2f2a" stroke-width="2" stroke-linecap="round"/></svg></span>`;
    });
    parts.innerHTML = ph;
  }

  // Paralaxe com o mouse
  let raf = null;
  function onMove(e) {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      const mx = e.clientX / innerWidth - 0.5, my = e.clientY / innerHeight - 0.5;
      document.querySelectorAll(".layer").forEach((l) => {
        const d = Number(l.dataset.depth);
        l.style.transform = `translate(${(-mx * d).toFixed(1)}px, ${(-my * d).toFixed(1)}px)`;
      });
    });
  }

  // =========================================================
  // Formulário
  // =========================================================
  let mode = "login"; // "login" | "setup"

  function setMode(m) {
    mode = m;
    const setup = m === "setup";
    $("#authTitle").textContent = setup ? "Crie seu acesso" : "Que bom ter você aqui";
    $("#authSub").textContent = setup
      ? "Primeiro acesso: defina o e-mail e a senha da administração."
      : "Entre para organizar o seu dia.";
    $("#nameField").hidden = !setup;
    $("#pass2Field").hidden = !setup;
    $("#strength").hidden = !setup;
    $("#loginRow").hidden = setup;
    $("#authPass").autocomplete = setup ? "new-password" : "current-password";
    $("#authSubmit .lbl").textContent = setup ? "Criar acesso e entrar" : "Entrar";
    $("#authError").textContent = "";
  }

  function showPanel(which) {
    $("#authForm").hidden = which !== "form";
    $("#forgotPanel").hidden = which !== "forgot";
  }

  function fail(msg, ...fields) {
    $("#authError").textContent = msg;
    document.querySelectorAll(".a-field.error").forEach((f) => f.classList.remove("error"));
    fields.forEach((id) => $(id)?.closest(".a-field").classList.add("error"));
    const card = $("#authCard");
    card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
  }

  function strength(p) {
    let s = 0;
    if (p.length >= 6) s++;
    if (p.length >= 10) s++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  }
  $("#authPass").addEventListener("input", (e) => {
    if (mode !== "setup") return;
    const s = strength(e.target.value);
    const lv = [["0%", "#c0533a", ""], ["25%", "#c0533a", "Fraca"], ["45%", "#d08a2f", "Razoável"], ["65%", "#b7a12f", "Boa"], ["85%", "#40916c", "Forte"], ["100%", "#2d6a4f", "Excelente"]][s];
    const el = $("#strength i");
    el.style.setProperty("--p", e.target.value ? lv[0] : "0%");
    el.style.setProperty("--c", lv[1]);
    $("#strength small").textContent = e.target.value ? lv[2] : "";
  });

  document.querySelectorAll("[data-eye]").forEach((b) => b.addEventListener("click", () => {
    const input = $("#" + b.dataset.eye);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    b.classList.toggle("on", show);
    b.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
  }));
  document.querySelectorAll(".a-field input").forEach((i) => i.addEventListener("input", () => i.closest(".a-field").classList.remove("error")));

  function lockRemaining() {
    const l = store.get(LOCK_KEY) || {};
    return l.until && l.until > Date.now() ? Math.ceil((l.until - Date.now()) / 1000) : 0;
  }

  $("#authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#authEmail").value.trim().toLowerCase();
    const pass = $("#authPass").value;
    const btn = $("#authSubmit");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Digite um e-mail válido.", "#authEmail");
    if (!pass) return fail("Digite sua senha.", "#authPass");

    if (mode === "setup") {
      if (pass.length < 6) return fail("A senha precisa ter pelo menos 6 caracteres.", "#authPass");
      if (pass !== $("#authPass2").value) return fail("As senhas não conferem.", "#authPass2");
      btn.classList.add("loading"); btn.disabled = true;
      const salt = newSalt();
      const u = { id: "u" + Date.now().toString(36), email, name: $("#authName").value.trim(), salt, hash: await hashPassword(pass, salt), role: "admin", createdAt: new Date().toISOString() };
      store.set(AUTH_KEY, { users: [u] });
      startSession(u, true);
      return enter();
    }

    const wait = lockRemaining();
    if (wait) return fail(`Muitas tentativas. Aguarde ${wait}s e tente de novo.`);

    btn.classList.add("loading"); btn.disabled = true;
    const acc = users().find((u) => u.email === email);
    const [hash] = await Promise.all([hashPassword(pass, acc?.salt || "x"), new Promise((res) => setTimeout(res, 450))]);
    btn.classList.remove("loading"); btn.disabled = false;

    if (!acc || hash !== acc.hash) {
      const l = store.get(LOCK_KEY) || { tries: 0 };
      l.tries = (l.tries || 0) + 1;
      if (l.tries >= MAX_TRIES) { l.until = Date.now() + LOCK_SECONDS * 1000; l.tries = 0; }
      store.set(LOCK_KEY, l);
      return fail(l.until ? `Muitas tentativas. Aguarde ${LOCK_SECONDS}s.` : "E-mail ou senha incorretos.", "#authEmail", "#authPass");
    }
    store.del(LOCK_KEY);
    startSession(acc, $("#authRemember").checked);
    enter();
  });

  function startSession(u, remember) {
    current = u;
    const s = { userId: u.id, at: Date.now() };
    store.set(SESSION_KEY, s, sessionStorage);
    if (remember) store.set(SESSION_KEY, { ...s, exp: Date.now() + REMEMBER_DAYS * 864e5 });
  }

  // Esqueci a senha
  $("#forgotBtn").addEventListener("click", () => {
    showPanel("forgot"); $("#resetConfirm").value = ""; $("#resetError").textContent = "";
    const many = users().length > 1;
    $("#forgotMany").hidden = !many;
    $("#forgotSingle").hidden = many;
  });
  $("#backBtn").addEventListener("click", () => showPanel("form"));
  $("#resetBtn").addEventListener("click", () => {
    if ($("#resetConfirm").value.trim().toUpperCase() !== "APAGAR") {
      $("#resetError").textContent = "Digite APAGAR para confirmar.";
      $("#resetConfirm").closest(".a-field").classList.add("error");
      return;
    }
    ["salao_gestao_v1", AUTH_KEY, SESSION_KEY, LOCK_KEY].forEach((k) => store.del(k));
    store.del(SESSION_KEY, sessionStorage);
    location.reload();
  });

  // ---------------- Entrar / sair ----------------
  const ROLE_LABEL = { admin: "Administração", recepcao: "Recepção", profissional: "Profissional" };
  function fillUser() {
    const acc = current || {};
    const name = acc.name || acc.email || "Administração";
    $("#userName").textContent = name;
    $("#userEmail").textContent = ROLE_LABEL[acc.role] || acc.email || "";
    $("#userInitials").textContent = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  }

  function enter() {
    fillUser();
    const auth = $("#auth");
    auth.classList.add("leaving");
    document.body.classList.remove("locked");
    document.body.classList.add("entering");
    if (typeof renderAgenda === "function") renderAgenda.scrolled = false;
    if (typeof route === "function") route();
    removeEventListener("mousemove", onMove);
    setTimeout(() => { auth.hidden = true; document.body.classList.remove("entering"); }, 1500);
  }

  function showLogin() {
    document.body.classList.add("locked");
    const auth = $("#auth");
    auth.hidden = false;
    auth.classList.remove("leaving");
    const brand = (store.get("salao_gestao_v1") || {}).settings?.salonName;
    $("#authBrand").textContent = brand || "Folha Verde";
    $("#authForm").reset();
    $("#authSubmit").classList.remove("loading");
    $("#authSubmit").disabled = false;
    showPanel("form");
    setMode(account() ? "login" : "setup");
    buildScene();
    // reinicia animações de crescimento
    const scene = $("#authScene");
    scene.querySelectorAll(".plant svg").forEach((s) => { s.style.animation = "none"; void s.offsetWidth; s.style.animation = ""; });
    addEventListener("mousemove", onMove);
    setTimeout(() => $("#authEmail").focus(), 900);
  }

  function logout() {
    current = null;
    store.del(SESSION_KEY, sessionStorage);
    store.del(SESSION_KEY);
    showLogin();
  }
  $("#logoutBtn").addEventListener("click", logout);

  // Usado em Configurações
  const publicUser = (u) => u && { id: u.id, email: u.email, name: u.name, role: u.role || "admin", proId: u.proId || "" };
  function saveDB(list) { store.set(AUTH_KEY, { users: list }); }
  window.Auth = {
    account: () => publicUser(current || account()),
    currentUser: () => publicUser(current) || { role: "admin", name: "Administração" },
    users: () => users().map(publicUser),
    logout,
    async saveUser({ id, name, email, role, proId, password }) {
      const list = users();
      email = email.toLowerCase();
      if (list.some((u) => u.email === email && u.id !== id)) return "Já existe um usuário com esse e-mail.";
      let u = list.find((x) => x.id === id);
      if (u && u.role === "admin" && role !== "admin" && list.filter((x) => x.role === "admin").length === 1) return "É preciso ter pelo menos um usuário administrador.";
      if (!u) { if (!password) return "Defina uma senha."; u = { id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), createdAt: new Date().toISOString() }; list.push(u); }
      Object.assign(u, { name, email, role, proId });
      if (password) { u.salt = newSalt(); u.hash = await hashPassword(password, u.salt); }
      saveDB(list);
      if (current && u.id === current.id) { current = u; fillUser(); }
      return null;
    },
    removeUser(id) {
      const list = users();
      const u = list.find((x) => x.id === id);
      if (u?.role === "admin" && list.filter((x) => x.role === "admin").length === 1) return "É preciso ter pelo menos um usuário administrador.";
      saveDB(list.filter((x) => x.id !== id));
      return null;
    },
    async changeCredentials({ current: pass, email, name, password }) {
      const list = users();
      const u = list.find((x) => x.id === current?.id);
      if (!u) return "Sessão expirada.";
      if ((await hashPassword(pass, u.salt)) !== u.hash) return "Senha atual incorreta.";
      email = email.toLowerCase();
      if (list.some((x) => x.email === email && x.id !== u.id)) return "Já existe um usuário com esse e-mail.";
      Object.assign(u, { email, name });
      if (password) { u.salt = newSalt(); u.hash = await hashPassword(password, u.salt); }
      saveDB(list);
      current = u;
      fillUser();
      return null;
    },
  };

  // ---------------- Início ----------------
  if (hasSession()) {
    fillUser();
    document.body.classList.remove("locked");
    $("#auth").hidden = true;
    route();
  } else {
    showLogin();
  }
})();
