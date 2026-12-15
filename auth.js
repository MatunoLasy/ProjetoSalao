/* =========================================================
   Tela de acesso (e-mail e senha) + cena de plantas animadas
   ---------------------------------------------------------
   Atenção: este login protege o sistema neste navegador,
   mas não substitui um servidor com autenticação de verdade.
   ========================================================= */
(() => {
  const IS_DEMO = new URLSearchParams(location.search).has("demo");
  const CLOUD = !!window.Cloud?.enabled; // contas e dados no Supabase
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
    const setup = m === "setup", rec = m === "recovery";
    $("#authTitle").textContent = setup ? "Crie seu acesso" : rec ? "Crie uma nova senha" : "Que bom ter você aqui";
    $("#authSub").textContent = setup
      ? "Primeiro acesso: defina o e-mail e a senha da administração."
      : rec ? "Escolha a nova senha da sua conta." : "Entre para organizar o seu dia.";
    $("#nameField").hidden = !setup;
    $("#pass2Field").hidden = !(setup || rec);
    $("#strength").hidden = !(setup || rec);
    $("#loginRow").hidden = setup || rec;
    $("#authEmail").closest(".a-field").hidden = rec;
    $("#authPass").autocomplete = setup || rec ? "new-password" : "current-password";
    $("#authSubmit .lbl").textContent = setup ? "Criar acesso e entrar" : rec ? "Salvar nova senha" : "Entrar";
    $("#authError").textContent = "";
    const remember = $("#authRemember")?.closest(".a-check");
    if (remember) remember.hidden = CLOUD;
    const signup = $("#authSignup");
    if (signup) signup.hidden = !CLOUD || rec;
  }

  function showPanel(which) {
    $("#authForm").hidden = which !== "form";
    $("#forgotPanel").hidden = which !== "forgot";
    ["cforgot", "gate", "loading"].forEach((k) => { const el = $("#" + k + "Panel"); if (el) el.hidden = which !== k; });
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
    if (mode !== "setup" && mode !== "recovery") return;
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
    if (CLOUD) return cloudSubmit();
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
    if (CLOUD) { showPanel("cforgot"); $("#cfEmail").value = $("#authEmail").value; $("#cfMsg").textContent = ""; return; }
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
    const brand = CLOUD ? "" : (store.get("salao_gestao_v1") || {}).settings?.salonName;
    $("#authSalon").textContent = brand && brand !== "Meu Salão" ? brand : "";
    $("#authForm").reset();
    $("#authSubmit").classList.remove("loading");
    $("#authSubmit").disabled = false;
    showPanel("form");
    setMode(CLOUD || account() ? "login" : "setup");
    buildScene();
    // reinicia animações de crescimento
    const scene = $("#authScene");
    scene.querySelectorAll(".plant svg").forEach((s) => { s.style.animation = "none"; void s.offsetWidth; s.style.animation = ""; });
    addEventListener("mousemove", onMove);
    setTimeout(() => $("#authEmail").focus(), 900);
  }

  async function logout() {
    if (IS_DEMO) { location.href = "index.html"; return; }
    if (CLOUD) { await Cloud.stop(); current = null; showLogin(); return; }
    current = null;
    store.del(SESSION_KEY, sessionStorage);
    store.del(SESSION_KEY);
    showLogin();
  }
  $("#logoutBtn").addEventListener("click", logout);

  // Usado em Configurações
  const publicUser = (u) => u && { id: u.id, email: u.email, name: u.name, role: u.role || "admin", proId: u.proId || "", photo: u.photo || "" };
  function saveDB(list) { store.set(AUTH_KEY, { users: list }); }
  const LOCAL_API = {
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

  // ---------- na nuvem: as contas ficam no Supabase ----------
  const CLOUD_API = {
    account: () => publicUser(current),
    currentUser: () => publicUser(current) || { role: "admin", name: "Administração" },
    users: () => Cloud.members.map(publicUser),
    logout,
    async saveUser({ id, name, email, role, proId, password, photo }) {
      try {
        await Cloud.invoke("equipe", { action: "salvar", id, name, email, role, proId, password, photo: photo || "" });
        await Cloud.loadMembers();
        if (id === current?.id) { Object.assign(current, { name, email, role, proId, photo: photo || "" }); fillUser(); }
        return null;
      } catch (e) { return e.message; }
    },
    async removeUser(id) {
      try { await Cloud.invoke("equipe", { action: "remover", id }); await Cloud.loadMembers(); return null; } catch (e) { return e.message; }
    },
    async changeCredentials({ current: pass, email, name, password }) {
      const sb = Cloud.sb;
      const { error: e1 } = await sb.auth.signInWithPassword({ email: current.email, password: pass });
      if (e1) return "Senha atual incorreta.";
      const upd = {};
      if (password) upd.password = password;
      if (email && email !== current.email) upd.email = email;
      if (Object.keys(upd).length) {
        const { error } = await sb.auth.updateUser(upd);
        if (error) return /already|registered/i.test(error.message) ? "Já existe uma conta com esse e-mail." : error.message;
      }
      await sb.rpc("update_my_profile", { p_name: name || "" });
      current.name = name || current.name;
      fillUser();
      await Cloud.loadMembers();
      return upd.email ? "Enviamos um link para o novo e-mail. A troca vale depois que você confirmar por lá." : null;
    },
  };
  window.Auth = CLOUD ? CLOUD_API : LOCAL_API;

  // ---------- login na nuvem ----------
  const errPt = (m = "") => /invalid login|invalid credentials/i.test(m) ? "E-mail ou senha incorretos."
    : /not confirmed/i.test(m) ? "Confirme seu e-mail pelo link que enviamos e tente de novo."
    : /rate|too many/i.test(m) ? "Muitas tentativas. Aguarde um pouco e tente de novo."
    : /fetch|network/i.test(m) ? "Sem conexão com a internet." : m || "Não foi possível entrar.";

  async function cloudSubmit() {
    const btn = $("#authSubmit");
    const pass = $("#authPass").value;
    if (mode === "recovery") {
      if (pass.length < 6) return fail("A senha precisa ter pelo menos 6 caracteres.", "#authPass");
      if (pass !== $("#authPass2").value) return fail("As senhas não conferem.", "#authPass2");
      btn.classList.add("loading"); btn.disabled = true;
      const { data, error } = await Cloud.sb.auth.updateUser({ password: pass });
      btn.classList.remove("loading"); btn.disabled = false;
      if (error) return fail(errPt(error.message), "#authPass");
      history.replaceState(null, "", location.pathname);
      return boot(data.user);
    }
    const email = $("#authEmail").value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Digite um e-mail válido.", "#authEmail");
    if (!pass) return fail("Digite sua senha.", "#authPass");
    btn.classList.add("loading"); btn.disabled = true;
    const { data, error } = await Cloud.sb.auth.signInWithPassword({ email, password: pass });
    btn.classList.remove("loading"); btn.disabled = false;
    if (error) return fail(errPt(error.message), "#authEmail", "#authPass");
    boot(data.user);
  }

  // carrega o salão da nuvem e entra (ou mostra a assinatura pendente)
  async function boot(user) {
    showPanel("loading");
    $("#loadingMsg").textContent = "Carregando seu salão…";
    try {
      const { member } = await Cloud.start(user);
      current = { ...member };
      if (window.LUMA_CONFIG?.exigirAssinatura && !Cloud.subActive()) {
        if (new URLSearchParams(location.search).get("assinatura") === "retorno") {
          $("#loadingMsg").textContent = "Confirmando o pagamento com o Mercado Pago…";
          for (let i = 0; i < 4 && !Cloud.subActive(); i++) {
            try { await Cloud.refreshSubscription(); } catch (e) { /* tenta de novo */ }
            if (!Cloud.subActive()) await new Promise((r) => setTimeout(r, 3000));
          }
        }
        if (!Cloud.subActive()) return showGate(user);
      }
      history.replaceState(null, "", location.pathname + location.hash);
      enter();
    } catch (e) {
      console.error(e);
      showPanel("form");
      fail(errPt(e.message) === e.message ? `Não foi possível carregar o salão: ${e.message}` : errPt(e.message));
    }
  }

  // ---------- assinatura pendente ----------
  function showGate(user) {
    const admin = current?.role === "admin";
    const sub = Cloud.subscription;
    const ended = sub && ["cancelled", "paused"].includes(sub.status);
    const plan = sub?.plan || user.user_metadata?.plan || "mensal";
    $("#gateTitle").textContent = ended ? "Sua assinatura terminou" : "Falta só ativar a assinatura 🌱";
    $("#gateSub").textContent = admin
      ? "O pagamento é feito no Mercado Pago, com segurança. Assim que for aprovado, o LUMA abre para você e sua equipe."
      : "A assinatura do salão está pendente. Peça para a administração do salão regularizar e depois toque em verificar.";
    $("#gateAdmin").hidden = !admin;
    document.querySelectorAll("[name=gatePlan]").forEach((r) => { r.checked = r.value === plan; });
    $("#gateEmail").value = sub?.payer_email || current?.email || user.email || "";
    $("#gateAgree").checked = false;
    syncGatePlan();
    $("#gateError").textContent = "";
    showPanel("gate");
  }
  function syncGatePlan() {
    const anual = document.querySelector("[name=gatePlan]:checked")?.value === "anual";
    $("#gateNoRefund").hidden = !anual;
  }
  document.addEventListener("change", (e) => { if (e.target.name === "gatePlan") syncGatePlan(); });

  async function gatePay() {
    const plan = document.querySelector("[name=gatePlan]:checked")?.value || "mensal";
    const email = $("#gateEmail").value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $("#gateError").textContent = "Digite o e-mail da conta do Mercado Pago."; return; }
    if (plan === "anual" && !$("#gateAgree").checked) { $("#gateError").textContent = "Para o plano anual, marque que você leu o aviso de não reembolso."; return; }
    const btn = $("#gatePay");
    btn.classList.add("loading"); btn.disabled = true;
    try {
      const r = await Cloud.invoke("assinatura", { action: "criar", plan, payer_email: email });
      if (!r.init_point) throw new Error("O Mercado Pago não devolveu o link de pagamento.");
      location.href = r.init_point;
    } catch (e) {
      $("#gateError").textContent = e.message;
      btn.classList.remove("loading"); btn.disabled = false;
    }
  }
  async function gateCheck() {
    const btn = $("#gateCheck");
    btn.disabled = true; btn.textContent = "Verificando…";
    try { await Cloud.refreshSubscription(); } catch (e) { $("#gateError").textContent = e.message; }
    btn.disabled = false; btn.textContent = "Já paguei · verificar";
    if (Cloud.subActive()) { history.replaceState(null, "", location.pathname); enter(); }
    else if (!$("#gateError").textContent) $("#gateError").textContent = "Ainda não encontramos o pagamento aprovado. Se acabou de pagar, aguarde um minuto e verifique de novo.";
  }

  // painéis extras da tela de acesso (só na nuvem)
  if (CLOUD) {
    $("#authForm .auth-foot").insertAdjacentHTML("afterend", `<p class="auth-signup" id="authSignup">Ainda não tem conta? <a href="index.html#planos">Assine o LUMA</a></p>`);
    $("#authCard").insertAdjacentHTML("beforeend", `
      <div class="auth-panel" id="loadingPanel" hidden>
        <div class="auth-loading"><span class="spinner"></span><p id="loadingMsg">Carregando…</p></div>
      </div>
      <div class="auth-panel" id="cforgotPanel" hidden>
        <h1>Esqueceu a senha?</h1>
        <p class="auth-sub">Enviamos um link para o seu e-mail para você criar uma senha nova.</p>
        <label class="a-field"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 7l9 6 9-6"/></svg>
          <input type="email" id="cfEmail" placeholder=" " autocomplete="username" /><span>E-mail</span></label>
        <p class="auth-error" id="cfMsg" role="alert"></p>
        <button type="button" class="auth-btn" id="cfSend"><span class="lbl">Enviar link</span><span class="spinner" aria-hidden="true"></span></button>
        <p class="auth-foot">Se você é da equipe, a administração do salão também pode trocar sua senha em <i>Usuários e permissões</i>.</p>
        <button type="button" class="a-link back" data-back>← Voltar para o login</button>
      </div>
      <div class="auth-panel gate" id="gatePanel" hidden>
        <h1 id="gateTitle">Falta só ativar a assinatura</h1>
        <p class="auth-sub" id="gateSub"></p>
        <div id="gateAdmin">
          <div class="gate-plans">
            <label class="gate-plan"><input type="radio" name="gatePlan" value="mensal" /><span><b>Mensal</b><em>R$ 199,99/mês</em></span></label>
            <label class="gate-plan"><input type="radio" name="gatePlan" value="anual" /><span><b>Anual <i>20% off</i></b><em>R$ 1.920/ano</em></span></label>
          </div>
          <div class="gate-norefund" id="gateNoRefund" hidden>
            ⚠️ <b>Plano anual sem reembolso:</b> em caso de desistência no meio do período, NÃO haverá reembolso do valor pago.
            <label class="a-check"><input type="checkbox" id="gateAgree" /> <span></span>Li e concordo</label>
          </div>
          <label class="a-field"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 7l9 6 9-6"/></svg>
            <input type="email" id="gateEmail" placeholder=" " /><span>E-mail da sua conta do Mercado Pago</span></label>
          <p class="gate-hint">Use o mesmo e-mail da conta do Mercado Pago que vai pagar, senão o pagamento é recusado.</p>
          <button type="button" class="auth-btn" id="gatePay"><span class="lbl">Ir para o pagamento</span><span class="spinner" aria-hidden="true"></span></button>
        </div>
        <p class="auth-error" id="gateError" role="alert"></p>
        <button type="button" class="a-link" id="gateCheck">Já paguei · verificar</button>
        <button type="button" class="a-link back" id="gateOut">Sair</button>
      </div>`);
    $("#cfSend").addEventListener("click", async () => {
      const email = $("#cfEmail").value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $("#cfMsg").textContent = "Digite um e-mail válido."; return; }
      const b = $("#cfSend"); b.classList.add("loading"); b.disabled = true;
      const { error } = await Cloud.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      b.classList.remove("loading"); b.disabled = false;
      $("#cfMsg").textContent = error ? errPt(error.message) : "Pronto! Se esse e-mail tiver conta, o link chega em alguns minutos (veja também o spam).";
      $("#cfMsg").classList.toggle("ok", !error);
    });
    document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => showPanel("form")));
    $("#gatePay").addEventListener("click", gatePay);
    $("#gateCheck").addEventListener("click", gateCheck);
    $("#gateOut").addEventListener("click", logout);
  }

  // ---------------- Início ----------------
  if (IS_DEMO) {
    // demonstração: entra direto como administração do salão de exemplo
    let list = users();
    if (!list.some((u) => u.id === "demo")) { list = [{ id: "demo", email: "demo@luma.app", name: "Visitante", role: "admin", salt: "", hash: "" }, ...list]; store.set(AUTH_KEY, { users: list }); }
    startSession(list.find((u) => u.id === "demo"), false);
  }
  if (CLOUD) {
    // link de "nova senha" do e-mail
    let recovering = /type=recovery/.test(location.hash);
    Cloud.sb.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") { recovering = true; showLogin(); showPanel("form"); setMode("recovery"); }
    });
    showLogin();
    if (recovering) setMode("recovery");
    else {
      showPanel("loading");
      Cloud.sb.auth.getSession().then(({ data }) => {
        if (recovering) return;
        if (data.session?.user) boot(data.session.user);
        else showPanel("form");
      });
    }
  } else if (hasSession()) {
    fillUser();
    document.body.classList.remove("locked");
    $("#auth").hidden = true;
    route();
    dispatchEvent(new Event("luma:ready"));
  } else {
    showLogin();
  }
})();
