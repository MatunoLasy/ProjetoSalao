/* =========================================================
   Comandas (PDV) e Caixa
   ========================================================= */

function addFinance(e) {
  const paid = e.paid !== false;
  const f = { id: uid(), createdAt: Date.now(), source: "manual", ...e, paid, due: e.due || e.date, paidAt: paid ? e.paidAt || e.date : null };
  S.finance.push(f);
  return f;
}

const ITEM_KINDS = { servico: "Serviço", produto: "Produto", pacote_venda: "Venda de pacote", pacote_uso: "Sessão de pacote" };

function comandaTotals(c) {
  const subtotal = round2(sum(c.items, (i) => i.qty * i.unitPrice - (Number(i.discount) || 0)));
  const discount = round2(c.discountType === "%" ? (subtotal * (Number(c.discount) || 0)) / 100 : Number(c.discount) || 0);
  const pointsValue = round2((Number(c.pointsUsed) || 0) * Number(S.settings.loyalty.realPerPoint || 0));
  const total = round2(Math.max(0, subtotal - discount - pointsValue));
  const paid = round2(sum(c.payments, (p) => p.value));
  return { subtotal, discount, pointsValue, total, paid, remaining: round2(total - paid) };
}

function newComanda(clientId) {
  const cl = clientById(clientId);
  S.seq.comanda = (S.seq.comanda || 0) + 1;
  const c = {
    id: uid(), number: S.seq.comanda, clientId: cl?.id || "", clientName: cl?.name || "Cliente avulsa", date: todayISO(),
    status: "aberta", items: [], payments: [], discount: 0, discountType: "R$", pointsUsed: 0, notes: "", openedAt: Date.now(),
  };
  S.comandas.push(c);
  return c;
}

function commissionPctFor(kind, refId, proId) {
  const p = proById(proId);
  if (!p) return 0;
  if (kind === "produto") return Number(p.productCommission) || 0;
  const svcId = kind === "pacote_uso" ? S.clientPackages.find((x) => x.id === refId)?.serviceId : kind === "servico" ? refId : null;
  const s = serviceById(svcId);
  if (s && s.commission !== "" && s.commission !== undefined && s.commission !== null) return Number(s.commission) || 0;
  if (kind === "pacote_venda") return 0;
  return Number(p.commission) || 0;
}

function comandaFromAppt(a) {
  if (!a) return;
  let c = a.comandaId && comandaById(a.comandaId);
  if (!c || c.status !== "aberta") {
    c = S.comandas.find((x) => x.status === "aberta" && x.clientId === a.clientId && x.date === todayISO());
    if (!c) { c = newComanda(a.clientId); }
  }
  if (!c.items.some((i) => i.apptId === a.id)) {
    if (a.usePackageId) {
      const cp = S.clientPackages.find((x) => x.id === a.usePackageId);
      c.items.push({ id: uid(), kind: "pacote_uso", refId: a.usePackageId, name: `${cp?.name || "Pacote"} · sessão`, proId: a.proId, proId2: "", qty: 1, unitPrice: 0, discount: 0, apptId: a.id });
    } else {
      c.items.push({ id: uid(), kind: "servico", refId: a.serviceId, name: a.serviceName, proId: a.proId, proId2: "", qty: 1, unitPrice: Number(a.price) || 0, discount: 0, apptId: a.id });
    }
  }
  a.comandaId = c.id;
  persist();
  closeModal();
  go("comandas", c.id);
}

// ---------------- Lista de comandas ----------------
let comandaTab = "aberta";
let comandaDate = todayISO();

