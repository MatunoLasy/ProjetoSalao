/* =========================================================
   HOJE (resumo do dia) · VENDA RÁPIDA NO BALCÃO
   ========================================================= */

// ---------------- Venda rápida ----------------
function openQuickSale(pre = {}) {
  if (!canView("comandas")) return toast("Sem permissão para vender");
  const cart = [];
  const cartHTML = () => {
    if (!cart.length) return `<div class="qs-empty">Busque um produto acima para começar.</div>`;
    return cart.map((it, k) => {
      const p = productById(it.id);
      const over = p && it.qty > Number(p.qty);
      return `<div class="qs-row ${over ? "over" : ""}">
        ${thumbHTML(p || {}, "🧴", "thumb thumb-sm")}
        <span class="qs-name"><b>${esc(it.name)}</b><small>${over ? `Só ${num(p.qty, 3)} em estoque` : `${money(it.price)} cada · ${num(p?.qty ?? 0, 3)} em estoque`}</small></span>
        <span class="qs-qty"><button type="button" data-qs-minus="${k}" aria-label="Diminuir">−</button><b>${it.qty}</b><button type="button" data-qs-plus="${k}" aria-label="Aumentar">+</button></span>
        <span class="qs-sub">${money(it.qty * it.price)}</span>
        <button type="button" class="icon-btn qs-del" data-qs-del="${k}" aria-label="Remover"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>`;
    }).join("");
  };
  const total = () => round2(sum(cart, (i) => i.qty * i.price));
  const draw = () => {
    $("#qsCart").innerHTML = cartHTML();
    $("#qsTotal").textContent = money(total());
  };
  const add = (p) => {
    const ex = cart.find((i) => i.id === p.id);
    if (ex) ex.qty++; else cart.push({ id: p.id, name: p.name, price: Number(p.price) || 0, qty: 1 });
    draw();
  };

  openForm({
    title: "Venda rápida 🛍️",
    wide: true,
    values: { client: pre.client || "", method: "Pix", proId: "" },
    fields: [
      { type: "html", html: `<div class="qs">
        <div class="qp cmd-quick">${searchIcon}<input type="search" id="qsSearch" placeholder="Buscar produto para vender… (nome ou categoria)" autocomplete="off" /></div>
        <div class="qs-cart" id="qsCart"></div>
        <div class="qs-total"><span>Total</span><strong id="qsTotal">R$ 0,00</strong></div>
      </div>` },
      { name: "method", label: "Forma de pagamento", type: "select", options: PAYMENTS },
      { name: "proId", label: "Vendido por (comissão de produto)", type: "select", options: () => [{ value: "", label: "Ninguém / balcão" }, ...activePros().map((p) => ({ value: p.id, label: p.name }))] },
      { name: "client", label: "Cliente (opcional)", clientPicker: true, full: true, hint: "Deixe vazio para venda avulsa. Com cliente cadastrada no Kash Back, a compra vira pontos." },
    ],
    saveLabel: "Concluir venda",
    onOpen() {
      const input = $("#qsSearch");
      quickPicker(input, () => S.products.filter((p) => Number(p.price) > 0).map((p) => ({
        label: p.name, extra: `${p.cat || "Produto"} · ${num(p.qty, 3)} em estoque`, price: Number(p.price), thumb: thumbHTML(p, "🧴", "thumb thumb-sm"), ref: p,
      })), (it) => add(it.ref));
      $("#qsCart").addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const k = Number(b.dataset.qsMinus ?? b.dataset.qsPlus ?? b.dataset.qsDel);
        if (b.dataset.qsPlus !== undefined) cart[k].qty++;
        if (b.dataset.qsMinus !== undefined) cart[k].qty > 1 ? cart[k].qty-- : cart.splice(k, 1);
        if (b.dataset.qsDel !== undefined) cart.splice(k, 1);
        draw();
      });
      draw();
      setTimeout(() => input.focus(), 80);
    },
    onSave(v) {
      if (!cart.length) { toast("Adicione pelo menos um produto"); $("#qsSearch").focus(); return false; }
      const cl = v.client ? findOrCreateClient(v.client) : null;
      const c = newComanda(cl?.id);
      c.notes = "Venda rápida (balcão)";
      c.quickSale = true;
      cart.forEach((i) => c.items.push({ id: uid(), kind: "produto", refId: i.id, name: i.name, proId: v.proId || "", proId2: "", qty: i.qty, unitPrice: i.price, discount: 0 }));
      c.payments.push({ method: v.method, value: comandaTotals(c).total });
      const err = closeComanda(c);
      if (err) {
        S.comandas.splice(S.comandas.indexOf(c), 1);
        S.seq.comanda--;
        toast(err);
        return false;
      }
      persist();
      render();
      toast(`Venda de ${money(c.total)} registrada ✓`, { action: "Ver comanda", onAction: () => go("comandas", c.id) });
    },
  });
}

