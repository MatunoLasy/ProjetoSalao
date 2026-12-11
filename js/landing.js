/* =========================================================
   Site de apresentação · animações ligadas à rolagem
   ========================================================= */

// Links de pagamento (Mercado Pago, Stripe, PagSeguro…). Enquanto estiverem
// vazios, os botões "Assinar" levam para a página de assinatura (assinar.html).
const CHECKOUT_MENSAL = ""; // plano mensal: R$ 199,99/mês
const CHECKOUT_ANUAL = "";  // plano anual: R$ 1.920/ano (sem reembolso em caso de desistência)

// Número do WhatsApp do botão flutuante (DDD + número, só dígitos). Ex.: "11987654321".
// Vazio = o botão fica escondido.
const WHATSAPP_NUMERO = "";
const WHATSAPP_MENSAGEM = "Olá! Vi o site do LUMA e quero saber mais sobre o sistema.";

// Depoimentos de clientes REAIS (com autorização delas). Enquanto a lista estiver vazia,
// o site mostra um convite no lugar. Formato:
// { nome: "Ana Souza", salao: "Studio Ana · Campinas/SP", texto: "…", foto: "assets/ana.jpg", nota: 5 }
const DEPOIMENTOS = [];

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  $("#year").textContent = new Date().getFullYear();
  if (CHECKOUT_MENSAL) $("#subscribeMonthly").href = CHECKOUT_MENSAL;
  if (CHECKOUT_ANUAL) $("#subscribeAnnual").href = CHECKOUT_ANUAL;
  // o aviso de não reembolso do plano anual é aceito na página de assinatura

  // ---------------- Mock do app no notebook ----------------
  const pros = ["Ana", "Bruna", "Carla", "Diego", "Elisa"];
  const appts = [
    [1, 2, 3, "Mariana", "Coloração", "done"], [2, 1, 2, "Júlia", "Corte", "blue"], [2, 4, 2, "Fernanda", "Escova", ""],
    [3, 3, 2, "Paula", "Manicure", "done"], [4, 6, 2, "Renata", "Pé e mão", ""], [5, 2, 2, "Larissa", "Sobrancelha", "blue"],
    [1, 7, 2, "Camila", "Hidratação", ""], [3, 6, 2, "Almoço", "", "block"], [5, 5, 3, "Beatriz", "Maquiagem", ""], [4, 1, 2, "Sofia", "Pedicure", "done"],
  ];
  let grid = `<div class="mk-h">Hora</div>${pros.map((p) => `<div class="mk-h">${p}</div>`).join("")}`;
  for (let r = 0; r < 10; r++) {
    grid += `<div class="mk-t" style="grid-row:${r + 2};grid-column:1">${String(8 + Math.floor(r / 1)).padStart(2, "0")}:00</div>`;
    for (let c = 0; c < 5; c++) grid += `<div class="mk-c" style="grid-row:${r + 2};grid-column:${c + 2}"></div>`;
  }
  appts.forEach(([col, row, span, name, svc, cls]) => {
    grid += `<div class="mk-ap ${cls}" style="grid-column:${col + 1};grid-row:${row + 1} / span ${span}"><b>${cls === "block" ? "🔒 " + name : name}</b>${svc ? `<small>${svc}</small>` : ""}</div>`;
  });
  $("#laptopMock").innerHTML = `
    <div class="mk-side"><div class="mk-brand">LUMA</div>
      ${["📅 Agenda", "⏳ Espera", "🧾 Comandas", "🪙 Caixa", "👩 Clientes", "💬 WhatsApp", "💰 Financeiro", "💚 Comissões", "📦 Estoque"].map((x, i) => `<div class="mk-item ${i ? "" : "on"}">${x}</div>`).join("")}</div>
    <div class="mk-main">
      <div class="mk-top"><b>Agenda</b><span class="mk-btn">+ Novo agendamento</span></div>
      <div class="mk-chips"><span>Atendimentos <b>9</b></span><span>Concluídos <b>3</b></span><span>Previsto <b>R$ 1.240</b></span></div>
      <div class="mk-grid">${grid}<div class="mk-now"></div></div>
    </div>`;

  // ---------------- Telas do celular ----------------
  const screens = [
    `<div class="s-title">Agenda <small>qui, 4 dez</small></div>
     <div class="s-agenda">
       <div class="h">⏱</div><div class="h">ANA</div><div class="h">BRUNA</div>
       ${Array.from({ length: 9 }, (_, r) => `<div class="t" style="grid-row:${r + 2};grid-column:1">${9 + r}h</div><div class="c" style="grid-row:${r + 2};grid-column:2"></div><div class="c" style="grid-row:${r + 2};grid-column:3"></div>`).join("")}
       <div class="s-ap done" style="grid-column:2;grid-row:2 / span 2"><b>Mariana</b>Coloração</div>
       <div class="s-ap blue" style="grid-column:3;grid-row:3 / span 2"><b>Júlia</b>Corte ✓</div>
       <div class="s-ap" style="grid-column:2;grid-row:5 / span 2"><b>Fernanda</b>Escova ↻</div>
       <div class="s-ap" style="grid-column:3;grid-row:7 / span 3"><b>Beatriz</b>Mechas</div>
       <div class="s-ap blue" style="grid-column:2;grid-row:8 / span 2"><b>Paula</b>Manicure</div>
     </div>`,
    `<div class="s-title">Comanda #128 <span class="pill amber">Aberta</span></div>
     <div class="s-card"><div class="s-row"><b>Mariana Souza</b><span class="pill">🌿 240 pts</span></div><span class="s-muted">Cliente desde 2024</span></div>
     <div class="s-card s-items">
       <div class="s-row"><span>✂️ Coloração<br><span class="s-muted">Ana</span></span><b>R$ 180</b></div>
       <div class="s-row"><span>💨 Escova<br><span class="s-muted">Ana + Bruna</span></span><b>R$ 60</b></div>
       <div class="s-row"><span>🧴 Óleo capilar<br><span class="s-muted">produto</span></span><b>R$ 45</b></div>
     </div>
     <div class="s-card"><div class="s-row"><span class="s-muted">Total</span><span class="s-total">R$ 285</span></div>
       <div class="s-pays"><span>Pix R$ 200</span><span>Dinheiro R$ 100</span><span>Troco R$ 15</span></div></div>
     <div class="s-btn">Fechar comanda</div>`,
    `<div class="s-title">Lembretes <small>amanhã · 6</small></div>
     <div class="s-chat">
       <div class="s-chat-head"><i>MS</i><span>Mariana Souza</span></div>
       <div class="bubble me">Olá, Mariana! 🌿 Passando para lembrar do seu horário amanhã às 09:00 — Coloração com Ana. Podemos confirmar?</div>
       <div class="bubble her">Confirmadíssimo! Até amanhã 💚</div>
       <div class="bubble me">Perfeito! Te esperamos ✨</div>
     </div>
     <div class="s-card s-row"><span>🎂 3 aniversariantes</span><span class="pill">enviar</span></div>`,
    `<div class="s-title">Financeiro <small>dezembro</small></div>
     <div class="s-stats">
       <div class="s-stat"><small>Recebido</small><b>R$ 18.420</b></div>
       <div class="s-stat"><small>Pago</small><b style="color:#c0533a">R$ 7.130</b></div>
       <div class="s-stat"><small>Comissões</small><b>R$ 4.980</b></div>
       <div class="s-stat"><small>Lucro</small><b>R$ 6.310</b></div>
     </div>
     <div class="s-card"><span class="s-muted">Faturamento por dia</span>
       <div class="s-bars">${[40, 62, 55, 80, 70, 95, 30, 58, 74, 66, 88, 100].map((h) => `<i style="--h:${h}%"></i>`).join("")}</div></div>
     <div class="s-card s-row"><span>💚 Ana · 38 itens</span><b>R$ 1.620</b></div>`,
    `<div class="s-title">Estoque <span class="pill red">2 baixos</span></div>
     <div class="s-card"><div class="s-row"><b>Shampoo 1L</b><span class="s-muted">≈ 2.340 ml</span></div><div class="s-lvl"><i style="--w:62%"></i></div><span class="s-muted">−30 ml a cada escova</span></div>
     <div class="s-card"><div class="s-row"><b>Tinta 7.0</b><span class="pill red">baixo</span></div><div class="s-lvl low"><i style="--w:14%"></i></div></div>
     <div class="s-card"><div class="s-row"><b>Esmalte nude</b><span class="s-muted">12 un</span></div><div class="s-lvl"><i style="--w:80%"></i></div></div>
     <div class="s-card"><div class="s-row"><b>🎁 Pacote 4 escovas</b><span class="pill">Júlia</span></div>
       <div class="s-sessions"><i class="used">✓</i><i class="used">✓</i><i></i><i></i></div></div>`,
  ];
  $("#phoneScreens").innerHTML = screens.map((s, i) => `<div class="screen ${i ? "" : "active"}">${s}</div>`).join("");
  $("#phoneDots").innerHTML = screens.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("");

  // ---------------- Faixa ----------------
  const words = ["Agenda", "Comandas", "Caixa", "Clientes", "WhatsApp", "Comissões", "Financeiro", "Estoque", "Pacotes", "Kash Back", "Relatórios", "Lista de espera", "Usuários"];
  $("#ticker").innerHTML = [...words, ...words, ...words].map((w) => `<span>${w}</span>`).join("");

  // ---------------- Cartões horizontais ----------------
  const cards = [
    ["📅", "Agenda em grade", "Uma coluna por profissional, a hora atual marcada e encaixes com um clique."],
    ["↻", "Recorrência", "Clientes fixas marcadas toda semana, a cada 15 dias ou todo mês."],
    ["🔒", "Bloqueios", "Almoço, folga, curso e férias direto na agenda."],
    ["⏳", "Lista de espera", "Quem quer um horário cheio fica na fila e é avisada quando abrir vaga."],
    ["🧾", "Comandas", "Serviços, produtos e pacotes com desconto, troco, fiado e crédito."],
    ["🪙", "Caixa", "Abertura, sangria, suprimento e fechamento com conferência."],
    ["💚", "Comissões", "Por profissional, serviço e produto, com serviço dividido e taxa do cartão."],
    ["💰", "Financeiro", "Contas a pagar e a receber, despesas mensais e fluxo de caixa."],
    ["📦", "Estoque fracionado", "O serviço consome o produto e o estoque baixa sozinho."],
    ["🎁", "Pacotes", "Venda pacotes de sessões com validade e acompanhe o uso."],
    ["🪙", "Kash Back", "Cada real pago vira ponto para trocar por serviços do salão."],
    ["💬", "WhatsApp", "Confirmação, aniversário e retorno de clientes com mensagens prontas."],
    ["📊", "Relatórios", "Faturamento por dia, por profissional e serviço, e lucro do mês."],
    ["👥", "Equipe", "Acessos de administração, recepção e profissional."],
  ];
  $("#hTrack").innerHTML = cards.map(([i, t, d], n) => `<article class="hcard"><span class="hc-n">${String(n + 1).padStart(2, "0")}</span><span class="hc-ico">${i}</span><h3>${t}</h3><p>${d}</p></article>`).join("");

  // ---------------- Plantas ----------------
  Plants.buildScene($("#heroScene"), $("#heroParticles"));
  Plants.buildScene($("#finalScene"), null, {
    plants: [
      { t: "palm", x: 4, y: 108, w: 52, r: 30, L: 0 }, { t: "palm", x: 96, y: 108, w: 52, r: -30, L: 0, f: 1 },
      { t: "monstera", x: 14, y: 110, w: 38, r: 14, L: 1 }, { t: "monstera", x: 86, y: 110, w: 36, r: -18, L: 1, f: 1 },
      { t: "fern", x: 28, y: 108, w: 34, r: -4, L: 1 }, { t: "fern", x: 72, y: 108, w: 34, r: 6, L: 1, f: 1 },
      { t: "flowers", x: 40, y: 106, w: 20, r: 6, L: 2 }, { t: "flowers", x: 60, y: 106, w: 20, r: -8, L: 2, f: 1 },
      { t: "leaf", x: 0, y: 104, w: 26, r: 40, L: 2 }, { t: "leaf", x: 100, y: 104, w: 26, r: -40, L: 2, f: 1 },
      { t: "vine", x: 22, y: -2, w: 20, r: 180, L: 1 }, { t: "vine", x: 78, y: -2, w: 24, r: 180, L: 1 },
    ],
  });

  // ---------------- Revelar ao aparecer ----------------
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
  $$("[data-reveal]").forEach((el) => io.observe(el));

  // ---------------- Motor de rolagem ----------------
  const nav = $("#nav");
  const hero = $(".hero");
  const story = $("#recursos");
  const steps = $$(".step");
  const phoneBox = $(".story-device");
  const hs = $("#tudo"), track = $("#hTrack");
  const tracked = $$("[data-scroll]");
  const sections = $$("main section[id]");
  let lastY = scrollY, velocity = 0, tickerX = 0, activeStep = -1;

  function progressOf(el, mode) {
    const r = el.getBoundingClientRect();
    if (mode === "sticky") return clamp(-r.top / Math.max(1, r.height - innerHeight));
    return clamp((innerHeight - r.top) / (innerHeight + r.height));
  }

  function update() {
    const y = scrollY;
    tracked.forEach((el) => {
      const p = progressOf(el, el.dataset.scroll);
      el.style.setProperty("--p", p.toFixed(4));
      el.style.setProperty("--pe", ease(p).toFixed(4));
    });
    document.documentElement.style.setProperty("--sp", (y / Math.max(1, document.documentElement.scrollHeight - innerHeight)).toFixed(4));
    nav.classList.toggle("solid", y > hero.offsetHeight - innerHeight * 0.6);

    // passos da história: o que estiver mais perto do centro da tela
    let best = 0, bestD = Infinity;
    // no celular o aparelho fica fixo no topo: a referência é o centro do espaço livre abaixo dele
    const ref = innerWidth <= 980 ? (phoneBox.getBoundingClientRect().bottom + innerHeight) / 2 : innerHeight / 2;
    steps.forEach((s, i) => { const r = s.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - ref); if (d < bestD) { bestD = d; best = i; } });
    if (best !== activeStep) {
      activeStep = best;
      steps.forEach((s, i) => s.classList.toggle("active", i === best));
      $$(".screen").forEach((s, i) => s.classList.toggle("active", i === best));
      $$("#phoneDots i").forEach((d, i) => d.classList.toggle("on", i === best));
    }

    // trilho horizontal
    const hp = progressOf(hs, "sticky");
    const max = track.scrollWidth - innerWidth;
    track.style.transform = `translateX(${(-hp * Math.max(0, max)).toFixed(1)}px)`;
    $$(".hcard", track).forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const d = (r.left + r.width / 2 - innerWidth / 2) / innerWidth;
      c.style.setProperty("--lift", (Math.abs(d) * 40).toFixed(1));
      c.style.setProperty("--tilt", (d * 6).toFixed(2));
    });

    // link ativo no menu
    let current = "";
    sections.forEach((s) => { if (s.getBoundingClientRect().top < innerHeight * 0.4) current = s.id; });
    $$(".nav-links a").forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + current));

    velocity = velocity * 0.85 + (y - lastY) * 0.15;
    lastY = y;
  }

  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; update(); }); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  update();

  // faixa contínua, acelera com a velocidade da rolagem
  const ticker = $("#ticker");
  function loop() {
    if (!reduced) {
      tickerX -= 0.6 + Math.min(18, Math.abs(velocity) * 0.25);
      const third = ticker.scrollWidth / 3;
      if (-tickerX > third) tickerX += third;
      ticker.style.transform = `translateX(${tickerX.toFixed(1)}px) skewX(${clamp(-velocity * 0.15, -12, 12).toFixed(2)}deg)`;
      velocity *= 0.95;
    }
    requestAnimationFrame(loop);
  }
  loop();

  // ---------------- Interações com o mouse ----------------
  const heroSticky = $(".hero-sticky");
  heroSticky.addEventListener("mousemove", (e) => {
    const sp = $("#spotlight");
    sp.style.setProperty("--mx", e.clientX + "px");
    sp.style.setProperty("--my", e.clientY + "px");
    const mx = e.clientX / innerWidth - 0.5, my = e.clientY / innerHeight - 0.5;
    $$(".hero-scene .layer").forEach((l, i) => { l.style.translate = `${(-mx * (i + 1) * 12).toFixed(1)}px ${(-my * (i + 1) * 10).toFixed(1)}px`; });
  });

  $$(".plan").forEach((plan) => {
    plan.addEventListener("mousemove", (e) => {
      const r = plan.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      plan.style.transform = `rotateY(${(x * 8).toFixed(2)}deg) rotateX(${(-y * 8).toFixed(2)}deg) translateZ(0)`;
    });
    plan.addEventListener("mouseleave", () => { plan.style.transform = ""; });
  });

  // ---------------- Menu (celular) ----------------
  $("#burger").addEventListener("click", (e) => { e.currentTarget.classList.toggle("open"); $("#navLinks").classList.toggle("open"); });
  $$(".nav-links a").forEach((a) => a.addEventListener("click", () => { $("#burger").classList.remove("open"); $("#navLinks").classList.remove("open"); }));

  // ---------- WhatsApp flutuante ----------
  const wa = document.getElementById("waFloat");
  const waNum = WHATSAPP_NUMERO.replace(/\D/g, "");
  if (wa && waNum.length >= 10) {
    wa.href = `https://wa.me/${waNum.startsWith("55") ? waNum : "55" + waNum}?text=${encodeURIComponent(WHATSAPP_MENSAGEM)}`;
    wa.hidden = false;
  }

  // ---------- Depoimentos ----------
  const revGrid = document.getElementById("reviewsGrid");
  if (revGrid) {
    const e = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const safeSrc = (u) => (/^(assets\/[\w./-]+|https:\/\/[^\s"'<>]+)$/.test(u || "") ? u : "");
    if (DEPOIMENTOS.length) {
      revGrid.innerHTML = DEPOIMENTOS.map((d, i) => {
        const foto = safeSrc(d.foto);
        const ini = e((d.nome || "?").trim().charAt(0).toUpperCase());
        return `<figure class="review" data-reveal style="--d:${i * 0.08}s">
          <div class="review-stars" aria-label="${Number(d.nota) || 5} de 5 estrelas">${"★".repeat(Math.max(1, Math.min(5, Number(d.nota) || 5)))}</div>
          <blockquote>“${e(d.texto)}”</blockquote>
          <figcaption>${foto ? `<img src="${e(foto)}" alt="" loading="lazy">` : `<span class="review-ini">${ini}</span>`}<span><b>${e(d.nome)}</b><small>${e(d.salao)}</small></span></figcaption>
        </figure>`;
      }).join("");
    } else {
      revGrid.innerHTML = `<div class="review-invite" data-reveal>
        <span class="review-invite-icon" aria-hidden="true">🌱</span>
        <h3>O seu salão pode ser o primeiro daqui</h3>
        <p>Estamos começando agora e queremos crescer junto com quem usa. Teste a demonstração, assine e conte para a gente como o LUMA mudou a rotina do seu salão.</p>
        <div class="trailer-actions"><a href="app.html?demo" class="btn">▶ Testar a demonstração</a><a href="#planos" class="btn btn-outline">Ver planos</a></div>
      </div>`;
    }
    revGrid.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
  }

  // ---------- Trailer: toca só quando aparece na tela ----------
  const vid = document.getElementById("trailerVideo");
  const tog = document.getElementById("trailerToggle");
  if (vid) {
    let userPaused = false;
    const setBtn = () => { tog.textContent = vid.paused ? "▶" : "❚❚"; tog.setAttribute("aria-label", vid.paused ? "Tocar o vídeo" : "Pausar o vídeo"); };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !userPaused && !reduce) vid.play().catch(setBtn); else vid.pause();
    }, { threshold: 0.35 }).observe(vid);
    vid.addEventListener("play", setBtn); vid.addEventListener("pause", setBtn);
    tog.addEventListener("click", () => { if (vid.paused) { userPaused = false; vid.play().catch(setBtn); } else { userPaused = true; vid.pause(); } });
    setBtn();
  }
})();