function renderComandas(view, id) {
  if (id && comandaById(id)) return renderComandaEditor(view, comandaById(id));
  topAction(`<button class="btn">${plusIcon}<span>Nova comanda</span></button>`, openNewComanda);

  const open = S.comandas.filter((c) => c.status === "aberta");
  const closedDay = S.comandas.filter((c) => c.status === "fechada" && c.date === comandaDate);
  const list = comandaTab === "aberta" ? open : closedDay;

  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Comandas abertas</small><strong>${open.length}</strong></div>
      <div class="stat"><small>Em aberto (valor)</small><strong>${money(sum(open, (c) => comandaTotals(c).total))}</strong></div>
      <div class="stat pos"><small>Fechadas hoje</small><strong>${money(sum(S.comandas.filter((c) => c.status === "fechada" && c.date === todayISO()), (c) => c.total))}</strong></div>
      <div class="stat ${openCash() ? "pos" : "neg"}"><small>Caixa</small><strong>${openCash() ? "Aberto" : "Fechado"}</strong></div>
    </div>
    <div class="toolbar">
      ${tabsHTML("cmdTab", [["aberta", `Abertas (${open.length})`], ["fechada", "Fechadas"]], comandaTab)}
      ${comandaTab === "fechada" ? `<input type="date" id="cmdDate" value="${comandaDate}" />` : ""}
      ${searchHTML("comandas", "Buscar por cliente, nº ou item…", ".cmd-card")}
    </div>
    ${list.length ? `<div class="cmd-grid">${list.sort((a, b) => b.number - a.number).map((c) => {
      const t = comandaTotals(c);
      return `<button class="cmd-card ${c.status}" data-open="${c.id}" data-search="#${c.number} ${esc(c.items.map((i) => proName(i.proId)).join(" "))}">
        <div class="cmd-top"><b>#${c.number}</b><span class="pill ${c.status === "aberta" ? "pill-amber" : "pill-green"}">${c.status === "aberta" ? "Aberta" : "Fechada"}</span></div>
        <strong class="cmd-client">${esc(c.clientName)}</strong>
        <span class="muted">${c.items.length} ${c.items.length === 1 ? "item" : "itens"} · ${fmtDateTime(c.openedAt)}</span>
        <span class="cmd-items">${c.items.slice(0, 3).map((i) => esc(i.name)).join(" · ") || "Sem itens"}</span>
        <span class="cmd-total">${money(c.status === "fechada" ? c.total : t.total)}</span>
      </button>`;
    }).join("")}</div>` : emptyHTML("🧾", comandaTab === "aberta" ? "Nenhuma comanda aberta. Abra pela agenda ou clique em <b>Nova comanda</b>." : "Nenhuma comanda fechada nesta data.")}`;

  $("#cmdTab").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { comandaTab = b.dataset.v; render(); } });
  $("#cmdDate")?.addEventListener("change", (e) => { comandaDate = e.target.value || todayISO(); render(); });
  view.addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) go("comandas", b.dataset.open); });
}

function openNewComanda() {
  openForm({
    title: "Nova comanda",
    values: { client: "" },
    fields: [
      { name: "client", label: "Cliente", list: () => S.clients.map((c) => c.name), hint: "Deixe vazio para cliente avulsa (sem cadastro)" },
      { name: "phone", label: "Telefone", type: "tel" },
    ],
    saveLabel: "Abrir comanda",
    onSave(v) {
      const cl = v.client ? findOrCreateClient(v.client, v.phone) : null;
      const c = newComanda(cl?.id);
      persist();
      setTimeout(() => go("comandas", c.id), 10);
    },
  });
}

// ---------------- Editor da comanda (edição direto na linha) ----------------
const canEditClosed = () => isAdmin() || currentUser().role === "recepcao";

function itemOptions(c, kind, current) {
  const cl = clientById(c.clientId);
  if (kind === "servico") return S.services.map((s) => ({ value: s.id, label: s.name }));
  if (kind === "produto") return S.products.map((p) => ({ value: p.id, label: `${p.name} (${num(p.qty)} em estoque)` }));
  if (kind === "pacote_venda") return S.packages.map((p) => ({ value: p.id, label: p.name }));
  if (kind === "pacote_uso") return S.clientPackages.filter((p) => p.clientId === cl?.id && (p.used < p.total || p.id === current)).map((p) => ({ value: p.id, label: `${p.name} (${p.total - p.used} restantes)` }));
  return [];
}
function refInfo(kind, refId) {
  if (kind === "servico") { const s = serviceById(refId); return { name: s?.name, price: s?.price ?? 0, obj: s, icon: scissorsIcon }; }
  if (kind === "produto") { const p = productById(refId); return { name: p?.name, price: p?.price || p?.cost || 0, obj: p, icon: bottleIcon }; }
  if (kind === "pacote_venda") { const p = packageById(refId); return { name: p?.name, price: p?.price ?? 0, obj: p, icon: giftIcon }; }
  const cp = S.clientPackages.find((x) => x.id === refId);
  return { name: cp ? `${cp.name} · sessão` : "Sessão de pacote", price: 0, obj: packageById(cp?.packageId), icon: giftIcon };
}
function lastProFor(c) { return c.items.slice(-1)[0]?.proId || S.appts.find((a) => a.comandaId === c.id)?.proId || activePros()[0]?.id || ""; }

function renderComandaEditor(view, c) {
  const editable = c.status === "aberta";
  const cl = clientById(c.clientId);
  const t = comandaTotals(c);
  const loyalty = S.settings.loyalty;
  const pkgs = cl ? S.clientPackages.filter((p) => p.clientId === cl.id && p.used < p.total && (!p.expires || p.expires >= todayISO())) : [];
  const methods = [...PAYMENTS, ...(cl ? [PAY_FIADO] : []), ...(cl && Number(cl.credit) > 0 ? [PAY_CREDIT] : [])];
  const pros = S.pros.filter((p) => p.active || c.items.some((i) => i.proId === p.id || i.proId2 === p.id));
  const proSel = (val, field, allowEmpty) => `<select data-f="${field}" ${editable ? "" : "disabled"}>${allowEmpty ? `<option value="">— assistente —</option>` : ""}${pros.map((p) => `<option value="${p.id}" ${p.id === val ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>`;

  topAction(`<button class="btn btn-light">← Comandas</button>`, () => go("comandas"));
  if (cl) topAction(`<button class="btn btn-light">Ficha da cliente</button>`, () => go("clientes", cl.id));
  if (c.status === "fechada") topAction(`<button class="btn btn-light">🖨 Recibo</button>`, () => printReceipt(c));

  const rows = c.items.map((i) => {
    const info = refInfo(i.kind, i.refId);
    const opts = itemOptions(c, i.kind, i.refId);
    const total = i.qty * i.unitPrice - (Number(i.discount) || 0);
    return `<tr data-item="${i.id}" class="item-row">
      <td class="it-name">${thumbHTML(info.obj, info.icon)}
        <div><span class="kind kind-${i.kind}">${ITEM_KINDS[i.kind]}</span>
        ${editable ? `<select data-f="refId">${opts.map((o) => `<option value="${o.value}" ${o.value === i.refId ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>` : `<b>${esc(i.name)}</b>`}</div></td>
      <td class="it-pro">${editable ? proSel(i.proId, "proId") : esc(proName(i.proId))}
        ${i.kind === "servico" || i.kind === "pacote_uso" ? (editable ? proSel(i.proId2, "proId2", true) : i.proId2 ? `<small class="muted">+ ${esc(proName(i.proId2))}</small>` : "") : ""}</td>
      <td class="num">${editable && i.kind !== "pacote_venda" ? `<input type="number" data-f="qty" min="1" step="1" value="${i.qty}" class="in-qty" />` : num(i.qty)}</td>
      <td class="num">${editable && i.kind !== "pacote_uso" ? `<input type="number" data-f="unitPrice" min="0" step="0.01" value="${i.unitPrice}" class="in-money" />` : money(i.unitPrice)}</td>
      <td class="num">${editable && i.kind !== "pacote_uso" ? `<input type="number" data-f="discount" min="0" step="0.01" value="${Number(i.discount) || ""}" placeholder="0" class="in-money" />` : Number(i.discount) ? "− " + money(i.discount) : "—"}</td>
      <td class="num"><b>${money(total)}</b>${!editable && i.commission ? `<small class="com-line">💚 ${money(i.commission)}</small>` : ""}</td>
      <td class="actions">${editable ? `<button class="icon-btn sm" data-del-item="${i.id}" title="Remover item" aria-label="Remover item">×</button>` : ""}</td>
    </tr>`;
  }).join("");

  view.innerHTML = `
    <div class="cmd-editor">
      <div class="card card-pad">
        <div class="cmd-head">
          <div><h2>Comanda #${c.number}</h2>
            <span class="muted">Aberta em ${fmtDateTime(c.openedAt)}${c.closedAt ? ` · fechada em ${fmtDateTime(c.closedAt)}` : ""}${c.editedAt ? ` · editada em ${fmtDateTime(c.editedAt)}` : ""}</span></div>
          <div class="cmd-head-right">
            ${editable ? `<label class="muted">Data <input type="date" id="cmdDate" value="${c.date}" class="input" /></label>` : `<span class="muted">${fmtDate(c.date)}</span>`}
            <span class="pill ${c.status === "aberta" ? "pill-amber" : c.status === "fechada" ? "pill-green" : "pill-gray"}">${{ aberta: "Aberta", fechada: "Fechada ✓", cancelada: "Cancelada" }[c.status]}</span>
          </div>
        </div>
        ${editable ? `<div class="qp cmd-quick">${searchIcon}<input type="search" id="cmdQuick" placeholder="Buscar procedimento, produto ou pacote para adicionar…" autocomplete="off" /></div>` : ""}
        <div class="table-wrap"><table class="cmd-table">
          <thead><tr><th>Procedimento / produto</th><th>Profissional</th><th class="num">Qtd</th><th class="num">Valor</th><th class="num">Desconto</th><th class="num">Total</th><th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="7" class="empty">Nenhum item ainda. Adicione procedimentos ou produtos abaixo.</td></tr>`}</tbody>
          ${c.items.length ? `<tfoot><tr><td colspan="5">Subtotal</td><td class="num"><b>${money(t.subtotal)}</b></td><td></td></tr></tfoot>` : ""}
        </table></div>
        ${editable ? `<div class="cmd-add">
          <button class="btn btn-light" data-add="servico">${scissorsIcon} Procedimento</button>
          <button class="btn btn-light" data-add="produto" ${S.products.length ? "" : "disabled title='Cadastre produtos no Estoque'"}>${bottleIcon} Produto</button>
          ${pkgs.length ? `<button class="btn btn-light" data-add="pacote_uso">${giftIcon} Usar pacote (${pkgs.length})</button>` : ""}
          ${S.packages.length && cl ? `<button class="btn btn-light" data-add="pacote_venda">${giftIcon} Vender pacote</button>` : ""}
        </div>` : c.status === "fechada" && canEditClosed() ? `<div class="info-box" style="margin-top:1rem">Para trocar procedimentos, produtos, profissionais ou valores, clique em <b>Editar comanda</b>. Os lançamentos, o estoque e as comissões são refeitos ao fechar de novo.</div>` : ""}
        <div class="field full" style="margin-top:1rem"><label>Observações da comanda</label>
          <textarea id="cmdNotes" rows="2" ${editable ? "" : "disabled"}>${esc(c.notes)}</textarea></div>
      </div>

      <div class="cmd-side">
        <div class="card card-pad">
          <h3>Cliente</h3>
          ${cl ? `<div class="client-mini">${avatarHTML(cl)}
              <div><a class="link" href="#clientes/${cl.id}"><b>${esc(cl.name)}</b></a><small class="muted">${esc(cl.phone) || "sem telefone"}</small></div>
            </div>
            <div class="mini-stats">
              ${clientDebt(cl.id) > 0 ? `<span class="pill pill-red">Débito ${money(clientDebt(cl.id))}</span>` : ""}
              ${Number(cl.credit) > 0 ? `<span class="pill pill-blue">Crédito ${money(cl.credit)}</span>` : ""}
              ${loyalty.enabled ? `<span class="pill pill-green">🌿 ${num(cl.points, 0)} pontos</span>` : ""}
              ${pkgs.length ? `<span class="pill pill-amber">${pkgs.length} pacote(s)</span>` : ""}
            </div>` : `<p class="muted">Cliente avulsa (sem cadastro)</p>`}
          ${editable ? `<button class="btn btn-light btn-sm" id="changeClient" style="margin-top:.6rem">Trocar cliente</button>` : ""}
        </div>

        <div class="card card-pad">
          <h3>Pagamento</h3>
          <div class="totals">
            <div><span>Subtotal</span><b>${money(t.subtotal)}</b></div>
            <div><span>Desconto ${editable ? `<span class="inline-inputs"><input type="number" id="cmdDisc" min="0" step="0.01" value="${Number(c.discount) || ""}" placeholder="0"/>
              <select id="cmdDiscType"><option ${c.discountType === "R$" ? "selected" : ""}>R$</option><option ${c.discountType === "%" ? "selected" : ""}>%</option></select></span>` : ""}</span><b>− ${money(t.discount)}</b></div>
            ${loyalty.enabled && cl ? `<div><span>Pontos ${editable ? `<span class="inline-inputs"><input type="number" id="cmdPoints" min="0" max="${num(cl.points, 0)}" step="1" value="${Number(c.pointsUsed) || ""}" placeholder="0"/></span>` : `(${c.pointsUsed || 0})`}</span><b>− ${money(t.pointsValue)}</b></div>` : ""}
            <div class="total-line"><span>Total</span><b>${money(t.total)}</b></div>
          </div>
          <div class="pays">${c.payments.map((p, i) => `<div class="pay"><span>${esc(p.method)}</span>
            ${editable ? `<input type="number" class="pay-edit" data-payedit="${i}" min="0" step="0.01" value="${p.value}" /><button class="icon-btn sm" data-delpay="${i}" aria-label="Remover">×</button>` : `<b>${money(p.value)}</b>`}</div>`).join("")}</div>
          ${editable ? `<div class="add-pay">
            <select id="payMethod">${methods.map((m) => `<option>${m}</option>`).join("")}</select>
            <input type="number" id="payValue" min="0" step="0.01" value="${t.remaining > 0 ? t.remaining.toFixed(2) : ""}" />
            <button class="btn btn-sm" id="addPay">+ Adicionar</button>
          </div>` : ""}
          <div class="remaining ${t.remaining > 0.009 ? "neg" : "pos"}">
            ${t.remaining > 0.009 ? `Falta receber <b>${money(t.remaining)}</b>` : t.remaining < -0.009 ? `Troco <b>${money(-t.remaining)}</b>` : `✓ Pagamento completo`}
          </div>
          ${editable ? `<button class="btn btn-big" id="closeCmd" ${c.items.length ? "" : "disabled"}>✓ Fechar comanda</button>
            <button class="btn btn-danger btn-sm" id="cancelCmd" style="margin-top:.5rem;width:100%">Cancelar comanda</button>`
          : c.status === "fechada" && canEditClosed() ? `<button class="btn btn-big" id="reopenCmd">✎ Editar comanda</button>
            ${c.pointsEarned ? `<p class="muted" style="font-size:.78rem;margin-top:.5rem">Cliente ganhou ${c.pointsEarned} pontos nesta comanda.</p>` : ""}` : ""}
        </div>
      </div>
    </div>`;

  if (!editable) {
    $("#reopenCmd")?.addEventListener("click", () => {
      if (!confirm("Editar esta comanda? Ela volta a ficar aberta: os lançamentos, o estoque, os pacotes, os pontos e as comissões desta comanda são desfeitos e refeitos quando você fechar de novo.")) return;
      revertComanda(c); c.status = "aberta"; c.closedAt = null; c.editedAt = Date.now(); persist(); render(); toast("Comanda aberta para edição ✎");
    });
    return;
  }

  const save = () => { persist(); render(); };
  // edição direto na linha
  $(".cmd-table tbody").addEventListener("change", (e) => {
    const row = e.target.closest("[data-item]");
    const f = e.target.dataset.f;
    if (!row || !f) return;
    const i = c.items.find((x) => x.id === row.dataset.item);
    const v = e.target.value;
    if (f === "refId") {
      i.refId = v;
      const info = refInfo(i.kind, v);
      i.name = info.name || i.name;
      if (i.kind !== "pacote_uso") i.unitPrice = Number(info.price) || 0;
    } else if (f === "qty") i.qty = Math.max(1, Math.round(Number(v) || 1));
    else if (f === "unitPrice") i.unitPrice = round2(Math.max(0, Number(v) || 0));
    else if (f === "discount") i.discount = round2(Math.min(Math.max(0, Number(v) || 0), i.qty * i.unitPrice));
    else if (f === "proId") i.proId = v;
    else if (f === "proId2") i.proId2 = v === i.proId ? "" : v;
    if (i.kind === "pacote_uso") {
      const cp = S.clientPackages.find((x) => x.id === i.refId);
      const used = sum(c.items.filter((x) => x.kind === "pacote_uso" && x.refId === i.refId), (x) => x.qty);
      if (cp && cp.used + used > cp.total) { i.qty = Math.max(1, cp.total - cp.used - (used - i.qty)); toast("Sessões insuficientes no pacote"); }
    }
    save();
  });
  view.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.delpay !== undefined) { c.payments.splice(Number(b.dataset.delpay), 1); save(); }
    if (b.dataset.delItem) {
      const item = c.items.find((i) => i.id === b.dataset.delItem);
      c.items = c.items.filter((i) => i !== item);
      if (item?.apptId) { const a = S.appts.find((x) => x.id === item.apptId); if (a) a.comandaId = ""; }
      save();
    }
    if (b.dataset.add) {
      const opts = itemOptions(c, b.dataset.add);
      if (!opts.length) return toast("Nada disponível para adicionar");
      addItem(b.dataset.add, opts[0].value);
    }
  });
  function addItem(kind, refId) {
    const info = refInfo(kind, refId);
    c.items.push({ id: uid(), kind, refId, name: info.name, proId: lastProFor(c), proId2: "", qty: 1, unitPrice: kind === "pacote_uso" ? 0 : Number(info.price) || 0, discount: 0 });
    save();
    setTimeout(() => { $(".cmd-table tbody tr:last-child")?.classList.add("just-added"); $("#cmdQuick")?.focus(); }, 30);
  }
  // busca rápida: digite e escolha para adicionar à comanda
  quickPicker($("#cmdQuick"), () => [
    ...itemOptions(c, "pacote_uso").map((o) => ({ kind: "pacote_uso", refId: o.value, label: o.label, tag: "Usar pacote", kindClass: "pacote_uso", thumb: thumbHTML(null, giftIcon), price: 0 })),
    ...S.services.map((s) => ({ kind: "servico", refId: s.id, label: s.name, extra: `${s.cat || ""} · ${fmtDur(Number(s.dur))}`, tag: "Serviço", kindClass: "servico", thumb: thumbHTML(s, scissorsIcon), price: s.price })),
    ...S.products.map((p) => ({ kind: "produto", refId: p.id, label: p.name, extra: `${num(p.qty, 3)} em estoque${p.brand ? " · " + p.brand : ""}`, tag: "Produto", kindClass: "produto", thumb: thumbHTML(p, bottleIcon), price: p.price || p.cost })),
    ...(c.clientId ? S.packages.map((p) => ({ kind: "pacote_venda", refId: p.id, label: p.name, extra: `${p.sessions} sessões`, tag: "Vender pacote", kindClass: "pacote_venda", thumb: thumbHTML(p, giftIcon), price: p.price })) : []),
  ], (it) => addItem(it.kind, it.refId));
  $("#cmdDate").addEventListener("change", (e) => { if (e.target.value) { c.date = e.target.value; persist(); } });
  $("#cmdNotes").addEventListener("change", (e) => { c.notes = e.target.value; persist(); });
  $("#cmdDisc").addEventListener("change", (e) => { c.discount = Number(e.target.value) || 0; save(); });
  $("#cmdDiscType").addEventListener("change", (e) => { c.discountType = e.target.value; save(); });
  $("#cmdPoints")?.addEventListener("change", (e) => {
    let p = Math.max(0, Math.floor(Number(e.target.value) || 0));
    p = Math.min(p, Math.floor(Number(cl.points) || 0));
    const maxBy = Math.floor((t.subtotal - t.discount) / (Number(loyalty.realPerPoint) || 1));
    c.pointsUsed = Math.min(p, maxBy);
    save();
  });
  $$("[data-payedit]", view).forEach((inp) => inp.addEventListener("change", () => {
    const v = round2(inp.value);
    if (v > 0) c.payments[Number(inp.dataset.payedit)].value = v; else c.payments.splice(Number(inp.dataset.payedit), 1);
    save();
  }));
  $("#addPay").addEventListener("click", () => {
    const method = $("#payMethod").value, value = round2($("#payValue").value);
    if (!(value > 0)) return toast("Informe o valor");
    if (method === PAY_CREDIT && value > Number(cl.credit) + 0.001) return toast(`Crédito disponível: ${money(cl.credit)}`);
    c.payments.push({ method, value });
    save();
  });
  $("#changeClient").addEventListener("click", () => openForm({
    title: "Trocar cliente", values: { client: cl?.name || "" },
    fields: [{ name: "client", label: "Cliente", list: () => S.clients.map((x) => x.name), hint: "Vazio = cliente avulsa" }],
    onSave(v) {
      const nc = v.client ? findOrCreateClient(v.client) : null;
      c.clientId = nc?.id || ""; c.clientName = nc?.name || "Cliente avulsa";
      c.payments = c.payments.filter((p) => nc || (p.method !== PAY_FIADO && p.method !== PAY_CREDIT));
      c.items = c.items.filter((i) => i.kind !== "pacote_uso" || S.clientPackages.find((x) => x.id === i.refId)?.clientId === c.clientId);
      c.pointsUsed = 0;
      save();
    },
  }));
  $("#cancelCmd").addEventListener("click", () => {
    if (!confirm(`Cancelar a comanda #${c.number}?`)) return;
    c.status = "cancelada";
    S.appts.forEach((a) => { if (a.comandaId === c.id) a.comandaId = ""; });
    persist(); go("comandas"); toast("Comanda cancelada");
  });
  $("#closeCmd").addEventListener("click", () => {
    const err = closeComanda(c);
    if (err) return toast(err);
    persist(); render();
    toast(`Comanda #${c.number} fechada ✓`);
  });
}

// Fecha a comanda e aplica todos os efeitos (financeiro, estoque, pacotes, pontos, comissões)
function closeComanda(c) {
  const t = comandaTotals(c);
  const cl = clientById(c.clientId);
  if (!c.items.length) return "Adicione pelo menos um item";
  if (t.remaining > 0.009) return `Falta receber ${money(t.remaining)}`;
  let change = round2(-t.remaining);
  const cashPaid = sum(c.payments.filter((p) => p.method === "Dinheiro"), (p) => p.value);
  if (change > 0.009 && cashPaid < change) return "Troco só é possível com pagamento em dinheiro. Ajuste os valores.";
  if (c.payments.some((p) => p.method === PAY_CREDIT) && sum(c.payments.filter((p) => p.method === PAY_CREDIT), (p) => p.value) > Number(cl?.credit || 0) + 0.001) return "Crédito da cliente insuficiente";
  for (const i of c.items.filter((x) => x.kind === "produto")) {
    const p = productById(i.refId);
    if (p && Number(p.qty) < i.qty) return `Estoque insuficiente de ${p.name} (${num(p.qty)})`;
  }

  const fx = { credit: 0, stock: [], pkgCreated: [], pkgUsed: [], points: 0, appts: [] };
  // pagamentos (o troco sai do dinheiro)
  const payments = c.payments.map((p) => ({ ...p }));
  if (change > 0.009) {
    for (const p of payments.filter((x) => x.method === "Dinheiro")) { const d = Math.min(p.value, change); p.value = round2(p.value - d); change = round2(change - d); }
  }
  const desc = `Comanda #${c.number} · ${c.clientName}`;
  const hasService = c.items.some((i) => i.kind === "servico" || i.kind === "pacote_uso");
  payments.filter((p) => p.value > 0).forEach((p) => {
    if (p.method === PAY_CREDIT) { cl.credit = round2(Number(cl.credit) - p.value); fx.credit += p.value; return; }
    addFinance({
      type: "in", date: c.date, value: p.value, method: p.method === PAY_FIADO ? "" : p.method, comandaId: c.id, clientId: c.clientId, source: "comanda",
      cat: c.items.every((i) => i.kind === "pacote_venda") ? "Pacotes" : hasService ? "Serviços" : "Venda de produtos",
      desc: p.method === PAY_FIADO ? `Fiado · ${desc}` : desc, paid: p.method !== PAY_FIADO, due: p.method === PAY_FIADO ? addDays(c.date, 30) : c.date,
    });
  });

  // comissões: base proporcional após descontos gerais e (opcional) taxas de cartão
  const discRatio = t.subtotal > 0 ? (t.discount + t.pointsValue) / t.subtotal : 0;
  const totalPaid = sum(payments, (p) => p.value) || 1;
  const feeRatio = S.settings.commissionAfterFees ? sum(payments, (p) => p.value * (Number(S.settings.fees[p.method]) || 0) / 100) / totalPaid : 0;

  c.items.forEach((i) => {
    let base = (i.qty * i.unitPrice - (Number(i.discount) || 0)) * (1 - discRatio) * (1 - feeRatio);
    if (i.kind === "produto") {
      const p = productById(i.refId);
      if (p) { p.qty = round2(Number(p.qty) - i.qty); fx.stock.push({ productId: p.id, qty: i.qty }); S.moves.push({ id: uid(), date: c.date, productId: p.id, productName: p.name, type: "venda", qty: i.qty, total: round2(i.qty * i.unitPrice), comandaId: c.id }); }
    }
    if (i.kind === "servico" || i.kind === "pacote_uso") {
      const svcId = i.kind === "servico" ? i.refId : S.clientPackages.find((x) => x.id === i.refId)?.serviceId;
      (serviceById(svcId)?.consumes || []).forEach((u) => {
        const p = productById(u.productId);
        if (!p || !(Number(u.amount) > 0)) return;
        const units = round2((Number(u.amount) * i.qty) / (Number(p.content) || 1) * 1000) / 1000;
        p.qty = Math.round((Number(p.qty) - units) * 1000) / 1000;
        fx.stock.push({ productId: p.id, qty: units });
        S.moves.push({ id: uid(), date: c.date, productId: p.id, productName: p.name, type: "uso", qty: units, total: 0, comandaId: c.id, note: `${num(Number(u.amount) * i.qty)} ${p.measure || ""} · ${i.name}` });
      });
    }
    if (i.kind === "pacote_uso") {
      const cp = S.clientPackages.find((x) => x.id === i.refId);
      if (cp) { cp.used += i.qty; fx.pkgUsed.push({ id: cp.id, qty: i.qty }); base = (cp.price / cp.total) * i.qty * (1 - feeRatio); }
    }
    if (i.kind === "pacote_venda") {
      const pk = packageById(i.refId);
      if (pk) {
        const cp = { id: uid(), clientId: c.clientId, packageId: pk.id, name: pk.name, serviceId: pk.serviceId, total: Number(pk.sessions), used: 0, price: round2(base / (1 - feeRatio || 1)), soldAt: c.date, expires: pk.validityDays ? addDays(c.date, Number(pk.validityDays)) : "", comandaId: c.id };
        S.clientPackages.push(cp); fx.pkgCreated.push(cp.id);
      }
    }
    i.pct = commissionPctFor(i.kind, i.refId, i.proId);
    i.commissionBase = round2(base);
    i.commission = round2((base * i.pct) / 100);
    if (i.apptId) { const a = S.appts.find((x) => x.id === i.apptId); if (a) { fx.appts.push({ id: a.id, status: a.status }); a.status = "concluido"; a.comandaId = c.id; } }
  });

  // fidelidade
  if (cl && S.settings.loyalty.enabled) {
    const earnBase = sum(payments.filter((p) => p.method !== PAY_CREDIT && p.method !== PAY_FIADO), (p) => p.value);
    const earned = Math.floor(earnBase * Number(S.settings.loyalty.pointsPerReal || 0));
    fx.points = earned - (Number(c.pointsUsed) || 0);
    cl.points = Math.max(0, (Number(cl.points) || 0) + fx.points);
    c.pointsEarned = earned;
  }

  c.effects = fx;
  c.paymentsNet = payments.filter((p) => p.value > 0);
  c.total = t.total;
  c.change = round2(-t.remaining);
  c.status = "fechada";
  c.closedAt = Date.now();
  return null;
}

function revertComanda(c) {
  const fx = c.effects || {};
  const cl = clientById(c.clientId);
  S.finance = S.finance.filter((f) => f.comandaId !== c.id);
  if (cl && fx.credit) cl.credit = round2(Number(cl.credit) + fx.credit);
  if (cl && fx.points) cl.points = Math.max(0, (Number(cl.points) || 0) - fx.points);
  (fx.stock || []).forEach((s) => { const p = productById(s.productId); if (p) p.qty = Math.round((Number(p.qty) + s.qty) * 1000) / 1000; });
  S.moves = S.moves.filter((m) => m.comandaId !== c.id);
  S.clientPackages = S.clientPackages.filter((p) => !(fx.pkgCreated || []).includes(p.id));
  (fx.pkgUsed || []).forEach((u) => { const p = S.clientPackages.find((x) => x.id === u.id); if (p) p.used = Math.max(0, p.used - u.qty); });
  (fx.appts || []).forEach((x) => { const a = S.appts.find((y) => y.id === x.id); if (a) a.status = x.status === "concluido" ? "agendado" : x.status; });
  c.items.forEach((i) => { delete i.commission; delete i.commissionBase; delete i.pct; });
  c.effects = null;
  c.paymentsNet = null;
  c.pointsEarned = 0;
}

function printReceipt(c) {
  const t = comandaTotals(c);
  const w = window.open("", "_blank", "width=380,height=640");
  if (!w) return toast("Permita pop-ups para imprimir o recibo");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Recibo #${c.number}</title>
    <style>body{font-family:monospace;font-size:13px;padding:16px;max-width:320px;margin:auto}h1{font-size:16px;text-align:center;margin:0}
    .c{text-align:center}.r{display:flex;justify-content:space-between;gap:8px}hr{border:0;border-top:1px dashed #999;margin:8px 0}</style></head><body>
    <h1>${esc(S.settings.salonName)}</h1><p class="c">Comanda #${c.number}<br>${fmtDateTime(c.closedAt || Date.now())}</p>
    <p>Cliente: ${esc(c.clientName)}</p><hr>
    ${c.items.map((i) => `<div class="r"><span>${num(i.qty)}x ${esc(i.name)}</span><span>${money(i.qty * i.unitPrice - (Number(i.discount) || 0))}</span></div><small>${esc(proName(i.proId))}</small>`).join("")}
    <hr><div class="r"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
    ${t.discount ? `<div class="r"><span>Desconto</span><span>- ${money(t.discount)}</span></div>` : ""}
    ${t.pointsValue ? `<div class="r"><span>Pontos</span><span>- ${money(t.pointsValue)}</span></div>` : ""}
    <div class="r"><b>TOTAL</b><b>${money(t.total)}</b></div><hr>
    ${c.payments.map((p) => `<div class="r"><span>${esc(p.method)}</span><span>${money(p.value)}</span></div>`).join("")}
    ${c.change > 0 ? `<div class="r"><span>Troco</span><span>${money(c.change)}</span></div>` : ""}
    <hr><p class="c">Obrigada pela preferência! 🌿</p>
    <script>window.onload=()=>{window.print()}<\/script></body></html>`);
  w.document.close();
}

// =========================================================
// CAIXA
// =========================================================
function cashSummary(cs) {
  const end = cs.closedAt || Date.now();
  const entries = S.finance.filter((f) => f.paid && (f.paidTs || f.createdAt) >= cs.openedAt && (f.paidTs || f.createdAt) <= end);
  const byMethod = {};
  entries.filter((f) => f.type === "in").forEach((f) => { byMethod[f.method || "—"] = (byMethod[f.method || "—"] || 0) + Number(f.value); });
  const cashIn = sum(entries.filter((f) => f.type === "in" && f.method === "Dinheiro"), (f) => f.value);
  const cashOut = sum(entries.filter((f) => f.type === "out" && f.method === "Dinheiro"), (f) => f.value);
  const sangria = sum(cs.moves.filter((m) => m.type === "sangria"), (m) => m.value);
  const suprimento = sum(cs.moves.filter((m) => m.type === "suprimento"), (m) => m.value);
  return {
    entries, byMethod, cashIn, cashOut, sangria, suprimento,
    totalIn: sum(entries.filter((f) => f.type === "in"), (f) => f.value),
    totalOut: sum(entries.filter((f) => f.type === "out"), (f) => f.value),
    expected: round2(Number(cs.openValue) + cashIn - cashOut - sangria + suprimento),
  };
}

function renderCash(view) {
  const cs = openCash();
  const history = S.cash.filter((c) => c.closedAt).sort((a, b) => b.openedAt - a.openedAt).slice(0, 20);
  let html = "";
  if (!cs) {
    topAction(`<button class="btn">Abrir caixa</button>`, openCashForm);
    html += `<div class="card card-pad cash-closed"><span>🔒</span><h2>Caixa fechado</h2><p class="muted">Abra o caixa no início do dia informando o valor em dinheiro na gaveta.</p>
      <button class="btn" id="openCashBtn">Abrir caixa</button></div>`;
  } else {
    const s = cashSummary(cs);
    topAction(`<button class="btn btn-light">− Sangria</button>`, () => openCashMove("sangria"));
    topAction(`<button class="btn btn-light">+ Suprimento</button>`, () => openCashMove("suprimento"));
    topAction(`<button class="btn">Fechar caixa</button>`, () => closeCashForm(cs));
    html += `
      <p class="muted" style="margin-bottom:1rem">Caixa aberto em <b>${fmtDateTime(cs.openedAt)}</b> por ${esc(cs.user || "—")}</p>
      <div class="stats">
        <div class="stat"><small>Valor inicial</small><strong>${money(cs.openValue)}</strong></div>
        <div class="stat pos"><small>Entradas (todas as formas)</small><strong>${money(s.totalIn)}</strong></div>
        <div class="stat neg"><small>Saídas</small><strong>${money(s.totalOut + s.sangria)}</strong></div>
        <div class="stat"><small>Dinheiro esperado na gaveta</small><strong>${money(s.expected)}</strong></div>
      </div>
      <div class="grid-2">
        <div class="card card-pad"><h3>Entradas por forma de pagamento</h3>${barsHTML(Object.entries(s.byMethod).sort((a, b) => b[1] - a[1]), money)}</div>
        <div class="card card-pad"><h3>Dinheiro</h3><table><tbody>
          <tr><td>Valor inicial</td><td class="num">${money(cs.openValue)}</td></tr>
          <tr><td>+ Recebido em dinheiro</td><td class="num">${money(s.cashIn)}</td></tr>
          <tr><td>+ Suprimentos</td><td class="num">${money(s.suprimento)}</td></tr>
          <tr><td>− Sangrias</td><td class="num">${money(s.sangria)}</td></tr>
          <tr><td>− Despesas pagas em dinheiro</td><td class="num">${money(s.cashOut)}</td></tr>
          <tr style="background:var(--g50)"><td><b>Esperado</b></td><td class="num"><b>${money(s.expected)}</b></td></tr>
        </tbody></table></div>
      </div>
      <div class="section-title"><h2>Movimentos deste caixa</h2></div>
      ${s.entries.length || cs.moves.length ? `<div class="card table-wrap"><table>
        <thead><tr><th>Hora</th><th>Descrição</th><th>Forma</th><th class="num">Valor</th></tr></thead>
        <tbody>${[...s.entries.map((f) => ({ at: f.createdAt, desc: f.desc, method: f.method, v: f.type === "in" ? f.value : -f.value })),
          ...cs.moves.map((m) => ({ at: m.at, desc: `${m.type === "sangria" ? "Sangria" : "Suprimento"}${m.desc ? " · " + m.desc : ""}`, method: "Dinheiro", v: m.type === "sangria" ? -m.value : m.value }))]
          .sort((a, b) => b.at - a.at).map((r) => `<tr><td>${fmtDateTime(r.at)}</td><td>${esc(r.desc)}</td><td class="muted">${esc(r.method) || "—"}</td>
          <td class="num" style="color:${r.v >= 0 ? "var(--g700)" : "var(--red)"};font-weight:600">${r.v >= 0 ? "+" : "−"} ${money(Math.abs(r.v))}</td></tr>`).join("")}</tbody></table></div>`
        : emptyHTML("🪙", "Nenhum movimento ainda.")}`;
  }
  html += `<div class="section-title"><h2>Histórico de caixas</h2></div>
    ${history.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Abertura</th><th>Fechamento</th><th class="num">Inicial</th><th class="num">Entradas</th><th class="num">Esperado</th><th class="num">Contado</th><th class="num">Diferença</th></tr></thead>
      <tbody>${history.map((h) => { const s = cashSummary(h); const diff = round2(Number(h.counted) - s.expected); return `<tr>
        <td>${fmtDateTime(h.openedAt)}</td><td>${fmtDateTime(h.closedAt)}</td><td class="num">${money(h.openValue)}</td><td class="num">${money(s.totalIn)}</td>
        <td class="num">${money(s.expected)}</td><td class="num">${money(h.counted)}</td>
        <td class="num"><span class="pill ${Math.abs(diff) < 0.01 ? "pill-green" : diff > 0 ? "pill-blue" : "pill-red"}">${diff > 0 ? "+" : ""}${money(diff)}</span></td></tr>`; }).join("")}</tbody></table></div>`
      : `<p class="muted">Nenhum caixa fechado ainda.</p>`}`;
  view.innerHTML = html;
  $("#openCashBtn")?.addEventListener("click", openCashForm);
}

function openCashForm() {
  openForm({
    title: "Abrir caixa", values: { openValue: S.cash.filter((c) => c.closedAt).slice(-1)[0]?.counted ?? 0 },
    fields: [{ name: "openValue", label: "Dinheiro na gaveta (R$)", type: "number", step: "0.01", min: 0, required: true }],
    saveLabel: "Abrir caixa",
    onSave(v) { S.cash.push({ id: uid(), openedAt: Date.now(), openValue: Number(v.openValue) || 0, moves: [], user: currentUser().name }); persist(); render(); toast("Caixa aberto 🪙"); },
  });
}
function openCashMove(type) {
  openForm({
    title: type === "sangria" ? "Sangria (retirada)" : "Suprimento (reforço)", values: {},
    fields: [{ name: "value", label: "Valor (R$)", type: "number", step: "0.01", min: 0, required: true }, { name: "desc", label: "Motivo" }],
    onSave(v) { if (!(v.value > 0)) { markError("value"); return false; } openCash().moves.push({ type, value: Number(v.value), desc: v.desc, at: Date.now() }); persist(); render(); toast("Movimento registrado"); },
  });
}
function closeCashForm(cs) {
  const s = cashSummary(cs);
  openForm({
    title: "Fechar caixa", values: { counted: s.expected },
    fields: [
      { type: "html", html: `<div class="info-box">Dinheiro esperado na gaveta: <b>${money(s.expected)}</b></div>` },
      { name: "counted", label: "Dinheiro contado (R$)", type: "number", step: "0.01", min: 0, required: true },
    ],
    saveLabel: "Fechar caixa",
    onSave(v) {
      cs.counted = Number(v.counted) || 0; cs.closedAt = Date.now();
      const diff = round2(cs.counted - s.expected);
      persist(); render();
      toast(Math.abs(diff) < 0.01 ? "Caixa fechado sem diferença ✓" : `Caixa fechado · diferença de ${money(diff)}`);
    },
  });
}

VIEWS.comandas = { title: "Comandas", render: renderComandas };
VIEWS.caixa = { title: "Caixa", render: renderCash };
