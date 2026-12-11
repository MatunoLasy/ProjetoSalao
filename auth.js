/* =========================================================
   Tela de acesso (e-mail e senha) + cena de plantas animadas
   ---------------------------------------------------------
   Atenção: este login protege o sistema neste navegador,
   mas não substitui um servidor com autenticação de verdade.
   ========================================================= */
(() => {
  const IS_DEMO = new URLSearchParams(location.search).has("demo");
  const AUTH_KEY = IS_DEMO ? "luma_demo_auth_v1" : "salao_auth_v1";
  const SESSION_KEY = IS_DEMO ? "luma_demo_session_v1" : "salao_session_v1";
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

  // Cena de plantas (js/plants.js)
  const buildScene = () => Plants.buildScene(document.querySelector("#authScene"), document.querySelector("#authParticles"));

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
    const lv = [["0%", "#c0533a", ""], ["25%", "#c0533a", "Fraca"], ["45%", "#d08a2f", "Razoável"], ["65%", "#b7a12f", "Boa"], ["85%", "#0e8bb6", "Forte"], ["100%", "#0b6d91", "Excelente"]][s];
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
    const box = $("#userInitials");
    if (acc.photo && /^data:image\/(jpeg|png|webp);base64,/.test(acc.photo)) { box.classList.add("photo"); box.innerHTML = `<img src="${acc.photo}" alt="" />`; }
    else { box.classList.remove("photo"); box.textContent = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase(); }
  }

  function enter() {
    fillUser();
    const auth = $("#auth");
    auth.classList.add("leaving");
    document.body.classList.remove("locked");
    document.body.classList.add("entering");
    if (typeof renderAgenda === "function") renderAgenda.scrolled = false;
    if (typeof route === "function") route();
    dispatchEvent(new Event("luma:ready"));
    removeEventListener("mousemove", onMove);
    setTimeout(() => { auth.hidden = true; document.body.classList.remove("entering"); }, 1500);
  }

  function showLogin() {
    document.body.classList.add("locked");
    const auth = $("#auth");
    auth.hidden = false;
    auth.classList.remove("leaving");
    const brand = (store.get("salao_gestao_v1") || {}).settings?.salonName;
    $("#authSalon").textContent = brand && brand !== "Meu Salão" ? brand : "";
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
    if (IS_DEMO) { location.href = "index.html"; return; }
    current = null;
    store.del(SESSION_KEY, sessionStorage);
    store.del(SESSION_KEY);
    showLogin();
  }
  $("#logoutBtn").addEventListener("click", logout);

  // Usado em Configurações
  const publicUser = (u) => u && { id: u.id, email: u.email, name: u.name, role: u.role || "admin", proId: u.proId || "", photo: u.photo || "" };
  function saveDB(list) { store.set(AUTH_KEY, { users: list }); }
  window.Auth = {
    account: () => publicUser(current || account()),
    currentUser: () => publicUser(current) || { role: "admin", name: "Administração" },
    users: () => users().map(publicUser),
    logout,
    async saveUser({ id, name, email, role, proId, password, photo }) {
      const list = users();
      email = email.toLowerCase();
      if (list.some((u) => u.email === email && u.id !== id)) return "Já existe um usuário com esse e-mail.";
      let u = list.find((x) => x.id === id);
      if (u && u.role === "admin" && role !== "admin" && list.filter((x) => x.role === "admin").length === 1) return "É preciso ter pelo menos um usuário administrador.";
      if (!u) { if (!password) return "Defina uma senha."; u = { id: "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), createdAt: new Date().toISOString() }; list.push(u); }
      Object.assign(u, { name, email, role, proId, photo: photo || "" });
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
  if (IS_DEMO) {
    // demonstração: entra direto como administração do salão de exemplo
    let list = users();
    if (!list.some((u) => u.id === "demo")) { list = [{ id: "demo", email: "demo@luma.app", name: "Visitante", role: "admin", salt: "", hash: "" }, ...list]; store.set(AUTH_KEY, { users: list }); }
    startSession(list.find((u) => u.id === "demo"), false);
  }
  if (hasSession()) {
    fillUser();
    document.body.classList.remove("locked");
    $("#auth").hidden = true;
    route();
    dispatchEvent(new Event("luma:ready"));
  } else {
    showLogin();
  }
})();
