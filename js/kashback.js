/* =========================================================
   Kash Back
   - Clientes se cadastram no programa
   - Tudo o que a cliente paga vira pontos
   - Os pontos são trocados por SERVIÇOS da lista de troca
   ========================================================= */
const coinIcon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.5-.8-1.5-1.3-2.8-1.3-1.7 0-2.8.8-2.8 2s1.1 1.7 2.8 2.1 2.8.9 2.8 2.1-1.2 2-2.8 2c-1.4 0-2.4-.5-2.9-1.4M12 6.5v11"/></svg>`;

// sempre o mesmo objeto (nunca recria, para nenhuma alteração se perder)
const KB = () => {
  const d = S.cashback || (S.cashback = {});
  if (d.pointsPerReal === undefined) d.pointsPerReal = 1;
  if (!d.members) d.members = {};
  if (!Array.isArray(d.moves)) d.moves = [];
  if (!Array.isArray(d.rewards)) d.rewards = [];
  // a troca é só por serviços: itens antigos sem serviço tentam achar um pelo nome, senão saem
  if (d.rewards.some((r) => !r.serviceId)) {
    d.rewards = d.rewards.map((r) => (r.serviceId ? r : { ...r, serviceId: S.services.find((x) => norm(x.name) === norm(r.name))?.id || "" })).filter((r) => r.serviceId);
    d.rewards.forEach((r) => delete r.productId);
  }
  return d;
};
const rwService = (r) => serviceById(r.serviceId);
const rwName = (r) => rwService(r)?.name || r.name || "Serviço";
const rwThumb = (r) => thumbHTML(r.photo ? r : rwService(r), scissorsIcon, "kb-photo");
const kbMember = (clientId) => !!(clientId && KB().members[clientId]);
const kbPoints = (clientId) => Math.round(sum(KB().moves.filter((m) => m.clientId === clientId), (m) => m.points));
const kbEarn = (value) => Math.floor((Number(value) || 0) * (Number(KB().pointsPerReal) || 0));
const fmtPts = (n) => `${num(n, 0)} ${Math.abs(n) === 1 ? "ponto" : "pontos"}`;

function kbAddMove(m) {
  const mv = { id: uid(), at: Date.now(), date: todayISO(), ...m };
  KB().moves.push(mv);
  return mv;
}

// fiados pagos depois e créditos comprados também viram pontos
function kbAwardPayments() {
  const kb = KB();
  S.finance.forEach((f) => {
    if (f.type !== "in" || !f.paid || f.cbAwarded || !kbMember(f.clientId)) return;
    const isFiado = f.fiado || /^Fiado/.test(f.desc || "");
    if (!isFiado && f.source !== "credito") return;
    const joined = kb.members[f.clientId].joinedAt;
    if ((f.paidAt || f.date) < joined) { f.cbAwarded = true; return; }
    const pts = kbEarn(f.value);
    f.cbAwarded = true;
    if (pts > 0) kbAddMove({ clientId: f.clientId, type: "ganho", points: pts, comandaId: f.comandaId || "", financeId: f.id, desc: isFiado ? "Pagamento de fiado" : "Compra de crédito" });
  });
}
const _persistKb = persist;
persist = function () { kbAwardPayments(); _persistKb(); };

// ---------------- Tela ----------------
let kbTab = "clientes";

