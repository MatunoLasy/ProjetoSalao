/* =========================================================
   Financeiro (contas a pagar/receber, fluxo), Comissões,
   Estoque (com consumo fracionado) e Relatórios
   ========================================================= */

// =========================================================
// FINANCEIRO
// =========================================================
const finFilter = { month: monthOf(todayISO()), tab: "lancamentos", type: "all", q: "" };

function receiveEntry(f, after) {
  if (!f) return;
  openForm({
    title: f.type === "in" ? "Registrar recebimento" : "Registrar pagamento",
    values: { method: f.method || "Pix", paidAt: todayISO(), value: f.value },
    fields: [
      { type: "html", html: `<div class="info-box">${esc(f.desc)} · vencimento ${fmtDate(f.due)}</div>` },
      { name: "value", label: "Valor (R$)", type: "number", step: "0.01", min: 0, required: true },
      { name: "paidAt", label: f.type === "in" ? "Recebido em" : "Pago em", type: "date", required: true },
      { name: "method", label: "Forma", type: "select", options: PAYMENTS },
    ],
    onSave(v) {
      const value = round2(v.value);
      if (!(value > 0)) { markError("value"); return false; }
      if (value < f.value - 0.009) {
        // pagamento parcial: o restante continua em aberto
        S.finance.push({ ...f, id: uid(), value: round2(f.value - value), createdAt: Date.now() });
      }
      Object.assign(f, { value, paid: true, paidAt: v.paidAt, method: v.method, paidTs: Date.now() });
      persist(); render(); after?.();
      toast(f.type === "in" ? "Recebimento registrado 💰" : "Pagamento registrado ✓");
    },
  });
}

function renderFinance(view) {
  topAction(`<button class="btn btn-light">${plusIcon}<span>Despesa</span></button>`, () => openEntry({ type: "out" }));
  topAction(`<button class="btn">${plusIcon}<span>Receita</span></button>`, () => openEntry({ type: "in" }));

  const m = finFilter.month;
  const inMonth = (f) => monthOf(f.paid ? f.paidAt || f.date : f.due) === m;
  const paidMonth = S.finance.filter((f) => f.paid && monthOf(f.paidAt || f.date) === m);
  const recIn = sum(paidMonth.filter((f) => f.type === "in"), (f) => f.value);
  const recOut = sum(paidMonth.filter((f) => f.type === "out"), (f) => f.value);
  const pendIn = S.finance.filter((f) => !f.paid && f.type === "in");
  const pendOut = S.finance.filter((f) => !f.paid && f.type === "out");
  const overdue = (f) => !f.paid && f.due < todayISO();

  let body = "";
  if (finFilter.tab === "lancamentos") {
    const list = S.finance.filter(inMonth)
      .filter((f) => finFilter.type === "all" || f.type === finFilter.type)
      .filter((f) => !finFilter.q || norm(f.desc + f.cat).includes(norm(finFilter.q)))
      .sort((a, b) => (b.paidAt || b.due).localeCompare(a.paidAt || a.due));
    const groupBy = (arr, key) => {
      const g = {};
      arr.forEach((f) => { g[f[key] || "—"] = (g[f[key] || "—"] || 0) + Number(f.value); });
      return Object.entries(g).sort((a, b) => b[1] - a[1]);
    };
    body = `
      <div class="grid-2">
        <div class="card card-pad"><h3>Receitas por forma de pagamento</h3>${barsHTML(groupBy(paidMonth.filter((f) => f.type === "in"), "method"), money)}</div>
        <div class="card card-pad"><h3>Despesas por categoria</h3>${barsHTML(groupBy(paidMonth.filter((f) => f.type === "out"), "cat"), money)}</div>
      </div>
      <div class="section-title"><h2>Lançamentos de ${fmtMonth(m)}</h2>
        <div style="display:flex;gap:.5rem">${tabsHTML("finType", [["all", "Todos"], ["in", "Receitas"], ["out", "Despesas"]], finFilter.type)}
        <input type="search" class="input" id="finQ" placeholder="Buscar…" value="${esc(finFilter.q)}" /></div></div>
      ${entriesTable(list)}`;
  } else if (finFilter.tab === "receber" || finFilter.tab === "pagar") {
    const list = (finFilter.tab === "receber" ? pendIn : pendOut).sort((a, b) => a.due.localeCompare(b.due));
    body = list.length ? `<div class="toolbar">${searchHTML("fin-" + finFilter.tab, "Buscar por descrição, cliente ou categoria…", "[data-row]")}</div>` + entriesTable(list, true) : emptyHTML("✅", finFilter.tab === "receber" ? "Nada a receber. Fiados das comandas aparecem aqui." : "Nenhuma conta a pagar em aberto.");
  } else {
    // fluxo de caixa diário do mês
    const [y, mo] = m.split("-").map(Number);
    const daysIn = new Date(y, mo, 0).getDate();
    let acc = 0;
    const rows = [];
    for (let d = 1; d <= daysIn; d++) {
      const iso = `${m}-${pad(d)}`;
      const ins = sum(S.finance.filter((f) => f.type === "in" && (f.paid ? f.paidAt === iso : f.due === iso)), (f) => f.value);
      const outs = sum(S.finance.filter((f) => f.type === "out" && (f.paid ? f.paidAt === iso : f.due === iso)), (f) => f.value);
      acc += ins - outs;
      rows.push({ iso, ins, outs, acc });
    }
    body = `
      <div class="card card-pad"><h3>Entradas por dia</h3>${columnsHTML(rows.map((r) => [String(Number(r.iso.slice(8))), r.ins]), money)}</div>
      <div class="section-title"><h2>Fluxo de caixa · ${fmtMonth(m)}</h2><span class="muted">Inclui lançamentos previstos (a pagar/receber pelo vencimento)</span></div>
      <div class="card table-wrap"><table>
        <thead><tr><th>Dia</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo do dia</th><th class="num">Acumulado</th></tr></thead>
        <tbody>${rows.filter((r) => r.ins || r.outs).map((r) => `<tr><td>${fmtDate(r.iso)}${r.iso > todayISO() ? ' <span class="pill pill-amber">previsto</span>' : ""}</td>
          <td class="num" style="color:var(--g700)">${money(r.ins)}</td><td class="num" style="color:var(--red)">${money(r.outs)}</td>
          <td class="num">${money(r.ins - r.outs)}</td><td class="num"><b>${money(r.acc)}</b></td></tr>`).join("") || `<tr><td colspan="5" class="empty">Sem movimentos no mês.</td></tr>`}</tbody></table></div>`;
  }

  view.innerHTML = `
    <div class="toolbar">
      <input type="month" id="finMonth" value="${m}" />
      ${tabsHTML("finTab", [["lancamentos", "Lançamentos"], ["receber", `A receber (${pendIn.length})`], ["pagar", `A pagar (${pendOut.length})`], ["fluxo", "Fluxo de caixa"]], finFilter.tab)}
    </div>
    <div class="stats">
      <div class="stat pos"><small>Recebido · ${fmtMonth(m)}</small><strong>${money(recIn)}</strong></div>
      <div class="stat neg"><small>Pago</small><strong>${money(recOut)}</strong></div>
      <div class="stat ${recIn - recOut >= 0 ? "pos" : "neg"}"><small>Saldo do mês</small><strong>${money(recIn - recOut)}</strong></div>
      <div class="stat"><small>A receber (total)</small><strong>${money(sum(pendIn, (f) => f.value))}</strong></div>
      <div class="stat"><small>A pagar (total)</small><strong>${money(sum(pendOut, (f) => f.value))}</strong></div>
      <div class="stat ${[...pendIn, ...pendOut].some(overdue) ? "neg" : ""}"><small>Vencidas</small><strong>${[...pendIn, ...pendOut].filter(overdue).length}</strong></div>
    </div>
    ${body}`;

  $("#finMonth").addEventListener("change", (e) => { if (e.target.value) { finFilter.month = e.target.value; render(); } });
  $("#finTab").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { finFilter.tab = b.dataset.v; render(); } });
  $("#finType")?.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { finFilter.type = b.dataset.v; render(); } });
  $("#finQ")?.addEventListener("input", (e) => { finFilter.q = e.target.value; render(); const q = $("#finQ"); q.focus(); q.setSelectionRange(99, 99); });
  view.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const f = S.finance.find((x) => x.id === (b.dataset.edit || b.dataset.pay));
    if (b.dataset.edit) openEntry(f);
    if (b.dataset.pay) receiveEntry(f);
  });
}