// ---------------- Tela Hoje ----------------
function renderToday(view) {
  const today = todayISO();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const mine = myProId();
  const hour = now.getHours();
  const hello = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const user = currentUser();

  if (canView("comandas")) topAction(`<button class="btn btn-light">🛍️ <span>Venda rápida</span></button>`, () => openQuickSale());
  if (canView("agenda")) topAction(`<button class="btn">${plusIcon}<span>Novo agendamento</span></button>`, () => openAppointment({ date: today }));

  const appts = S.appts.filter((a) => a.date === today && a.type !== "block" && (!mine || a.proId === mine));
  const active = appts.filter((a) => a.status !== "faltou");
  const done = appts.filter((a) => a.status === "concluido");
  const next = active.filter((a) => a.status !== "concluido" && toMin(a.time) + (Number(a.dur) || 0) > nowMin).sort((a, b) => toMin(a.time) - toMin(b.time));
  // já terminaram e ninguém abriu/fechou a comanda nem marcou falta
  const late = active.filter((a) => a.status !== "concluido" && !a.comandaId && toMin(a.time) + (Number(a.dur) || 0) <= nowMin);
  const closedToday = S.comandas.filter((c) => c.status === "fechada" && c.date === today);
  const openCmds = S.comandas.filter((c) => c.status === "aberta");
  const cash = openCash();
  const cashS = cash ? cashSummary(cash) : null;
  const forecast = sum(active, (a) => a.price);

  const bdays = S.clients.filter((c) => c.birth && c.birth.slice(5) === today.slice(5));
  const soon = S.clients.filter((c) => { const d = daysToBirthday(c); return d > 0 && d <= 7; }).sort((a, b) => daysToBirthday(a) - daysToBirthday(b));
  const low = lowStock();
  const bills = S.finance.filter((f) => f.type === "out" && !f.paid && f.due <= addDays(today, 3)).sort((a, b) => a.due.localeCompare(b.due));
  const fiados = S.finance.filter((f) => f.type === "in" && !f.paid && f.due < today);
  const wait = S.waitlist.filter((w) => !w.date || w.date >= today);

  const box = (title, icon, body, link = "", linkLabel = "Ver tudo") => `<div class="card td-box">
    <div class="td-head"><h3><span aria-hidden="true">${icon}</span> ${title}</h3>${link ? `<a class="link" href="#${link}">${linkLabel}</a>` : ""}</div>${body}</div>`;
  const none = (t) => `<p class="td-none">${t}</p>`;

  // próximas clientes
  const nextHTML = next.length ? `<ul class="td-list">${next.slice(0, 8).map((a) => {
    const cl = clientById(a.clientId);
    const isNow = toMin(a.time) <= nowMin;
    return `<li><button type="button" class="td-item" data-appt="${a.id}">
      <span class="td-time ${isNow ? "now" : ""}">${a.time}</span>
      ${avatarHTML(cl || { name: a.client })}
      <span class="td-main"><b>${esc(apptClientName(a))}</b><small>${esc(a.serviceName)} · ${esc(proName(a.proId))}</small></span>
      <span class="pill ${STATUS[a.status]?.pill || ""}">${isNow ? "Em atendimento" : STATUS[a.status]?.label || ""}</span>
    </button></li>`;
  }).join("")}</ul>${next.length > 8 ? `<p class="td-more">+ ${next.length - 8} depois</p>` : ""}`
    : none(appts.length ? "Todos os atendimentos de hoje já passaram. 🌿" : S.settings.closedDays?.includes(now.getDay()) ? "Hoje o salão está fechado." : "Nenhum agendamento para hoje.");

  const cmdHTML = openCmds.length ? `<ul class="td-list">${openCmds.slice(0, 6).map((c) => `<li><a class="td-item" href="#comandas/${c.id}">
      <span class="td-num">#${c.number}</span><span class="td-main"><b>${esc(comandaClientName(c))}</b><small>${c.items.length} ${c.items.length === 1 ? "item" : "itens"}</small></span>
      <strong>${money(comandaTotals(c).total)}</strong></a></li>`).join("")}</ul>` : none("Nenhuma comanda aberta.");

  const bdayHTML = bdays.length || soon.length ? `<ul class="td-list">${[...bdays.map((c) => [c, 0]), ...soon.slice(0, 4).map((c) => [c, daysToBirthday(c)])].map(([c, d]) => `<li><div class="td-item">
      ${avatarHTML(c)}<span class="td-main"><b>${esc(clientDisplayName(c))}</b><small>${d === 0 ? "🎉 É hoje!" : `em ${d} dia${d > 1 ? "s" : ""} · ${fmtBirth(c.birth)}`}</small></span>
      ${c.phone ? `<a class="btn btn-sm ${d === 0 ? "" : "btn-light"}" target="_blank" rel="noopener" href="${waLink(c.phone, fillTemplate(S.settings.templates?.birthday || "Feliz aniversário, {nome}! 🎉", { nome: clientFirstName(c), salao: S.settings.salonName }))}">Parabéns</a>` : ""}
    </div></li>`).join("")}</ul>` : none("Nenhum aniversário nos próximos 7 dias.");

  const alerts = [];
  if (low.length && canView("estoque")) alerts.push(`<li><a class="td-item" href="#estoque"><span class="td-ico warn">📦</span><span class="td-main"><b>${low.length} produto${low.length > 1 ? "s" : ""} com estoque baixo</b><small>${esc(low.slice(0, 3).map((p) => p.name).join(", "))}${low.length > 3 ? "…" : ""}</small></span></a></li>`);
  if (canView("financeiro")) {
    bills.slice(0, 4).forEach((f) => alerts.push(`<li><a class="td-item" href="#financeiro"><span class="td-ico ${f.due < today ? "bad" : "warn"}">🧾</span><span class="td-main"><b>${esc(f.desc)}</b><small>${f.due < today ? "Vencida em " : f.due === today ? "Vence hoje · " : "Vence em "}${f.due === today ? "" : fmtDate(f.due)}</small></span><strong>${money(f.value)}</strong></a></li>`));
    if (fiados.length) alerts.push(`<li><a class="td-item" href="#financeiro"><span class="td-ico bad">💸</span><span class="td-main"><b>${fiados.length} fiado${fiados.length > 1 ? "s" : ""} vencido${fiados.length > 1 ? "s" : ""}</b><small>Total ${money(sum(fiados, (f) => f.value))}</small></span></a></li>`);
  }
  if (wait.length && canView("espera")) alerts.push(`<li><a class="td-item" href="#espera"><span class="td-ico">⏳</span><span class="td-main"><b>${wait.length} na lista de espera</b><small>Avise quando abrir um horário</small></span></a></li>`);
  if (late.length) alerts.unshift(`<li><a class="td-item" href="#agenda"><span class="td-ico bad">⏰</span><span class="td-main"><b>${late.length} atendimento${late.length > 1 ? "s já terminaram" : " já terminou"} sem comanda</b><small>Abra pela agenda para fechar a conta ou marcar falta</small></span></a></li>`);

  // meta do mês
  let goalHTML = "";
  if (canView("metas")) {
    const m = monthOf(today);
    const rev = proRevenue(m);
    const goal = mine ? Number(S.goals.pros[mine]) || 0 : Number(S.goals.salon) || 0;
    const value = mine ? rev.pros[mine] || 0 : rev.salon;
    const pct = goal > 0 ? value / goal : 0;
    goalHTML = box(mine ? "Minha meta do mês" : "Meta do mês", "🎯", goal > 0
      ? `<div class="td-goal">${plantSVG(pct)}<div><div class="goal-nums"><b>${money(value)}</b><span>de ${money(goal)}</span></div>
          <div class="goal-bar"><i style="width:${Math.min(100, pct * 100)}%"></i></div><small class="muted">${pct >= 1 ? "🌸 Meta batida!" : `${Math.round(pct * 100)}% · faltam ${money(goal - value)}`}</small></div></div>`
      : none(`Nenhuma meta definida.${isAdmin() ? ` <a class="link" href="#metas">Definir meta</a>` : ""}`), "metas", "Abrir metas");
  }

  view.innerHTML = `
    <div class="td-hello">
      <div><h2>${hello}, ${esc(String(user.name || "").split(" ")[0] || "equipe")}! 🌿</h2><p class="muted">${fmtLongDate(today)} · ${esc(S.settings.salonName)}</p></div>
      <div class="td-quick">
        ${canView("agenda") ? `<button type="button" class="qa" data-qa="appt"><span>📅</span>Agendar</button>` : ""}
        ${canView("agenda") ? `<button type="button" class="qa" data-qa="encaixe"><span>⚡</span>Encaixe</button>` : ""}
        ${canView("comandas") ? `<button type="button" class="qa" data-qa="cmd"><span>🧾</span>Comanda</button>` : ""}
        ${canView("comandas") ? `<button type="button" class="qa" data-qa="sale"><span>🛍️</span>Venda rápida</button>` : ""}
        ${canView("agenda") ? `<a class="qa" href="#agenda"><span>🗓️</span>Agenda</a>` : ""}
      </div>
    </div>
    <div class="stats">
      <div class="stat"><small>Atendimentos hoje</small><strong>${done.length}<span class="td-of">/${active.length}</span></strong></div>
      <div class="stat"><small>Previsto no dia</small><strong>${money(forecast)}</strong></div>
      ${canView("comandas") ? `<div class="stat pos"><small>Recebido hoje</small><strong>${money(sum(closedToday, (c) => c.total))}</strong></div>` : ""}
      ${canView("caixa") ? `<a class="stat ${cash ? "pos" : "neg"} td-stat-link" href="#caixa"><small>Caixa</small><strong>${cash ? `Aberto · ${money(cashS.expected)}` : "Fechado"}</strong></a>` : ""}
    </div>
    <div class="td-grid">
      <div class="td-col">
        ${box("Próximas clientes", "💇", nextHTML, "agenda", "Abrir agenda")}
        ${canView("comandas") ? box(`Comandas abertas${openCmds.length ? ` (${openCmds.length})` : ""}`, "🧾", cmdHTML, "comandas") : ""}
      </div>
      <div class="td-col">
        ${alerts.length ? box("Atenção", "🔔", `<ul class="td-list">${alerts.join("")}</ul>`) : box("Atenção", "🔔", none("Tudo em dia por aqui. ✨"))}
        ${goalHTML}
        ${canView("clientes") ? box("Aniversários", "🎂", bdayHTML) : ""}
      </div>
    </div>`;

  view.addEventListener("click", (e) => {
    const a = e.target.closest("[data-appt]");
    if (a) return openAppointment(S.appts.find((x) => x.id === a.dataset.appt));
    const q = e.target.closest("[data-qa]")?.dataset.qa;
    if (q === "appt") openAppointment({ date: today });
    if (q === "encaixe") openEncaixe();
    if (q === "cmd") openNewComanda();
    if (q === "sale") openQuickSale();
  });
}
VIEWS.hoje = { title: "Hoje", render: renderToday };

// atalho V = venda rápida
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "v" || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains("locked") || modalCfg || $(".gs-overlay, .tour, .cam-overlay")) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  e.preventDefault();
  openQuickSale();
});

// botão "Venda rápida" também na tela de comandas e no caixa
document.addEventListener("luma:render", () => {
  if ((currentView === "comandas" && !routeParam) || currentView === "caixa") {
    if (canView("comandas")) topAction(`<button class="btn btn-light">🛍️ <span>Venda rápida</span></button>`, () => openQuickSale());
  }
});