function renderKashback(view) {
  const kb = KB();
  const members = Object.keys(kb.members).map((id) => ({ c: clientById(id), m: kb.members[id], pts: kbPoints(id) })).filter((x) => x.c).sort((a, b) => b.pts - a.pts || a.c.name.localeCompare(b.c.name));
  const month = monthOf(todayISO());
  const earnedMonth = sum(kb.moves.filter((m) => m.points > 0 && monthOf(m.date) === month), (m) => m.points);
  const usedMonth = -sum(kb.moves.filter((m) => m.type === "resgate" && monthOf(m.date) === month), (m) => m.points);

  if (kbTab === "clientes") topAction(`<button class="btn">${plusIcon}<span>Cadastrar cliente</span></button>`, () => openKbEnroll());
  if (kbTab === "produtos" && isAdmin()) topAction(`<button class="btn">${plusIcon}<span>Adicionar serviço para troca</span></button>`, () => openKbReward());

  let body = "";
  if (kbTab === "clientes") {
    body = members.length ? `
      <div class="toolbar">${searchHTML("kb-clientes", "Buscar cliente no Kash Back…", "[data-row]")}<span class="muted">${members.length} cliente(s) cadastrada(s)</span></div>
      <div class="card table-wrap"><table>
        <thead><tr><th>Cliente</th><th>Telefone</th><th>No programa desde</th><th class="num">Ganhos</th><th class="num">Trocados</th><th class="num">Saldo</th><th></th></tr></thead>
        <tbody>${members.map(({ c, m, pts }) => {
          const mv = kb.moves.filter((x) => x.clientId === c.id);
          return `<tr data-row data-search="${esc(c.phone)}">
            <td><a class="link" href="#clientes/${c.id}">${avatarHTML(c)}<b>${esc(c.name)}</b></a></td>
            <td class="muted">${esc(c.phone) || "—"}</td>
            <td>${fmtDate(m.joinedAt)}</td>
            <td class="num">${num(sum(mv.filter((x) => x.points > 0), (x) => x.points), 0)}</td>
            <td class="num">${num(-sum(mv.filter((x) => x.type === "resgate"), (x) => x.points), 0)}</td>
            <td class="num"><span class="kb-pts">${coinIcon}${num(pts, 0)}</span></td>
            <td class="actions"><button class="btn btn-sm" data-redeem="${c.id}">Trocar pontos</button>
              <button class="btn btn-light btn-sm" data-extrato="${c.id}">Extrato</button>
              ${isAdmin() ? `<button class="btn btn-light btn-sm" data-adjust="${c.id}" title="Ajustar pontos">±</button>` : ""}</td>
          </tr>`; }).join("")}</tbody></table></div>`
      : `<div class="card kb-empty"><span class="kb-coin">${coinIcon}</span><h3>Nenhuma cliente no Kash Back ainda</h3>
          <p class="muted">Cadastre as clientes que quiserem participar. A cada pagamento elas ganham pontos para trocar por serviços.</p>
          <button class="btn" data-enroll>${plusIcon} Cadastrar a primeira cliente</button></div>`;
  } else if (kbTab === "produtos") {
    const list = [...kb.rewards].sort((x, y) => x.points - y.points);
    body = list.length ? `
      <div class="toolbar">${searchHTML("kb-servicos", "Buscar serviço para troca…", ".kb-card")}</div>
      <div class="kb-grid">${list.map((r) => { const svc = rwService(r); return `
        <div class="kb-card ${r.active === false ? "off" : ""}">
          ${rwThumb(r)}
          <b>${esc(rwName(r))}</b>
          ${r.desc ? `<small class="muted">${esc(r.desc)}</small>` : ""}
          <span class="kb-price">${coinIcon}${fmtPts(r.points)}</span>
          <small class="muted">${svc ? `Vale ${money(svc.price)} · ${fmtDur(Number(svc.dur))}` : "Serviço excluído do cadastro"}${r.active === false ? " · pausado" : ""}</small>
          ${isAdmin() ? `<div class="kb-card-actions"><button class="btn btn-light btn-sm" data-edit-reward="${r.id}">Editar</button><button class="btn btn-danger btn-sm" data-del-reward="${r.id}">Excluir</button></div>` : ""}
        </div>`; }).join("")}</div>`
      : `<div class="card kb-empty"><span class="kb-coin">${scissorsIcon}</span><h3>Nenhum serviço para troca</h3>
          <p class="muted">Escolha quais serviços podem ser trocados por pontos: ex. “Corte — 300 pontos”, “Esmaltação — 80 pontos”.</p>
          ${isAdmin() ? `<button class="btn" data-new-reward>${plusIcon} Adicionar serviço</button>` : ""}</div>`;
  } else if (kbTab === "historico") {
    const list = [...kb.moves].sort((a, b) => b.at - a.at);
    body = list.length ? `
      <div class="toolbar">${searchHTML("kb-hist", "Buscar no histórico…", "[data-row]")}</div>
      <div class="card table-wrap"><table>
        <thead><tr><th>Data</th><th>Cliente</th><th>Tipo</th><th>Descrição</th><th class="num">Pontos</th></tr></thead>
        <tbody>${list.map((m) => `<tr data-row><td>${fmtDateTime(m.at)}</td><td>${esc(clientById(m.clientId)?.name || "—")}</td>
          <td><span class="pill ${m.type === "ganho" ? "pill-green" : m.type === "resgate" ? "pill-amber" : "pill-gray"}">${{ ganho: "Ganhou", resgate: "Trocou", ajuste: "Ajuste" }[m.type] || m.type}</span></td>
          <td style="white-space:normal">${esc(m.desc || "")}${m.comandaId && comandaById(m.comandaId) ? ` · <a class="link" href="#comandas/${m.comandaId}">comanda #${comandaById(m.comandaId).number}</a>` : ""}</td>
          <td class="num"><b style="color:${m.points >= 0 ? "var(--g700)" : "var(--amber)"}">${m.points > 0 ? "+" : ""}${num(m.points, 0)}</b></td></tr>`).join("")}</tbody></table></div>`
      : emptyHTML("🪙", "Nenhum ponto ganho ou trocado ainda.");
  } else {
    body = `<div class="card card-pad kb-rules">
      <h3>Regras do Kash Back</h3>
      <div class="kb-rule-line"><label>Cada <b>R$ 1,00</b> pago vale</label>
        <input type="number" id="kbRate" min="0" step="0.1" value="${kb.pointsPerReal}" ${isAdmin() ? "" : "disabled"} /><span>ponto(s)</span></div>
      <ul class="kb-rule-list">
        <li>Só ganham pontos as clientes <b>cadastradas</b> no Kash Back.</li>
        <li>Os pontos entram quando a <b>comanda é fechada</b>, pelo valor pago (Pix, dinheiro e cartão).</li>
        <li><b>Fiado</b> vira pontos quando for pago, e <b>crédito antecipado</b> vira pontos na compra.</li>
        <li>Se a comanda for editada ou reaberta, os pontos dela são refeitos.</li>
        <li>Os pontos são trocados pelos <b>serviços</b> da lista <b>Serviços para troca</b> (corte, esmaltação…).</li>
        <li>Trocando dentro de uma comanda aberta, o serviço entra nela como <b>cortesia (R$ 0)</b>.</li>
      </ul>
      <p class="muted">Exemplo: com ${num(kb.pointsPerReal, 2)} ponto(s) por real, uma comanda de R$ 150,00 rende <b>${fmtPts(kbEarn(150))}</b>.</p>
      ${isAdmin() ? `<button class="btn" id="kbSaveRate">Salvar regra</button>` : ""}</div>`;
  }

  view.innerHTML = `
    <div class="kb-hero">
      <div class="kb-hero-ico">${coinIcon}</div>
      <div><h2>Kash Back</h2><p>Cada real pago vira ponto. Pontos viram presentes. 🎁</p></div>
      <div class="kb-hero-rule">R$ 1 = <b>${num(kb.pointsPerReal, 2)}</b> ponto(s)</div>
    </div>
    <div class="stats">
      <div class="stat"><small>Clientes cadastradas</small><strong>${members.length}</strong></div>
      <div class="stat pos"><small>Pontos com as clientes</small><strong>${num(sum(members, (x) => x.pts), 0)}</strong></div>
      <div class="stat"><small>Ganhos este mês</small><strong>${num(earnedMonth, 0)}</strong></div>
      <div class="stat"><small>Trocados este mês</small><strong>${num(usedMonth, 0)}</strong></div>
    </div>
    <div class="toolbar">${tabsHTML("kbTab", [["clientes", `Clientes cadastradas (${members.length})`], ["produtos", `Serviços para troca (${kb.rewards.length})`], ["historico", "Histórico"], ["regras", "Regras"]], kbTab)}</div>
    ${body}`;

  $("#kbTab").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { kbTab = b.dataset.v; render(); } });
  $("#kbSaveRate")?.addEventListener("click", () => {
    const v = Number($("#kbRate").value);
    if (!(v >= 0)) return toast("Valor inválido");
    kb.pointsPerReal = v; persist(); render(); toast("Regra do Kash Back salva 🪙");
  });
  view.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.enroll !== undefined) openKbEnroll();
    if (b.dataset.newReward !== undefined) openKbReward();
    if (b.dataset.redeem) openKbRedeem(b.dataset.redeem);
    if (b.dataset.extrato) openKbStatement(b.dataset.extrato);
    if (b.dataset.adjust) openKbAdjust(b.dataset.adjust);
    if (b.dataset.editReward) openKbReward(kb.rewards.find((r) => r.id === b.dataset.editReward));
    if (b.dataset.delReward) {
      const r = kb.rewards.find((x) => x.id === b.dataset.delReward);
      if (!confirm(`Excluir “${rwName(r)}” da lista de troca?`)) return;
      kb.rewards = kb.rewards.filter((x) => x.id !== r.id);
      persist(); render(); toast("Serviço excluído da lista de troca");
    }
  });
}