function entriesTable(list, pending = false) {
  if (!list.length) return emptyHTML("💸", "Nenhum lançamento neste período. Comandas fechadas entram aqui automaticamente.");
  const origin = (f) => f.comandaId ? `<a class="pill pill-green" href="#comandas/${f.comandaId}">Comanda</a>` : f.source === "estoque" ? '<span class="pill pill-blue">Estoque</span>' : f.source === "comissao" ? '<span class="pill pill-amber">Comissão</span>' : f.source === "credito" ? '<span class="pill pill-blue">Crédito</span>' : f.apptId ? '<span class="pill pill-green">Agenda</span>' : '<span class="pill pill-gray">Manual</span>';
  return `<div class="card table-wrap"><table>
    <thead><tr><th>${pending ? "Vencimento" : "Data"}</th><th>Descrição</th><th>Categoria</th><th>Forma</th><th>Origem</th><th>Situação</th><th class="num">Valor</th><th></th></tr></thead>
    <tbody>${list.map((f) => `<tr data-row data-search="${esc(clientById(f.clientId)?.name || "")}">
      <td>${fmtDate(f.paid ? f.paidAt || f.date : f.due)}</td>
      <td style="white-space:normal">${esc(f.desc)}${f.recurId ? ' <span class="muted" title="Recorrente">↻</span>' : ""}</td>
      <td class="muted">${esc(f.cat)}</td>
      <td class="muted">${esc(f.method) || "—"}</td>
      <td>${origin(f)}</td>
      <td>${f.paid ? `<span class="pill pill-green">${f.type === "in" ? "Recebido" : "Pago"}</span>` : f.due < todayISO() ? '<span class="pill pill-red">Vencido</span>' : '<span class="pill pill-amber">Em aberto</span>'}</td>
      <td class="num" style="color:${f.type === "in" ? "var(--g700)" : "var(--red)"};font-weight:600">${f.type === "in" ? "+" : "−"} ${money(f.value)}</td>
      <td class="actions">${!f.paid ? `<button class="btn btn-sm" data-pay="${f.id}">${f.type === "in" ? "Receber" : "Pagar"}</button>` : ""}
        ${f.comandaId && f.paid ? "" : `<button class="btn btn-light btn-sm" data-edit="${f.id}">Editar</button>`}</td>
    </tr>`).join("")}</tbody></table></div>`;
}

