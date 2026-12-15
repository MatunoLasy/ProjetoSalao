/* =========================================================
   Página de assinatura
   - Com o Supabase configurado (js/config.js): cria a conta de verdade
     e leva ao Mercado Pago para pagar. O cartão é digitado só lá.
   - Sem o Supabase: modo de teste (só e-mail e senha; nada é cobrado).
   - Dados de cartão NUNCA são salvos nem enviados pelo LUMA.
   ========================================================= */
(() => {
  const CFG = window.LUMA_CONFIG || {};
  const SB = CFG.supabaseUrl && CFG.supabaseKey && window.supabase?.createClient
    ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, storageKey: "luma_sb_auth" } }) : null;
  const TEST_MODE = !SB;
  const AUTH_KEY = "salao_auth_v1", SESSION_KEY = "salao_session_v1", DATA_KEY = "salao_gestao_v1";
  const PLANS = {
    mensal: { name: "Plano Mensal", price: 199.99, cycle: "mês", months: 1, sub: "Cobrado todo mês. Todas as funcionalidades." },
    anual: { name: "Plano Anual", price: 1920, cycle: "ano", months: 12, sub: "Equivale a R$ 160,00/mês · economia de R$ 479,88 (20%)." },
  };
  const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
  const REGION = { AC: "Norte", AP: "Norte", AM: "Norte", PA: "Norte", RO: "Norte", RR: "Norte", TO: "Norte", AL: "Nordeste", BA: "Nordeste", CE: "Nordeste", MA: "Nordeste", PB: "Nordeste", PE: "Nordeste", PI: "Nordeste", RN: "Nordeste", SE: "Nordeste", DF: "Centro-Oeste", GO: "Centro-Oeste", MT: "Centro-Oeste", MS: "Centro-Oeste", ES: "Sudeste", MG: "Sudeste", RJ: "Sudeste", SP: "Sudeste", PR: "Sul", RS: "Sul", SC: "Sul" };

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const digits = (s) => String(s || "").replace(/\D/g, "");
  const money = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const store = {
    get(k, area = localStorage) { try { return JSON.parse(area.getItem(k)); } catch (e) { return null; } },
    set(k, v, area = localStorage) { try { area.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };

  // ---------------- plano escolhido ----------------
  let plan = new URLSearchParams(location.search).get("plano") === "anual" ? "anual" : "mensal";
  let payMethod = "cartao", cardType = "credito";

  function drawSummary() {
    const p = PLANS[plan];
    $$("#planSwitch button").forEach((b) => b.classList.toggle("on", b.dataset.plan === plan));
    $("#sumName").textContent = p.name;
    $("#sumPrice").innerHTML = `${money(p.price)}<small>/${p.cycle}</small>`;
    $("#sumSub").textContent = p.sub;
    $("#sumWarning").hidden = plan !== "anual";
    $("#agreeAnnual").hidden = plan !== "anual";
    $("#sumTotal").textContent = money(p.price);
    // parcelas só no anual, no crédito
    const showInst = plan === "anual" && payMethod === "cartao" && cardType === "credito";
    $("#installWrap").hidden = !showInst;
    if (showInst) $("#cInstall").innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}x de ${money(p.price / (i + 1))} sem juros</option>`).join("");
    history.replaceState(null, "", `?plano=${plan}`);
  }
  $("#planSwitch").addEventListener("click", (e) => { const b = e.target.closest("[data-plan]"); if (b) { plan = b.dataset.plan; drawSummary(); } });

  // ---------------- máscaras ----------------
  const mask = (el, fn) => el.addEventListener("input", () => { const pos = el.value.length; el.value = fn(el.value); if (el.value.length >= pos) el.setSelectionRange(el.value.length, el.value.length); });
  mask($("#fPhone"), (v) => { const d = digits(v).slice(0, 11); return d.length > 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d; });
  mask($("#fDoc"), (v) => {
    const d = digits(v).slice(0, 14);
    if (d.length <= 11) return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    return d.replace(/(\d{2})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1/$2").replace(/(\d{4})(\d{1,2})$/, "$1-$2");
  });
  mask($("#fCep"), (v) => { const d = digits(v).slice(0, 8); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; });
  mask($("#cNumber"), (v) => digits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 "));
  mask($("#cExp"), (v) => { const d = digits(v).slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; });
  mask($("#cCvv"), (v) => digits(v).slice(0, 4));

  $("#fUf").innerHTML += UFS.map((u) => `<option>${u}</option>`).join("");
  $("#fUf").addEventListener("change", (e) => { if (REGION[e.target.value]) $("#fRegion").value = REGION[e.target.value]; });

  // ---------------- CEP (preenche endereço) ----------------
  $("#fCep").addEventListener("input", async (e) => {
    const cep = digits(e.target.value);
    const hint = $("#cepHint");
    if (cep.length !== 8) { hint.textContent = ""; return; }
    hint.textContent = "Buscando endereço…";
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) throw new Error();
      $("#fStreet").value = d.logradouro || $("#fStreet").value;
      $("#fDistrict").value = d.bairro || $("#fDistrict").value;
      $("#fCity").value = d.localidade || $("#fCity").value;
      if (d.uf) { $("#fUf").value = d.uf; $("#fRegion").value = REGION[d.uf] || ""; }
      hint.textContent = "✓ Endereço encontrado";
      $("#fNumber").focus();
    } catch (err) { hint.textContent = "Preencha o endereço manualmente"; }
  });

  // ---------------- cartão (só visual; nada é guardado) ----------------
  function brandOf(n) {
    if (/^4/.test(n)) return "VISA";
    if (/^(5[1-5]|2[2-7])/.test(n)) return "MASTERCARD";
    if (/^3[47]/.test(n)) return "AMEX";
    if (/^(4011|4312|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(n)) return "ELO";
    if (/^(606282|3841)/.test(n)) return "HIPERCARD";
    return "";
  }
  function luhn(n) { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return s % 10 === 0; }
  function drawCard() {
    const n = digits($("#cNumber").value);
    const b = brandOf(n);
    $("#cpBrand").textContent = b;
    $("#cardPreview").dataset.brand = b.toLowerCase();
    $("#cpNumber").textContent = (n.padEnd(16, "•").match(/.{1,4}/g) || []).join(" ");
    $("#cpName").textContent = ($("#cName").value || "NOME NO CARTÃO").toUpperCase().slice(0, 26);
    $("#cpExp").textContent = $("#cExp").value || "MM/AA";
    const err = $("#cNumber").closest(".f").querySelector(".err");
    err.textContent = n.length >= 13 && !luhn(n) ? "Número de cartão inválido" : "";
  }
  ["#cNumber", "#cName", "#cExp"].forEach((s) => $(s)?.addEventListener("input", drawCard));
  $("#cCvv").addEventListener("focus", () => $("#cardPreview").classList.add("flip"));
  $("#cCvv").addEventListener("blur", () => $("#cardPreview").classList.remove("flip"));
  $("#cardType").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (!b) return; cardType = b.dataset.v; $$("#cardType button").forEach((x) => x.classList.toggle("on", x === b)); drawSummary(); });
  $$(".pay-tabs button").forEach((b) => b.addEventListener("click", () => {
    payMethod = b.dataset.pay;
    $$(".pay-tabs button").forEach((x) => x.classList.toggle("on", x === b));
    $$(".pay-panel").forEach((p) => { p.hidden = p.dataset.panel !== payMethod; });
    drawSummary();
  }));

  // ---------------- senha ----------------
  $$("[data-eye]").forEach((b) => b.addEventListener("click", () => { const i = $("#" + b.dataset.eye); i.type = i.type === "password" ? "text" : "password"; }));
  $("#fPass").addEventListener("input", (e) => {
    const p = e.target.value;
    const s = (p.length >= 6) + (p.length >= 10) + (/[A-Z]/.test(p) && /[a-z]/.test(p)) + /\d/.test(p) + /[^A-Za-z0-9]/.test(p);
    const el = $(".strength i");
    el.style.width = p ? `${Math.max(15, s * 20)}%` : "0";
    el.style.background = ["#c0533a", "#c0533a", "#d08a2f", "#b7a12f", "#0e8bb6", "#0b6d91"][s];
  });

  // ---------------- conta (mesmo formato do login do sistema) ----------------
  async function hashPassword(password, salt) {
    const text = `${salt}:${password}`;
    if (window.crypto?.subtle) {
      let buf = new TextEncoder().encode(text);
      for (let i = 0; i < 1000; i++) buf = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
      return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let r = 0; r < 500; r++) for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i) + r;
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    return "f" + (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }
  const newSalt = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, "0")).join(""); };
  function users() {
    const d = store.get(AUTH_KEY);
    if (!d) return [];
    if (!d.users && d.email) return [{ id: "u" + Date.now().toString(36), email: d.email, name: d.name, salt: d.salt, hash: d.hash, role: "admin", createdAt: d.createdAt }];
    return d.users || [];
  }
  const hideEmail = (e) => e.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + "•".repeat(Math.min(6, b.length)) + c);

  // ---------------- enviar ----------------
  function fieldErr(id, msg) { const f = $(id).closest(".f"); f.classList.toggle("bad", !!msg); f.querySelector(".err").textContent = msg || ""; }
  $$(".f input").forEach((i) => i.addEventListener("input", () => { const f = i.closest(".f"); if (f.classList.contains("bad")) { f.classList.remove("bad"); const e = f.querySelector(".err"); if (e) e.textContent = ""; } }));

  $("#coForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#formError").textContent = "";
    const email = $("#fEmail").value.trim().toLowerCase();
    const pass = $("#fPass").value;
    let ok = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fieldErr("#fEmail", "Digite um e-mail válido"); ok = false; } else fieldErr("#fEmail", "");
    if (pass.length < 6) { fieldErr("#fPass", "A senha precisa ter pelo menos 6 caracteres"); ok = false; } else fieldErr("#fPass", "");
    if (pass !== $("#fPass2").value) { fieldErr("#fPass2", "As senhas não conferem"); ok = false; } else fieldErr("#fPass2", "");
    const doc = digits($("#fDoc").value);
    if (doc && doc.length !== 11 && doc.length !== 14) { fieldErr("#fDoc", "CPF tem 11 números e CNPJ tem 14"); ok = false; } else fieldErr("#fDoc", "");
    if (!TEST_MODE && payMethod === "cartao") { /* em produção: validar cartão no ambiente da empresa de pagamento */ }
    if (plan === "anual" && !$("#fAgreeAnnual").checked) { $("#formError").textContent = "Para o plano anual, confirme que leu o aviso de não reembolso."; ok = false; }
    if (!$("#fTerms").checked) { $("#formError").textContent = "É preciso concordar com os termos de uso."; ok = false; }
    if (!ok) { $(".f.bad input, #fAgreeAnnual:not(:checked)")?.focus(); $("#coForm").classList.remove("shake"); void $("#coForm").offsetWidth; $("#coForm").classList.add("shake"); return; }

    const btn = $("#coSubmit");
    btn.classList.add("loading"); btn.disabled = true;
    if (!TEST_MODE) {
      try { await realSubmit(email, pass); } catch (err) { $("#formError").textContent = err.message; }
      btn.classList.remove("loading"); btn.disabled = false;
      ["#cNumber", "#cName", "#cExp", "#cCvv"].forEach((s) => { const el = $(s); if (el) el.value = ""; });
      return;
    }
    try {
      const list = users();
      let user = list.find((u) => u.email === email);
      if (user) {
        // e-mail já cadastrado neste aparelho: entra com a senha
        if ((await hashPassword(pass, user.salt)) !== user.hash) throw new Error("Este e-mail já tem conta. A senha não confere — use a senha cadastrada ou entre em “Já tenho conta”.");
      } else if (list.length) {
        throw new Error(`Este aparelho já tem uma conta LUMA (${hideEmail(list[0].email)}). Entre com ela em “Já tenho conta”, ou peça à administração para criar seu acesso em Usuários.`);
      } else {
        const salt = newSalt();
        user = { id: "u" + Date.now().toString(36), email, name: $("#fName").value.trim(), salt, hash: await hashPassword(pass, salt), role: "admin", createdAt: new Date().toISOString() };
        if (!store.set(AUTH_KEY, { users: [user] })) throw new Error("O navegador não permitiu salvar a conta (modo anônimo?).");
      }

      // dados do salão e da assinatura (o cartão NÃO é guardado)
      const data = store.get(DATA_KEY) || {};
      data.settings = { ...(data.settings || {}) };
      const salon = $("#fSalon").value.trim();
      if (salon) data.settings.salonName = salon;
      if ($("#fPhone").value) data.settings.phone = $("#fPhone").value;
      const start = new Date();
      const next = new Date(start); next.setMonth(next.getMonth() + PLANS[plan].months);
      const brand = brandOf(digits($("#cNumber").value));
      data.subscription = {
        plan, planName: PLANS[plan].name, price: PLANS[plan].price, cycle: PLANS[plan].cycle,
        status: TEST_MODE ? "teste" : "ativa", startedAt: start.toISOString(), nextBilling: next.toISOString(),
        noRefund: plan === "anual", agreedNoRefundAt: plan === "anual" ? start.toISOString() : null,
        payment: { method: payMethod, cardType: payMethod === "cartao" ? cardType : "", brand: payMethod === "cartao" ? brand : "", installments: plan === "anual" && payMethod === "cartao" && cardType === "credito" ? Number($("#cInstall").value) || 1 : 1 },
        billing: {
          name: $("#fName").value.trim(), email, phone: $("#fPhone").value, document: $("#fDoc").value,
          address: { cep: $("#fCep").value, street: $("#fStreet").value.trim(), number: $("#fNumber").value.trim(), complement: $("#fComp").value.trim(), district: $("#fDistrict").value.trim(), city: $("#fCity").value.trim(), uf: $("#fUf").value, region: $("#fRegion").value },
        },
        salon: { team: $("#fTeam").value, source: $("#fSource").value },
      };
      store.set(DATA_KEY, data);

      // apaga os campos do cartão da tela
      ["#cNumber", "#cName", "#cExp", "#cCvv"].forEach((s) => { $(s).value = ""; });

      // entra direto (lembrar por 30 dias)
      const s = { userId: user.id, at: Date.now() };
      store.set(SESSION_KEY, s, sessionStorage);
      store.set(SESSION_KEY, { ...s, exp: Date.now() + 30 * 864e5 });

      $("#doneText").textContent = `${PLANS[plan].name} ${TEST_MODE ? "(modo de teste)" : ""} · entrando no LUMA…`;
      $("#coDone").hidden = false;
      setTimeout(() => { location.href = "app.html"; }, 1400);
    } catch (err) {
      $("#formError").textContent = err.message;
      btn.classList.remove("loading"); btn.disabled = false;
    }
  });

  // ---------------- modo real: Mercado Pago ----------------
  if (!TEST_MODE) {
    $(".test-banner")?.remove();
    $(".sum-test")?.remove();
    $(".pay-tabs").hidden = true;
    $$(".pay-panel").forEach((p) => { p.hidden = true; p.dataset.panel = "off"; });
    $(".pay-tabs").insertAdjacentHTML("afterend", `<div class="mp-box">
      <div class="mp-logo" aria-hidden="true">🔒</div>
      <div><b>Pagamento seguro pelo Mercado Pago</b>
        <p>Depois de criar a conta, você vai para o Mercado Pago para cadastrar o cartão de crédito. O LUMA não vê nem guarda os dados do cartão. A cobrança se repete sozinha: todo mês no plano mensal, todo ano no anual.</p></div>
    </div>
    <div class="co-grid"><label class="f full"><span>E-mail da sua conta do Mercado Pago</span><input type="email" id="fMpEmail" placeholder="Se for o mesmo do login, pode deixar vazio" autocomplete="email" /><small class="err"></small></label></div>
    <p class="secure">O Mercado Pago recusa o pagamento se o e-mail informado for diferente do e-mail da conta que paga.</p>`);
    $("#coSubmit .lbl").textContent = "Criar conta e ir para o pagamento";
    $(".co-foot").textContent = "🔒 Pagamento processado pelo Mercado Pago";
  }

  async function realSubmit(email, pass) {
    const name = $("#fName").value.trim();
    const salon = $("#fSalon").value.trim();
    const payer = ($("#fMpEmail").value.trim() || email).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer)) { fieldErr("#fMpEmail", "E-mail inválido"); throw new Error("Confira o e-mail do Mercado Pago."); }
    const billing = {
      phone: $("#fPhone").value, document: $("#fDoc").value,
      address: { cep: $("#fCep").value, street: $("#fStreet").value.trim(), number: $("#fNumber").value.trim(), complement: $("#fComp").value.trim(), district: $("#fDistrict").value.trim(), city: $("#fCity").value.trim(), uf: $("#fUf").value },
      team: $("#fTeam").value, source: $("#fSource").value,
      agreedNoRefundAt: plan === "anual" ? new Date().toISOString() : null,
    };
    const appUrl = new URL("app.html", location.href).href;
    let { data, error } = await SB.auth.signUp({ email, password: pass, options: { data: { name, salon_name: salon, plan, billing }, emailRedirectTo: appUrl } });
    if (error && /already|registered|exists/i.test(error.message)) {
      ({ data, error } = await SB.auth.signInWithPassword({ email, password: pass }));
      if (error) throw new Error("Este e-mail já tem conta LUMA. Entre em “Já tenho conta” (ou use “Esqueci a senha” lá).");
    } else if (error) throw new Error(/password/i.test(error.message) ? "Escolha uma senha mais forte." : error.message);

    if (!data.session) {
      // o Supabase pede confirmação do e-mail antes do primeiro login
      $("#doneTitle").textContent = "Confirme seu e-mail 📩";
      $("#doneText").innerHTML = `Enviamos um link para <b>${email.replace(/[<>&"]/g, "")}</b>. Abra o link para ativar a conta e depois entre no LUMA para concluir o pagamento.`;
      $("#coDone").hidden = false;
      return;
    }
    const { error: e2 } = await SB.rpc("create_salon", { p_salon_name: salon, p_user_name: name });
    if (e2) throw new Error("Não foi possível criar o salão: " + e2.message);
    const { data: r, error: e3 } = await SB.functions.invoke("assinatura", { body: { action: "criar", plan, payer_email: payer } });
    let msg = e3?.message || r?.error;
    if (e3) { try { const j = await e3.context?.json?.(); if (j?.error) msg = j.error; } catch (x) { /* ignora */ } }
    if (msg || !r?.init_point) throw new Error("A conta foi criada, mas o pagamento não abriu: " + (msg || "sem link") + ". Entre no LUMA para tentar de novo.");
    $("#doneTitle").textContent = "Conta criada! 🌸";
    $("#doneText").textContent = "Abrindo o Mercado Pago para o pagamento…";
    $("#coDone").hidden = false;
    location.href = r.init_point;
  }

  drawSummary();
  drawCard();
})();