// ---------------- Cadastro no programa ----------------
function openKbEnroll(pre = {}) {
  const kb = KB();
  openForm({
    title: "Cadastrar no Kash Back",
    values: { client: pre.client || "", phone: pre.phone || "" },
    fields: [
      { type: "html", html: `<p class="muted">A cliente passa a ganhar pontos em todos os pagamentos a partir de hoje.</p>` },
      { name: "client", label: "Cliente", required: true, list: () => S.clients.filter((c) => !kb.members[c.id]).map((c) => c.name), hint: "Escolha uma cliente ou digite um nome novo" },
      { name: "phone", label: "Telefone / WhatsApp", type: "tel" },
    ],
    saveLabel: "Cadastrar",
    onChange(name, v) { if (name === "client" && !v.phone) { const c = S.clients.find((x) => norm(x.name) === norm(v.client)); if (c?.phone) setValue("phone", c.phone); } },
    onSave(v) {
      const c = findOrCreateClient(v.client, v.phone);
      if (kb.members[c.id]) { toast(`${c.name} já está no Kash Back`); return false; }
      kb.members[c.id] = { joinedAt: todayISO(), at: Date.now() };
      persist(); render();
      toast(`🪙 ${c.name} entrou no Kash Back`);
    },
  });
}

function kbLeave(clientId) {
  const c = clientById(clientId);
  const pts = kbPoints(clientId);
  if (!confirm(`Tirar ${c?.name} do Kash Back?${pts ? ` Os ${fmtPts(pts)} dela serão perdidos.` : ""}`)) return false;
  delete KB().members[clientId];
  KB().moves = KB().moves.filter((m) => m.clientId !== clientId);
  persist(); render();
  toast(`${c?.name} saiu do Kash Back`);
}