function openEntry(f = {}) {
  const editing = !!f.id;
  const catsFor = (t) => (t === "in" ? CATS_IN : CATS_OUT);
  const type = f.type || "out";
  openForm({
    title: editing ? "Editar lançamento" : type === "in" ? "Nova receita" : "Nova despesa",
    values: { type, date: f.date || todayISO(), due: f.due || f.date || todayISO(), desc: f.desc, cat: f.cat || catsFor(type)[0], method: f.method || "Pix", value: f.value ?? "", paid: editing ? (f.paid ? "1" : "0") : "1", repeat: 1 },
    fields: [
      { name: "type", label: "Tipo", type: "chips", full: true, options: [{ value: "in", label: "⬆ Receita" }, { value: "out", label: "⬇ Despesa" }] },
      { name: "desc", label: "Descrição", required: true, full: true },
      { name: "value", label: "Valor (R$)", type: "number", step: "0.01", min: 0, required: true },
      { name: "cat", label: "Categoria", type: "select", options: () => catsFor(type) },
      { name: "paid", label: "Situação", type: "select", options: [{ value: "1", label: type === "in" ? "Já recebido" : "Já pago" }, { value: "0", label: "Em aberto (agendar)" }] },
      { name: "due", label: "Data / vencimento", type: "date", required: true },
      { name: "method", label: "Forma de pagamento", type: "select", options: PAYMENTS },
      ...(editing ? [] : [{ name: "repeat", label: "Repetir mensalmente (nº de meses)", type: "number", min: 1, max: 36, step: "1", hint: "Ex.: aluguel = 12" }]),
    ],
    onChange(name, v) {
      if (name === "type") $('[name="cat"]').innerHTML = catsFor(v.type).map((c) => `<option>${esc(c)}</option>`).join("");
    },
    onSave(v) {
      if (!(Number(v.value) > 0)) { markError("value"); return false; }
      const paid = v.paid === "1";
      const data = { type: v.type, date: v.due, due: v.due, desc: v.desc, cat: v.cat, method: v.method, value: Number(v.value), paid, paidAt: paid ? v.due : null };
      if (editing) Object.assign(S.finance.find((x) => x.id === f.id), data);
      else {
        const n = Math.max(1, Math.min(36, Number(v.repeat) || 1));
        const recurId = n > 1 ? uid() : undefined;
        for (let i = 0; i < n; i++) {
          const due = addMonths(v.due, i);
          addFinance({ ...data, date: due, due, paid: i === 0 ? paid : false, paidAt: i === 0 && paid ? due : null, recurId, desc: n > 1 ? `${v.desc} (${i + 1}/${n})` : v.desc });
        }
      }
      finFilter.month = monthOf(v.due);
      persist(); render();
      toast("Lançamento salvo 💰");
    },
    onDelete: editing ? () => {
      if (!confirm("Excluir este lançamento?")) return false;
      S.finance = S.finance.filter((x) => x.id !== f.id);
      persist(); render();
    } : null,
  });
}

// =========================================================
// COMISSÕES
// =========================================================
const comFilter = { from: monthOf(todayISO()) + "-01", to: todayISO(), pro: "" };

function commissionItems(from, to) {
  const out = [];
  S.comandas.filter((c) => c.status === "fechada" && c.date >= from && c.date <= to).forEach((c) => {
    c.items.forEach((i) => {
      if (!i.commission && (!i.commissionBase || i.kind === "pacote_venda")) return;
      const share = i.proId2 ? 0.5 : 1;
      [[i.proId, share], ...(i.proId2 ? [[i.proId2, share]] : [])].forEach(([proId, sh]) => {
        out.push({ proId, date: c.date, comanda: c, item: i, base: round2(i.commissionBase * sh), pct: i.pct, value: round2(i.commission * sh), split: !!i.proId2 });
      });
    });
  });
  return out;
}

function renderCommissions(view) {
  const mine = myProId();
  if (mine) comFilter.pro = mine;
  const items = commissionItems(comFilter.from, comFilter.to).filter((x) => !mine || x.proId === mine);
  const paidIn = (proId) => sum(S.finance.filter((f) => f.type === "out" && f.source === "comissao" && f.proId === proId && f.paid && f.periodFrom === comFilter.from && f.periodTo === comFilter.to), (f) => f.value);
  const withItems = S.pros.filter((p) => items.some((x) => x.proId === p.id));
  const pros = mine ? S.pros.filter((p) => p.id === mine) : withItems.length ? withItems : S.pros.filter((p) => p.active);
  const rows = pros.map((p) => {
    const mineItems = items.filter((x) => x.proId === p.id);
    const value = sum(mineItems, (x) => x.value);
    const paid = paidIn(p.id);
    return { p, count: mineItems.length, base: sum(mineItems, (x) => x.base), value, paid, due: round2(value - paid) };
  }).sort((a, b) => b.value - a.value);
  const detail = comFilter.pro ? items.filter((x) => x.proId === comFilter.pro).sort((a, b) => b.date.localeCompare(a.date)) : [];

  view.innerHTML = `
    <div class="toolbar">
      <label class="muted">De <input type="date" id="comFrom" value="${comFilter.from}" /></label>
      <label class="muted">até <input type="date" id="comTo" value="${comFilter.to}" /></label>
      ${mine ? "" : `<select id="comPro"><option value="">Todas as profissionais</option>${S.pros.map((p) => `<option value="${p.id}" ${comFilter.pro === p.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>`}
      ${mine ? "" : searchHTML("comissoes", "Buscar profissional…", "[data-row]")}
    </div>
    <div class="stats">
      <div class="stat"><small>Itens comissionados</small><strong>${items.length}</strong></div>
      <div class="stat"><small>Base de cálculo</small><strong>${money(sum(rows, (r) => r.base))}</strong></div>
      <div class="stat"><small>Comissões geradas</small><strong>${money(sum(rows, (r) => r.value))}</strong></div>
      <div class="stat ${sum(rows, (r) => r.due) > 0 ? "neg" : "pos"}"><small>A pagar</small><strong>${money(sum(rows, (r) => Math.max(0, r.due)))}</strong></div>
    </div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Profissional</th><th class="num">Itens</th><th class="num">Base</th><th class="num">Comissão</th><th class="num">Pago</th><th class="num">A pagar</th><th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr data-row class="${comFilter.pro === r.p.id ? "row-active" : ""}">
        <td>${avatarHTML(r.p)}<b>${esc(r.p.name)}</b> <span class="muted">${r.p.commission || 0}%</span></td>
        <td class="num">${r.count}</td><td class="num">${money(r.base)}</td><td class="num"><b>${money(r.value)}</b></td>
        <td class="num">${money(r.paid)}</td><td class="num">${r.due > 0.009 ? `<b style="color:var(--red)">${money(r.due)}</b>` : '<span class="pill pill-green">Em dia</span>'}</td>
        <td class="actions"><button class="btn btn-light btn-sm" data-detail="${r.p.id}">Detalhar</button>
          ${isAdmin() && r.due > 0.009 ? `<button class="btn btn-sm" data-paycom="${r.p.id}">Pagar</button>` : ""}</td>
      </tr>`).join("")}
      <tr style="background:var(--g50)"><td><b>Total</b></td><td class="num"><b>${items.length}</b></td><td class="num"><b>${money(sum(rows, (r) => r.base))}</b></td><td class="num"><b>${money(sum(rows, (r) => r.value))}</b></td><td class="num"><b>${money(sum(rows, (r) => r.paid))}</b></td><td class="num"><b>${money(sum(rows, (r) => Math.max(0, r.due)))}</b></td><td></td></tr>
      </tbody></table></div>
    <p class="muted" style="margin-top:.6rem;font-size:.8rem">Regras: % do serviço (se definida em Serviços) → senão % padrão da profissional. Produtos usam a % de produtos. Serviço dividido = metade para cada.
      ${S.settings.commissionAfterFees ? "Taxas de cartão são descontadas da base." : ""} Descontos da comanda reduzem a base proporcionalmente.</p>
    ${comFilter.pro ? `<div class="section-title"><h2>Detalhe · ${esc(proName(comFilter.pro))}</h2><button class="btn btn-light btn-sm no-print" id="printCom">Imprimir</button></div>
      ${detail.length ? `<div class="card table-wrap"><table>
        <thead><tr><th>Data</th><th>Comanda</th><th>Cliente</th><th>Item</th><th class="num">Base</th><th class="num">%</th><th class="num">Comissão</th></tr></thead>
        <tbody>${detail.map((x) => `<tr><td>${fmtDate(x.date)}</td><td><a class="link" href="#comandas/${x.comanda.id}">#${x.comanda.number}</a></td><td>${esc(x.comanda.clientName)}</td>
          <td>${esc(x.item.name)}${x.split ? ' <span class="pill pill-amber">dividido</span>' : ""}</td><td class="num">${money(x.base)}</td><td class="num">${x.pct}%</td><td class="num"><b>${money(x.value)}</b></td></tr>`).join("")}</tbody></table></div>`
        : emptyHTML("💚", "Sem comissões no período.")}` : ""}`;

  $("#comFrom").addEventListener("change", (e) => { comFilter.from = e.target.value || comFilter.from; render(); });
  $("#comTo").addEventListener("change", (e) => { comFilter.to = e.target.value || comFilter.to; render(); });
  $("#comPro")?.addEventListener("change", (e) => { comFilter.pro = e.target.value; render(); });
  $("#printCom")?.addEventListener("click", () => window.print());
  view.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.detail) { comFilter.pro = b.dataset.detail; render(); }
    if (b.dataset.paycom) {
      const r = rows.find((x) => x.p.id === b.dataset.paycom);
      openForm({
        title: `Pagar comissão · ${r.p.name}`, values: { value: r.due.toFixed(2), method: "Pix", date: todayISO() },
        fields: [
          { type: "html", html: `<div class="info-box">Período ${fmtDate(comFilter.from)} a ${fmtDate(comFilter.to)} · comissão ${money(r.value)} · já pago ${money(r.paid)}</div>` },
          { name: "value", label: "Valor (R$)", type: "number", step: "0.01", min: 0, required: true },
          { name: "date", label: "Data", type: "date", required: true },
          { name: "method", label: "Forma", type: "select", options: PAYMENTS },
        ],
        onSave(v) {
          addFinance({ type: "out", date: v.date, value: Number(v.value), method: v.method, cat: "Comissões / Salários", source: "comissao", proId: r.p.id, periodFrom: comFilter.from, periodTo: comFilter.to,
            desc: `Comissão ${r.p.name} · ${fmtDate(comFilter.from)} a ${fmtDate(comFilter.to)}` });
          persist(); render(); toast("Comissão paga 💚");
        },
      });
    }
  });
}