// ---------------- Serviços para troca ----------------
function openKbReward(r = {}) {
  const kb = KB();
  const editing = !!r.id;
  if (!S.services.length) return toast("Cadastre serviços primeiro (menu Serviços)");
  const used = new Set(kb.rewards.filter((x) => x.id !== r.id).map((x) => x.serviceId));
  const options = S.services.filter((x) => !used.has(x.id)).map((x) => ({ value: x.id, label: `${x.name} · ${money(x.price)}` }));
  if (!options.length) return toast("Todos os serviços já estão na lista de troca");
  const suggest = (id) => Math.round((Number(serviceById(id)?.price) || 0) * (Number(kb.pointsPerReal) || 1) * 5 / 10) * 10; // sugestão: ~5 visitas do valor
  const first = r.serviceId || options[0].value;
  openForm({
    title: editing ? "Editar serviço para troca" : "Adicionar serviço para troca",
    values: { serviceId: first, points: r.points ?? suggest(first), desc: r.desc, active: r.active === false ? "0" : "1" },
    fields: [
      { name: "serviceId", label: "Serviço", type: "select", full: true, options, hint: "Só serviços do cadastro (corte, esmaltação, escova…)" },
      { name: "points", label: "Pontos necessários", type: "number", min: 1, step: "1", required: true, hint: "Sugestão: o valor do serviço × 5 (a cliente troca depois de algumas visitas)" },
      { name: "active", label: "Situação", type: "select", options: [{ value: "1", label: "Disponível para troca" }, { value: "0", label: "Pausado" }] },
      { name: "desc", label: "Observação (opcional)", type: "textarea", full: true, placeholder: "Ex.: válido de terça a quinta" },
    ],
    onChange(name, v) { if (name === "serviceId" && !editing) setValue("points", suggest(v.serviceId)); },
    onSave(v) {
      if (!(Number(v.points) > 0)) { markError("points"); return false; }
      const data = { serviceId: v.serviceId, name: serviceById(v.serviceId)?.name || "", points: Math.round(Number(v.points)), desc: v.desc, active: v.active === "1" };
      if (editing) { const x = kb.rewards.find((y) => y.id === r.id); delete x.photo; Object.assign(x, data); } else kb.rewards.push({ id: uid(), ...data });
      persist(); render();
      toast("Serviço para troca salvo ✂️");
    },
    onDelete: editing ? () => {
      if (!confirm(`Excluir “${rwName(r)}” da lista de troca?`)) return false;
      kb.rewards = kb.rewards.filter((x) => x.id !== r.id);
      persist(); render();
    } : null,
  });
}