// =========================================================
// ESTOQUE
// =========================================================
const stockFilter = { q: "", cat: "", low: false };
const fmtQty = (p) => `${num(p.qty, 3)} ${esc(p.unit || "un")}${p.content > 1 && p.measure ? ` <small class="muted">≈ ${num(p.qty * p.content, 0)} ${esc(p.measure)}</small>` : ""}`;

function renderStock(view) {
  topAction(`<button class="btn">${plusIcon}<span>Novo produto</span></button>`, () => openProduct());
  const cats = [...new Set(S.products.map((p) => p.cat).filter(Boolean))].sort();
  const list = S.products
    .filter((p) => !stockFilter.q || norm(p.name).includes(norm(stockFilter.q)))
    .filter((p) => !stockFilter.cat || p.cat === stockFilter.cat)
    .filter((p) => !stockFilter.low || Number(p.qty) <= Number(p.min))
    .sort((a, b) => a.name.localeCompare(b.name));

  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Produtos cadastrados</small><strong>${S.products.length}</strong></div>
      <div class="stat"><small>Valor em estoque (custo)</small><strong>${money(sum(S.products, (p) => Math.max(0, p.qty) * p.cost))}</strong></div>
      <div class="stat"><small>Valor de venda</small><strong>${money(sum(S.products, (p) => Math.max(0, p.qty) * (p.price || 0)))}</strong></div>
      <div class="stat ${lowStock().length ? "neg" : ""}"><small>Estoque baixo</small><strong>${lowStock().length}</strong></div>
    </div>
    <div class="toolbar">
      <input type="search" id="stockQ" placeholder="Buscar produto…" value="${esc(stockFilter.q)}" />
      <select id="stockCat"><option value="">Todas as categorias</option>${cats.map((c) => `<option ${c === stockFilter.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <label class="muted" style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" id="stockLow" ${stockFilter.low ? "checked" : ""}/> Só estoque baixo</label>
    </div>
    ${!S.products.length ? emptyHTML("📦", "Nenhum produto cadastrado ainda.<br/>Dica: informe o <b>conteúdo por unidade</b> (ex.: 1000 ml) e, em Serviços, quanto cada serviço consome — o estoque baixa sozinho ao fechar a comanda.") : `
    <div class="card table-wrap"><table>
      <thead><tr><th>Produto</th><th>Categoria</th><th class="num">Quantidade</th><th class="num">Mínimo</th><th class="num">Custo</th><th class="num">Venda</th><th>Situação</th><th></th></tr></thead>
      <tbody>${list.map((p) => {
        const low = Number(p.qty) <= Number(p.min);
        return `<tr>
          <td>${thumbHTML(p, bottleIcon)}<b>${esc(p.name)}</b>${p.content > 1 ? `<br><small class="muted">${num(p.content, 0)} ${esc(p.measure || "")} por ${esc(p.unit || "un")}</small>` : ""}</td>
          <td class="muted">${esc(p.cat) || "—"}</td>
          <td class="num"><button class="icon-btn sm" data-dec="${p.id}" aria-label="Usar 1">−</button>
            <b style="display:inline-block;min-width:64px;text-align:center">${fmtQty(p)}</b>
            <button class="icon-btn sm" data-inc="${p.id}" aria-label="Adicionar 1">+</button></td>
          <td class="num">${p.min}</td>
          <td class="num">${money(p.cost)}</td>
          <td class="num">${Number(p.price) ? money(p.price) : "—"}</td>
          <td><span class="pill ${low ? "pill-red" : "pill-green"}">${low ? "⚠ Baixo" : "OK"}</span></td>
          <td class="actions"><button class="btn btn-light btn-sm" data-move="${p.id}">Movimentar</button><button class="btn btn-light btn-sm" data-edit="${p.id}">Editar</button></td>
        </tr>`;
      }).join("") || `<tr><td colspan="8" class="empty">Nenhum produto encontrado.</td></tr>`}</tbody></table></div>`}

    <div class="section-title"><h2>Últimas movimentações</h2></div>
    ${S.moves.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th class="num">Qtd</th><th>Obs.</th><th class="num">Valor total</th></tr></thead>
      <tbody>${S.moves.slice(-40).reverse().map((m) => `<tr>
        <td>${fmtDate(m.date)}</td><td>${esc(productById(m.productId)?.name || m.productName)}</td>
        <td><span class="pill ${{ entrada: "pill-green", uso: "pill-gray", venda: "pill-blue", ajuste: "pill-amber" }[m.type]}">${{ entrada: "Entrada", uso: "Uso no salão", venda: "Venda", ajuste: "Ajuste" }[m.type]}</span></td>
        <td class="num">${m.type === "entrada" ? "+" : "−"}${num(m.qty, 3)}</td><td class="muted">${esc(m.note || "")}</td><td class="num">${m.total ? money(m.total) : "—"}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty">Nenhuma movimentação registrada.</div>`}`;

  $("#stockQ").addEventListener("input", (e) => { stockFilter.q = e.target.value; render(); const q = $("#stockQ"); q.focus(); q.setSelectionRange(99, 99); });
  $("#stockCat").addEventListener("change", (e) => { stockFilter.cat = e.target.value; render(); });
  $("#stockLow").addEventListener("change", (e) => { stockFilter.low = e.target.checked; render(); });
  view.querySelector("tbody")?.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.edit) openProduct(productById(t.dataset.edit));
    if (t.dataset.move) openMove(productById(t.dataset.move));
    if (t.dataset.inc || t.dataset.dec) {
      const p = productById(t.dataset.inc || t.dataset.dec);
      const type = t.dataset.inc ? "entrada" : "uso";
      if (type === "uso" && Number(p.qty) < 1) return toast("Estoque insuficiente");
      p.qty = round2(Number(p.qty) + (type === "entrada" ? 1 : -1));
      S.moves.push({ id: uid(), date: todayISO(), productId: p.id, productName: p.name, type, qty: 1, total: 0 });
      persist(); render();
    }
  });
}