// ---------------- Trocar pontos ----------------
function openKbRedeem(clientId, comandaId = "") {
  const kb = KB();
  const c = clientById(clientId);
  const pts = kbPoints(clientId);
  const list = kb.rewards.filter((r) => r.active !== false && rwService(r)).sort((a, b) => a.points - b.points);
  const cmd = comandaById(comandaId);
  const inCmd = cmd && cmd.status === "aberta";
  openForm({
    title: `Trocar pontos · ${c.name}`,
    wide: true,
    fields: [{ type: "html", html: `<div id="kbRedeemBox">
      <div class="kb-balance">${avatarHTML(c)}<div><small>Saldo disponível</small><b>${coinIcon}${fmtPts(pts)}</b></div>
        <span class="muted" style="margin-left:auto;font-size:.82rem;max-width:240px">${inCmd ? `O serviço trocado entra na comanda #${cmd.number} como cortesia.` : "Troque por um serviço do salão."}</span></div>
      ${list.length ? `<div class="kb-grid small">${list.map((r) => {
        const can = pts >= r.points;
        return `<div class="kb-card ${can ? "" : "locked"}">
          ${rwThumb(r)}
          <b>${esc(rwName(r))}</b>
          <small class="muted">Vale ${money(rwService(r).price)}</small>
          <span class="kb-price">${coinIcon}${fmtPts(r.points)}</span>
          ${can ? `<button type="button" class="btn btn-sm" data-take="${r.id}">Trocar</button>`
            : `<small class="muted">Faltam ${fmtPts(r.points - pts)}</small>
               <div class="kb-mini-bar"><i style="width:${Math.min(100, (pts / r.points) * 100)}%"></i></div>`}
        </div>`; }).join("")}</div>` : `<p class="muted">Nenhum serviço disponível para troca. ${isAdmin() ? `<a class="link" href="#kashback" data-go-rewards>Escolher serviços →</a>` : ""}</p>`}</div>` }],
    cancelLabel: "Fechar",
    onOpen() {
      // ouvinte no conteúdo desta janela (some junto quando ela é fechada)
      $("#kbRedeemBox").addEventListener("click", (e) => {
        if (e.target.closest("[data-go-rewards]")) { kbTab = "produtos"; closeModal(); return; }
        const b = e.target.closest("[data-take]");
        if (!b) return;
        const r = kb.rewards.find((x) => x.id === b.dataset.take);
        if (kbPoints(clientId) < r.points) return toast("Pontos insuficientes");
        const svc = rwService(r);
        if (!confirm(`Trocar ${fmtPts(r.points)} por “${svc.name}”?${inCmd ? "\n\nO serviço entra na comanda como cortesia (R$ 0)." : ""}`)) return;
        if (inCmd) {
          cmd.items.push({ id: uid(), kind: "servico", refId: svc.id, name: `${svc.name} (Kash Back)`, proId: cmd.items.slice(-1)[0]?.proId || activePros()[0]?.id || "", proId2: "", qty: 1, unitPrice: 0, discount: 0, kashback: true });
        }
        kbAddMove({ clientId, type: "resgate", points: -r.points, rewardId: r.id, serviceId: svc.id, comandaId, desc: svc.name });
        persist();
        closeModal();
        render();
        celebrate(`${c.name.split(" ")[0]} ganhou ${svc.name}!`, `Saldo: ${fmtPts(kbPoints(clientId))}`);
      });
    },
  });
}

function openKbStatement(clientId) {
  const c = clientById(clientId);
  const list = KB().moves.filter((m) => m.clientId === clientId).sort((a, b) => b.at - a.at);
  openForm({
    title: `Extrato Kash Back · ${c.name}`,
    wide: true,
    fields: [{ type: "html", html: `
      <div class="kb-balance">${avatarHTML(c)}<div><small>Saldo</small><b>${coinIcon}${fmtPts(kbPoints(clientId))}</b></div>
        <span class="muted" style="margin-left:auto">No programa desde ${fmtDate(KB().members[clientId]?.joinedAt)}</span></div>
      ${list.length ? `<table><thead><tr><th>Data</th><th>Descrição</th><th class="num">Pontos</th></tr></thead><tbody>
        ${list.map((m) => `<tr><td>${fmtDateTime(m.at)}</td><td>${esc(m.desc || "")}</td><td class="num"><b style="color:${m.points >= 0 ? "var(--g700)" : "var(--amber)"}">${m.points > 0 ? "+" : ""}${num(m.points, 0)}</b></td></tr>`).join("")}
      </tbody></table>` : `<p class="muted">Sem movimentações ainda.</p>`}` }],
    cancelLabel: "Fechar",
    extraButtons: [
      { label: "Trocar pontos", cls: "btn-gold", onClick: () => { setTimeout(() => openKbRedeem(clientId), 50); } },
      ...(isAdmin() ? [{ label: "Tirar do programa", cls: "btn-danger", onClick: () => kbLeave(clientId) }] : []),
    ],
  });
}

function openKbAdjust(clientId) {
  const c = clientById(clientId);
  openForm({
    title: `Ajustar pontos · ${c.name}`,
    values: { kind: "add" },
    fields: [
      { type: "html", html: `<p class="muted">Saldo atual: <b>${fmtPts(kbPoints(clientId))}</b></p>` },
      { name: "kind", label: "Tipo", type: "chips", full: true, options: [{ value: "add", label: "➕ Dar pontos" }, { value: "sub", label: "➖ Tirar pontos" }] },
      { name: "points", label: "Quantidade de pontos", type: "number", min: 1, step: "1", required: true },
      { name: "desc", label: "Motivo", placeholder: "Ex.: bônus de aniversário, correção" },
    ],
    onSave(v) {
      const n = Math.round(Number(v.points));
      if (!(n > 0)) { markError("points"); return false; }
      if (v.kind === "sub" && n > kbPoints(clientId)) { toast("A cliente não tem tantos pontos"); return false; }
      kbAddMove({ clientId, type: "ajuste", points: v.kind === "add" ? n : -n, desc: v.desc || (v.kind === "add" ? "Bônus" : "Ajuste") });
      persist(); render();
      toast("Pontos ajustados 🪙");
    },
  });
}

// cartão do Kash Back (comanda e ficha da cliente)
function kbClientBox(c, comandaId) {
  if (!c) return "";
  if (!kbMember(c.id)) return `<div class="kb-box off"><span>${coinIcon} Não está no Kash Back</span><button type="button" class="btn btn-light btn-sm" data-kb-enroll="${c.id}">Cadastrar</button></div>`;
  return `<div class="kb-box"><div><small>Kash Back</small><b>${coinIcon}${fmtPts(kbPoints(c.id))}</b></div>
    <span><button type="button" class="btn btn-sm" data-kb-redeem="${c.id}" data-kb-cmd="${comandaId || ""}">Trocar pontos</button>
    <button type="button" class="btn btn-light btn-sm" data-kb-extrato="${c.id}">Extrato</button></span></div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-kb-enroll],[data-kb-redeem],[data-kb-extrato]");
  if (!b || !$("#view").contains(b)) return;
  if (b.dataset.kbEnroll) { const c = clientById(b.dataset.kbEnroll); openKbEnroll({ client: c.name, phone: c.phone }); }
  if (b.dataset.kbRedeem) openKbRedeem(b.dataset.kbRedeem, b.dataset.kbCmd);
  if (b.dataset.kbExtrato) openKbStatement(b.dataset.kbExtrato);
});

VIEWS.kashback = { title: "Kash Back", render: renderKashback };