function openProduct(p = {}) {
  const editing = !!p.id;
  openForm({
    title: editing ? "Editar produto" : "Novo produto",
    values: { photo: p.photo, name: p.name, cat: p.cat, brand: p.brand, unit: p.unit || "un", qty: p.qty ?? 0, min: p.min ?? 2, cost: p.cost ?? "", price: p.price ?? "", content: p.content ?? 1, measure: p.measure || "ml" },
    fields: [
      { name: "photo", label: "Foto do produto", type: "photo", round: false, fallback: () => bottleIcon },
      { name: "name", label: "Nome do produto", required: true, full: true },
      { name: "cat", label: "Categoria", list: () => [...new Set(["Cabelo", "Unhas", "Pele", "Descartáveis", "Limpeza", "Revenda", ...S.products.map((x) => x.cat).filter(Boolean)])] },
      { name: "brand", label: "Marca" },
      { name: "unit", label: "Unidade de compra", type: "select", options: ["un", "frasco", "caixa", "pacote", "tubo", "pote", "galão"] },
      { name: "qty", label: "Quantidade atual", type: "number", min: 0, step: "0.001" },
      { name: "content", label: "Conteúdo por unidade", type: "number", min: 1, step: "1", hint: "Ex.: frasco de 1000 ml → 1000" },
      { name: "measure", label: "Medida do conteúdo", type: "select", options: ["ml", "g", "un", "doses", "cm"] },
      { name: "min", label: "Estoque mínimo (alerta)", type: "number", min: 0, step: "0.1" },
      { name: "cost", label: "Custo unitário (R$)", type: "number", step: "0.01", min: 0 },
      { name: "price", label: "Preço de venda (R$)", type: "number", step: "0.01", min: 0, hint: "Vazio = só uso interno" },
    ],
    onSave(v) {
      const data = { photo: v.photo, name: v.name, cat: v.cat, brand: v.brand, unit: v.unit, qty: Number(v.qty) || 0, min: Number(v.min) || 0, cost: Number(v.cost) || 0, price: Number(v.price) || 0, content: Math.max(1, Number(v.content) || 1), measure: v.measure };
      if (editing) Object.assign(productById(p.id), data); else S.products.push({ id: uid(), ...data });
      persist(); render(); toast("Produto salvo 📦");
    },
    onDelete: editing ? () => {
      if (!confirm(`Excluir "${p.name}" do estoque?`)) return false;
      S.products = S.products.filter((x) => x.id !== p.id);
      S.services.forEach((s) => { s.consumes = (s.consumes || []).filter((u) => u.productId !== p.id); });
      persist(); render();
    } : null,
  });
}

function openMove(p) {
  const unitFor = (type) => (type === "venda" ? p.price || p.cost : p.cost);
  openForm({
    title: `Movimentar · ${p.name}`,
    values: { type: "entrada", qty: 1, unitValue: p.cost || "", date: todayISO(), finance: "1", method: "Pix", paid: "1" },
    fields: [
      { name: "type", label: "Tipo de movimentação", type: "chips", full: true, options: [
        { value: "entrada", label: "➕ Entrada (compra)" }, { value: "uso", label: "✂️ Uso no salão" }, { value: "venda", label: "🛍 Venda avulsa" }, { value: "ajuste", label: "⚖️ Ajuste (perda/contagem)" }] },
      { name: "qty", label: `Quantidade (${p.unit || "un"})`, type: "number", min: 0, step: "0.001", required: true, hint: `Em estoque: ${num(p.qty, 3)}` },
      { name: "unitValue", label: "Valor unitário (R$)", type: "number", step: "0.01", min: 0 },
      { name: "date", label: "Data", type: "date", required: true },
      { name: "finance", label: "Lançar no financeiro?", type: "select", options: [{ value: "1", label: "Sim" }, { value: "0", label: "Não" }] },
      { name: "paid", label: "Situação", type: "select", options: [{ value: "1", label: "Pago / recebido" }, { value: "0", label: "Em aberto" }] },
      { name: "method", label: "Forma de pagamento", type: "select", options: PAYMENTS },
    ],
    onChange(name, v) {
      if (name === "type") {
        setValue("unitValue", unitFor(v.type) || "");
        setValue("finance", v.type === "uso" || v.type === "ajuste" ? "0" : "1");
      }
    },
    onSave(v) {
      const qty = Number(v.qty);
      if (!(qty > 0)) { markError("qty"); return false; }
      if ((v.type === "uso" || v.type === "venda" || v.type === "ajuste") && qty > Number(p.qty) + 0.0001) { markError("qty"); toast(`Só há ${num(p.qty, 3)} em estoque`); return false; }
      p.qty = Math.round((Number(p.qty) + (v.type === "entrada" ? qty : -qty)) * 1000) / 1000;
      const total = round2(qty * (Number(v.unitValue) || 0));
      S.moves.push({ id: uid(), date: v.date, productId: p.id, productName: p.name, type: v.type, qty, total });
      if (v.finance === "1" && (v.type === "entrada" || v.type === "venda") && total > 0) {
        addFinance({ type: v.type === "entrada" ? "out" : "in", date: v.date, due: v.date, method: v.method, value: total, source: "estoque", paid: v.paid === "1",
          cat: v.type === "entrada" ? "Produtos" : "Venda de produtos", desc: `${v.type === "entrada" ? "Compra" : "Venda"}: ${p.name} (${num(qty)} ${p.unit || "un"})` });
      }
      persist(); render(); toast("Estoque atualizado 📦");
    },
  });
}

// =========================================================
// RELATÓRIOS
// =========================================================
let reportMonth = monthOf(todayISO());

function renderReports(view) {
  topAction(`<button class="btn btn-light">Imprimir</button>`, () => window.print());
  const m = reportMonth;
  const cmds = S.comandas.filter((c) => c.status === "fechada" && monthOf(c.date) === m);
  const revenue = sum(cmds, (c) => c.total);
  const net = (c, i) => { const sub = sum(c.items, (x) => x.qty * x.unitPrice - (Number(x.discount) || 0)); const r = sub > 0 ? c.total / sub : 0; return (i.qty * i.unitPrice - (Number(i.discount) || 0)) * r; };
  const appts = S.appts.filter((a) => a.type !== "block" && monthOf(a.date) === m);
  const missed = appts.filter((a) => a.status === "faltou").length;
  const clientsServed = new Set(cmds.map((c) => c.clientId).filter(Boolean));
  const newClients = S.clients.filter((c) => monthOf(c.createdAt || "") === m).length;

  const byPro = {}, bySvc = {}, byProd = {}, byPay = {}, byDay = {};
  cmds.forEach((c) => {
    byDay[c.date] = (byDay[c.date] || 0) + c.total;
    (c.paymentsNet || c.payments).forEach((p) => { byPay[p.method] = (byPay[p.method] || 0) + p.value; });
    c.items.forEach((i) => {
      const v = net(c, i);
      const pros = i.proId2 ? [[i.proId, 0.5], [i.proId2, 0.5]] : [[i.proId, 1]];
      pros.forEach(([pid, sh]) => { byPro[pid] = (byPro[pid] || 0) + v * sh; });
      if (i.kind === "servico" || i.kind === "pacote_uso") { bySvc[i.name] = bySvc[i.name] || { n: 0, v: 0 }; bySvc[i.name].n += i.qty; bySvc[i.name].v += v; }
      if (i.kind === "produto") { byProd[i.name] = byProd[i.name] || { n: 0, v: 0 }; byProd[i.name].n += i.qty; byProd[i.name].v += v; }
    });
  });
  const [y, mo] = m.split("-").map(Number);
  const days = Array.from({ length: new Date(y, mo, 0).getDate() }, (_, i) => [String(i + 1), byDay[`${m}-${pad(i + 1)}`] || 0]);
  const fin = S.finance.filter((f) => f.paid && monthOf(f.paidAt || f.date) === m);
  const finIn = sum(fin.filter((f) => f.type === "in"), (f) => f.value);
  const outByCat = {};
  fin.filter((f) => f.type === "out").forEach((f) => { outByCat[f.cat] = (outByCat[f.cat] || 0) + Number(f.value); });
  const finOut = sum(Object.values(outByCat), (v) => v);
  const commissions = sum(commissionItems(`${m}-01`, `${m}-31`), (x) => x.value);
  const commissionsPaid = outByCat["Comissões / Salários"] || 0;
  const fees = sum(fin.filter((f) => f.type === "in"), (f) => (f.value * (Number(S.settings.fees[f.method]) || 0)) / 100);
  const topClients = {};
  cmds.filter((c) => c.clientId).forEach((c) => { topClients[c.clientId] = topClients[c.clientId] || { n: 0, v: 0 }; topClients[c.clientId].n++; topClients[c.clientId].v += c.total; });

  view.innerHTML = `
    <div class="toolbar"><input type="month" id="repMonth" value="${m}" /><span class="date-label" style="min-width:0">${fmtMonth(m)}</span></div>
    <div class="stats">
      <div class="stat pos"><small>Faturamento (comandas)</small><strong>${money(revenue)}</strong></div>
      <div class="stat"><small>Comandas fechadas</small><strong>${cmds.length}</strong></div>
      <div class="stat"><small>Ticket médio</small><strong>${money(cmds.length ? revenue / cmds.length : 0)}</strong></div>
      <div class="stat"><small>Clientes atendidas</small><strong>${clientsServed.size}</strong></div>
      <div class="stat"><small>Clientes novas</small><strong>${newClients}</strong></div>
      <div class="stat ${missed ? "neg" : ""}"><small>Faltas</small><strong>${missed} <small class="muted" style="font-size:.8rem">${appts.length ? Math.round((missed / appts.length) * 100) : 0}%</small></strong></div>
    </div>
    <div class="card card-pad"><h3>Faturamento por dia</h3>${columnsHTML(days, money)}</div>
    <div class="grid-2" style="margin-top:1rem">
      <div class="card card-pad"><h3>Faturamento por profissional</h3>${barsHTML(Object.entries(byPro).map(([k, v]) => [proName(k), round2(v)]).sort((a, b) => b[1] - a[1]), money)}</div>
      <div class="card card-pad"><h3>Formas de pagamento</h3>${barsHTML(Object.entries(byPay).sort((a, b) => b[1] - a[1]), money)}</div>
      <div class="card card-pad"><h3>Serviços mais realizados</h3>${barsHTML(Object.entries(bySvc).sort((a, b) => b[1].n - a[1].n).slice(0, 10).map(([k, v]) => [k, v.n]), (v) => `${v}×`)}</div>
      <div class="card card-pad"><h3>Produtos vendidos</h3>${barsHTML(Object.entries(byProd).sort((a, b) => b[1].v - a[1].v).slice(0, 10).map(([k, v]) => [`${k} (${num(v.n)})`, round2(v.v)]), money)}</div>
    </div>
    <div class="grid-2" style="margin-top:1rem">
      <div class="card card-pad"><h3>Resultado do mês (DRE simplificado)</h3>
        <table><tbody>
          <tr><td>Receitas recebidas</td><td class="num" style="color:var(--g700)">${money(finIn)}</td></tr>
          ${Object.entries(outByCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td class="muted">− ${esc(k)}</td><td class="num" style="color:var(--red)">${money(v)}</td></tr>`).join("")}
          <tr><td><b>Saldo</b></td><td class="num"><b>${money(finIn - finOut)}</b></td></tr>
          ${commissions - commissionsPaid > 0.009 ? `<tr><td class="muted">− Comissões ainda não pagas</td><td class="num muted">${money(commissions - commissionsPaid)}</td></tr>` : ""}
          ${fees > 0.009 && !outByCat["Taxas de cartão"] ? `<tr><td class="muted">− Taxas de cartão estimadas</td><td class="num muted">${money(fees)}</td></tr>` : ""}
          <tr style="background:var(--g50)"><td><b>Lucro estimado</b></td><td class="num"><b>${money(finIn - finOut - Math.max(0, commissions - commissionsPaid) - (outByCat["Taxas de cartão"] ? 0 : fees))}</b></td></tr>
        </tbody></table>
      </div>
      <div class="card card-pad"><h3>Clientes que mais gastaram</h3>
        ${Object.keys(topClients).length ? `<table><thead><tr><th>Cliente</th><th class="num">Visitas</th><th class="num">Gasto</th></tr></thead><tbody>
          ${Object.entries(topClients).sort((a, b) => b[1].v - a[1].v).slice(0, 10).map(([id, x]) => `<tr><td><a class="link" href="#clientes/${id}">${esc(clientById(id)?.name || "—")}</a></td><td class="num">${x.n}</td><td class="num">${money(x.v)}</td></tr>`).join("")}
        </tbody></table>` : `<p class="muted">Sem comandas no período.</p>`}
      </div>
    </div>`;
  $("#repMonth").addEventListener("change", (e) => { if (e.target.value) { reportMonth = e.target.value; render(); } });
}

VIEWS.financeiro = { title: "Financeiro", render: renderFinance };
VIEWS.comissoes = { title: "Comissões", render: renderCommissions };
VIEWS.estoque = { title: "Estoque", render: renderStock };
VIEWS.relatorios = { title: "Relatórios", render: renderReports };
