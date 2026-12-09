/* =========================================================
   Clientes (CRM), Lembretes / WhatsApp e Pacotes
   ========================================================= */

function clientStats(id) {
  const done = S.comandas.filter((c) => c.status === "fechada" && c.clientId === id);
  const visits = S.appts.filter((a) => a.clientId === id && a.status === "concluido");
  const dates = [...done.map((c) => c.date), ...visits.map((a) => a.date)].sort();
  const missed = S.appts.filter((a) => a.clientId === id && a.status === "faltou").length;
  const next = S.appts.filter((a) => a.clientId === id && a.type !== "block" && a.date >= todayISO() && a.status !== "concluido" && a.status !== "faltou").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  return { spent: sum(done, (c) => c.total), visits: new Set(dates).size, last: dates[dates.length - 1] || "", missed, next, comandas: done };
}

const birthdayThisMonth = (c, month = new Date().getMonth() + 1) => c.birth && Number(c.birth.slice(5, 7)) === month;
function daysToBirthday(c) {
  if (!c.birth) return 999;
  const today = fromISO(todayISO());
  let d = new Date(today.getFullYear(), Number(c.birth.slice(5, 7)) - 1, Number(c.birth.slice(8, 10)));
  if (d < today) d.setFullYear(d.getFullYear() + 1);
  return Math.round((d - today) / 864e5);
}

// ---------------- Lista de clientes ----------------
const clientFilter = { q: "", f: "all" };

function renderClients(view, id) {
  if (id && clientById(id)) return renderClientDetail(view, clientById(id));
  topAction(`<button class="btn">${plusIcon}<span>Nova cliente</span></button>`, () => openClient());

  const rows = S.clients.map((c) => ({ c, s: clientStats(c.id), debt: clientDebt(c.id) }));
  const away = (r, days) => r.s.last && daysBetween(r.s.last, todayISO()) >= days;
  const filters = {
    all: () => true,
    birthday: (r) => birthdayThisMonth(r.c),
    away30: (r) => away(r, 30), away60: (r) => away(r, 60), away90: (r) => away(r, 90),
    debt: (r) => r.debt > 0,
    credit: (r) => Number(r.c.credit) > 0,
    kb: (r) => kbMember(r.c.id),
  };
  const list = rows.filter(filters[clientFilter.f] || filters.all)
    .filter((r) => !clientFilter.q || matches(`${r.c.name} ${r.c.nick || ""} ${r.c.phone || ""} ${r.c.city || ""}`, clientFilter.q))
    .sort((a, b) => clientDisplayName(a.c).localeCompare(clientDisplayName(b.c)));

  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Clientes cadastradas</small><strong>${S.clients.length}</strong></div>
      <div class="stat"><small>Novas este mês</small><strong>${S.clients.filter((c) => monthOf(c.createdAt || "") === monthOf(todayISO())).length}</strong></div>
      <div class="stat"><small>No Kash Back</small><strong>${Object.keys(KB().members).length}</strong></div>
      <div class="stat"><small>Aniversariantes do mês</small><strong>🎂 ${rows.filter((r) => birthdayThisMonth(r.c)).length}</strong></div>
      <div class="stat ${rows.some((r) => r.debt > 0) ? "neg" : ""}"><small>Com débito (fiado)</small><strong>${money(sum(rows, (r) => r.debt))}</strong></div>
    </div>
    <div class="toolbar">
      <input type="search" id="cliQ" placeholder="Buscar por nome, apelido, telefone ou cidade…" value="${esc(clientFilter.q)}" style="min-width:280px" />
      <select id="cliF">
        ${[["all", "Todas"], ["birthday", "🎂 Aniversariantes do mês"], ["away30", "Sem vir há 30+ dias"], ["away60", "Sem vir há 60+ dias"], ["away90", "Sem vir há 90+ dias"], ["debt", "Com débito"], ["credit", "Com crédito"], ["kb", "No Kash Back"]]
          .map(([v, l]) => `<option value="${v}" ${clientFilter.f === v ? "selected" : ""}>${l}</option>`).join("")}
      </select>
      <span class="muted">${list.length} cliente(s)</span>
    </div>
    ${list.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Cliente</th><th>Telefone</th><th>Aniversário</th><th>Última visita</th><th class="num">Visitas</th><th class="num">Total gasto</th><th class="num">Saldo</th><th class="num">Kash Back</th><th></th></tr></thead>
      <tbody>${list.map(({ c, s, debt }) => `<tr>
        <td><a class="link" href="#clientes/${c.id}">${avatarHTML(c)}<b>${esc(clientDisplayName(c))}</b></a>${c.showNick && c.nick ? `<small class="muted cl-real">${esc(c.name)}</small>` : ""}</td>
        <td class="muted">${esc(c.phone) || "—"}</td>
        <td>${c.birth ? `${fmtBirth(c.birth)}${birthdayThisMonth(c) ? " 🎂" : ""}` : '<span class="muted">—</span>'}</td>
        <td>${s.last ? `${fmtDate(s.last)} <span class="muted">(${daysBetween(s.last, todayISO())}d)</span>` : '<span class="muted">—</span>'}</td>
        <td class="num">${s.visits}</td>
        <td class="num">${money(s.spent)}</td>
        <td class="num">${debt > 0 ? `<span class="pill pill-red">− ${money(debt)}</span>` : Number(c.credit) > 0 ? `<span class="pill pill-blue">+ ${money(c.credit)}</span>` : "—"}</td>
        <td class="num">${kbMember(c.id) ? `<span class="kb-pts sm">${coinIcon}${num(kbPoints(c.id), 0)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="actions">${c.phone ? `<a class="btn btn-light btn-sm" target="_blank" rel="noopener" href="${waLink(c.phone, `Olá, ${clientFirstName(c)}! `)}">${waIcon}</a>` : ""}
          <a class="btn btn-light btn-sm" href="#clientes/${c.id}">Relatório</a></td>
      </tr>`).join("")}</tbody></table></div>` : emptyHTML("👩", S.clients.length ? "Nenhuma cliente encontrada com esse filtro." : "Nenhuma cliente cadastrada. Elas também são criadas automaticamente ao agendar.")}`;

  $("#cliQ").addEventListener("input", (e) => { clientFilter.q = e.target.value; render(); const q = $("#cliQ"); q.focus(); q.setSelectionRange(99, 99); });
  $("#cliF").addEventListener("change", (e) => { clientFilter.f = e.target.value; render(); });
}

// Aniversário curto: 12/05
const fmtBirth = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const UFS_BR = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

// CEP: preenche o endereço sozinho (ViaCEP)
function attachCep(input, set) {
  input.addEventListener("input", async () => {
    let d = digits(input.value).slice(0, 8);
    input.value = d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
    if (d.length !== 8) return;
    const hint = input.closest(".field")?.querySelector(".hint");
    if (hint) hint.textContent = "Buscando endereço…";
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`);
      const j = await r.json();
      if (j.erro) throw new Error();
      set({ street: j.logradouro, district: j.bairro, city: j.localidade, uf: j.uf });
      if (hint) hint.textContent = "✓ Endereço encontrado";
    } catch (e) { if (hint) hint.textContent = "CEP não encontrado — preencha à mão"; }
  });
}

function openClient(c = {}, after) {
  const editing = !!c.id;
  openForm({
    title: editing ? "Editar cliente" : "Nova cliente",
    wide: true,
    values: { photo: c.photo, name: c.name, nick: c.nick, showNick: c.showNick ? "1" : "0", phone: c.phone, email: c.email, birth: c.birth, cpf: c.cpf,
      cep: c.cep, street: c.street, number: c.number, complement: c.complement, district: c.district, city: c.city, uf: c.uf || "",
      tags: c.tags, notes: c.notes, anamnese: c.anamnese },
    fields: [
      { name: "photo", label: "Foto da cliente", type: "photo", fallback: () => esc(initials(c.name || "?")) },
      { name: "name", label: "Nome completo", required: true },
      { name: "nick", label: "Apelido (opcional)", placeholder: "Ex.: Mari, Dona Ana…" },
      { name: "showNick", label: "Como mostrar no sistema", type: "select", options: [{ value: "0", label: "Mostrar o nome" }, { value: "1", label: "Mostrar o apelido" }], hint: "Vale para agenda, comandas, listas e mensagens" },
      { name: "birth", label: "Aniversário (data de nascimento)", type: "date" },
      { name: "phone", label: "Telefone / WhatsApp", type: "tel" },
      { name: "email", label: "E-mail", type: "email" },
      { name: "cpf", label: "CPF" },
      { type: "html", html: `<div class="form-sep">Endereço</div>` },
      { name: "cep", label: "CEP", placeholder: "00000-000", hint: "Digite o CEP e o endereço é preenchido sozinho" },
      { name: "uf", label: "Estado", type: "select", options: [{ value: "", label: "UF" }, ...UFS_BR] },
      { name: "street", label: "Rua / Avenida", full: true },
      { name: "number", label: "Número" },
      { name: "complement", label: "Complemento" },
      { name: "district", label: "Bairro" },
      { name: "city", label: "Cidade" },
      { type: "html", html: `<div class="form-sep">Mais informações</div>` },
      { name: "tags", label: "Etiquetas", placeholder: "VIP, alérgica, prefere manhã…", full: true },
      { name: "notes", label: "Observações", type: "textarea", full: true },
      { name: "anamnese", label: "Ficha técnica / anamnese", type: "textarea", full: true, hint: "Tipo de cabelo, fórmulas de coloração, alergias, produtos que usa…" },
    ],
    onOpen() {
      attachCep($('[name="cep"]', $("#modalForm")), (a) => {
        if (a.street) setValue("street", a.street);
        if (a.district) setValue("district", a.district);
        if (a.city) setValue("city", a.city);
        if (a.uf) setValue("uf", a.uf);
        $('[name="number"]', $("#modalForm"))?.focus();
      });
    },
    onSave(v) {
      const dup = S.clients.find((x) => x.id !== c.id && norm(x.name) === norm(v.name));
      if (dup && !confirm(`Já existe uma cliente chamada "${dup.name}". Salvar mesmo assim?`)) return false;
      if (v.showNick === "1" && !v.nick) { markError("nick"); toast("Escreva o apelido ou escolha mostrar o nome"); return false; }
      const data = { ...v, showNick: v.showNick === "1" };
      if (editing) {
        Object.assign(clientById(c.id), data);
        S.appts.forEach((a) => { if (a.clientId === c.id) a.client = v.name; });
        S.comandas.forEach((k) => { if (k.clientId === c.id) k.clientName = v.name; });
      } else S.clients.push({ id: uid(), credit: 0, createdAt: todayISO(), ...data });
      persist(); render();
      toast("Cliente salva 🌿");
      after?.();
    },
    onDelete: editing ? () => {
      const has = S.appts.some((a) => a.clientId === c.id) || S.comandas.some((k) => k.clientId === c.id);
      if (!confirm(has ? `${c.name} tem histórico. Excluir mesmo assim? O histórico continua nos relatórios, mas sem ficha.` : `Excluir ${c.name}?`)) return false;
      S.clients = S.clients.filter((x) => x.id !== c.id);
      persist(); go("clientes");
    } : null,
  });
}

function openBirthday(c) {
  openForm({
    title: `Aniversário · ${clientDisplayName(c)}`,
    values: { birth: c.birth },
    fields: [{ name: "birth", label: "Data de nascimento", type: "date", full: true, hint: "Deixe vazio para apagar" }],
    onSave(v) { c.birth = v.birth; persist(); render(); toast(v.birth ? `🎂 Aniversário salvo: ${fmtBirth(v.birth)}` : "Aniversário apagado"); },
  });
}

// ---------------- Escolher cliente (agenda, comanda, lista de espera…) ----------------
function attachClientPicker(input) {
  if (!input || input._picker) return;
  input._picker = true;
  input.removeAttribute("list");
  const form = input.form || input.closest("form");
  const wrap = input.closest(".field");
  wrap.classList.add("client-pick");
  const chip = document.createElement("div");
  chip.className = "picked";
  wrap.appendChild(chip);
  const showChip = () => {
    const c = S.clients.find((x) => norm(x.name) === norm(input.value));
    chip.innerHTML = c ? `${avatarHTML(c)}<span><b>${esc(clientDisplayName(c))}</b>${c.showNick && c.nick ? ` <small class="muted">(${esc(c.name)})</small>` : ""}<small class="muted">${[c.phone, clientDebt(c.id) > 0 ? `débito ${money(clientDebt(c.id))}` : "", kbMember(c.id) ? `${num(kbPoints(c.id), 0)} pts Kash Back` : ""].filter(Boolean).map(esc).join(" · ")}</small></span>
      <a class="btn btn-light btn-sm" href="#clientes/${c.id}" data-close-go>Ver relatório</a>`
      : input.value.trim() ? `<span class="muted">✨ Nova cliente: <b>${esc(input.value.trim())}</b> será cadastrada ao salvar</span>` : "";
    chip.hidden = !chip.innerHTML;
  };
  chip.addEventListener("click", (e) => { if (e.target.closest("[data-close-go]")) closeModal(); });
  const recent = (c) => { const s = clientStats(c.id); return s.last || c.createdAt || ""; };
  quickPicker(input, () => {
    const typed = input.value.trim();
    const items = [...S.clients].sort((a, b) => recent(b).localeCompare(recent(a))).map((c) => ({
      c, label: clientDisplayName(c), extra: [c.showNick && c.nick ? c.name : "", c.phone, c.nick && !c.showNick ? `apelido: ${c.nick}` : ""].filter(Boolean).join(" · "), thumb: avatarHTML(c),
    }));
    if (typed && !S.clients.some((c) => norm(c.name) === norm(typed) || norm(c.nick) === norm(typed))) items.push({ isNew: true, label: `+ Cadastrar nova cliente: ${typed}`, newName: typed, thumb: thumbHTML(null, plusIcon) });
    return items;
  }, (it) => {
    input.value = it.isNew ? it.newName : it.c.name;
    const phone = form?.querySelector('[name="phone"]');
    if (phone && it.c?.phone) phone.value = it.c.phone;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    showChip();
    (it.isNew ? phone : form?.querySelector('[name="serviceId"] + .ss-btn, [name="phone"]'))?.focus();
  });
  input.setAttribute("placeholder", input.getAttribute("placeholder") || "Digite para buscar ou escolha da lista");
  input.addEventListener("input", showChip);
  showChip();
}

// ---------------- Relatório completo da cliente ----------------
let clientTab = "resumo";
let clientPeriod = "all";

function clientReport(c, period) {
  const today = todayISO();
  const from = period === "month" ? `${monthOf(today)}-01` : period === "year" ? `${today.slice(0, 4)}-01-01` : period === "12m" ? addMonths(today, -12) : "0000-00-00";
  const inP = (d) => (d || "") >= from;
  const cmds = S.comandas.filter((k) => k.clientId === c.id && k.status === "fechada" && inP(k.date)).sort((a, b) => b.date.localeCompare(a.date));
  const appts = S.appts.filter((a) => a.clientId === c.id && a.type !== "block" && inP(a.date)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const lines = [];
  cmds.forEach((k) => {
    const sub = sum(k.items, (x) => x.qty * x.unitPrice - (Number(x.discount) || 0));
    const ratio = sub > 0 ? k.total / sub : 0;
    k.items.forEach((i) => lines.push({ k, i, date: k.date, value: round2((i.qty * i.unitPrice - (Number(i.discount) || 0)) * ratio) }));
  });
  const services = lines.filter((l) => l.i.kind === "servico" || l.i.kind === "pacote_uso");
  const products = lines.filter((l) => l.i.kind === "produto");
  const packagesSold = lines.filter((l) => l.i.kind === "pacote_venda");
  const group = (arr, keyFn) => {
    const g = {};
    arr.forEach((l) => { const k = keyFn(l); g[k] = g[k] || { name: k, qty: 0, total: 0, last: "", pros: new Set() }; g[k].qty += l.i.qty; g[k].total += l.value; if (l.date > g[k].last) g[k].last = l.date; if (l.i.proId) g[k].pros.add(proName(l.i.proId)); });
    return Object.values(g).sort((a, b) => b.total - a.total);
  };
  // pagamentos: das comandas (inclui fiado e crédito) + crédito comprado + fiado recebido
  const pays = [];
  cmds.forEach((k) => (k.paymentsNet || k.payments).forEach((p) => {
    const fiado = p.method === PAY_FIADO;
    const fin = fiado ? S.finance.find((f) => f.comandaId === k.id && (f.fiado || /^Fiado/.test(f.desc || ""))) : null;
    pays.push({ date: k.date, desc: `Comanda #${k.number}`, method: p.method, value: p.value, status: fiado ? (fin?.paid ? `Fiado · pago em ${fmtDate(fin.paidAt)}` : "Fiado · em aberto") : "Pago", open: fiado && !fin?.paid, link: `#comandas/${k.id}` });
  }));
  S.finance.filter((f) => f.clientId === c.id && f.source === "credito" && inP(f.date)).forEach((f) => pays.push({ date: f.date, desc: "Crédito antecipado", method: f.method, value: f.value, status: "Pago" }));
  pays.sort((a, b) => b.date.localeCompare(a.date));
  const byMethod = {};
  pays.forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + Number(p.value); });
  // gasto por mês (últimos 12 meses)
  const months = Array.from({ length: 12 }, (_, i) => monthOf(addMonths(today, i - 11)));
  const perMonth = months.map((m) => [fmtMonth(m).slice(0, 3), sum(S.comandas.filter((k) => k.clientId === c.id && k.status === "fechada" && monthOf(k.date) === m), (k) => k.total)]);
  const prosCount = {};
  services.forEach((l) => { const n = proName(l.i.proId); prosCount[n] = (prosCount[n] || 0) + l.i.qty; });
  return {
    from, cmds, appts, lines, services, products, packagesSold, pays, byMethod, perMonth, prosCount,
    svcGroups: group(services, (l) => l.i.name.replace(/ · sessão$/, "")), prodGroups: group(products, (l) => l.i.name),
    spent: sum(cmds, (k) => k.total), done: appts.filter((a) => a.status === "concluido").length, missed: appts.filter((a) => a.status === "faltou").length,
  };
}

function renderClientDetail(view, c) {
  const s = clientStats(c.id);
  const R = clientReport(c, clientPeriod);
  const debt = clientDebt(c.id);
  const openCmds = S.comandas.filter((k) => k.status === "aberta" && k.clientId === c.id);
  const debts = S.finance.filter((f) => f.clientId === c.id && f.type === "in" && !f.paid);
  const pkgs = S.clientPackages.filter((p) => p.clientId === c.id);
  const age = c.birth ? Math.floor(daysBetween(c.birth, todayISO()) / 365.25) : null;
  const dtb = c.birth ? daysToBirthday(c) : null;
  const address = [[c.street, c.number].filter(Boolean).join(", "), c.complement, c.district, [c.city, c.uf].filter(Boolean).join(" - "), c.cep ? `CEP ${c.cep}` : ""].filter(Boolean).join(" · ");

  topAction(`<button class="btn btn-light">← Clientes</button>`, () => go("clientes"));
  topAction(`<button class="btn btn-light">🖨 <span>Imprimir relatório</span></button>`, () => { document.body.classList.add("print-report"); window.print(); setTimeout(() => document.body.classList.remove("print-report"), 500); });
  topAction(`<button class="btn btn-light">Editar</button>`, () => openClient(c));
  if (canView("comandas")) topAction(`<button class="btn btn-gold">${plusIcon}<span>Nova comanda</span></button>`, () => {
    const open = S.comandas.find((k) => k.status === "aberta" && k.clientId === c.id);
    if (open && !confirm(`${c.name} já tem a comanda #${open.number} aberta. Abrir uma nova mesmo assim?`)) return go("comandas", open.id);
    const k = newComanda(c.id); persist(); go("comandas", k.id);
  });
  topAction(`<button class="btn">${plusIcon}<span>Agendar</span></button>`, () => { go("agenda"); setTimeout(() => openAppointment({}, { client: c.name, phone: c.phone }), 50); });

  const TABS = [["resumo", "Resumo"], ["pagamentos", `Pagamentos (${R.pays.length})`], ["servicos", `Serviços (${R.services.length})`], ["produtos", `Produtos (${R.products.length})`],
    ["atendimentos", `Atendimentos (${R.appts.length})`], ["comandas", `Comandas (${R.cmds.length + openCmds.length})`], ["pacotes", "Pacotes e saldo"], ["ficha", "Ficha técnica"]];
  const periodLabel = { all: "Todo o período", "12m": "Últimos 12 meses", year: "Este ano", month: "Este mês" }[clientPeriod];

  const panel = (key, html) => `<div class="ct-panel" data-panel="${key}" ${clientTab === key ? "" : "hidden"}><h2 class="print-only">${TABS.find((t) => t[0] === key)[1].replace(/ \(\d+\)$/, "")}</h2>${html}</div>`;
  const groupTable = (groups, label) => groups.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>${label}</th><th class="num">Vezes</th><th class="num">Total</th><th>Última vez</th><th>Profissionais</th></tr></thead>
      <tbody>${groups.map((g) => `<tr data-hist><td><b>${esc(g.name)}</b></td><td class="num">${num(g.qty)}</td><td class="num">${money(g.total)}</td><td>${fmtDate(g.last)}</td><td class="muted" style="white-space:normal">${[...g.pros].map(esc).join(", ")}</td></tr>`).join("")}</tbody></table></div>` : "";
  const lineTable = (lines) => lines.length ? `<div class="card table-wrap" style="margin-top:1rem"><table>
      <thead><tr><th>Data</th><th>Comanda</th><th>Item</th><th>Profissional</th><th class="num">Qtd</th><th class="num">Valor pago</th></tr></thead>
      <tbody>${lines.map((l) => `<tr data-hist><td>${fmtDate(l.date)}</td><td><a class="link" href="#comandas/${l.k.id}">#${l.k.number}</a></td><td>${esc(l.i.name)}${l.i.kashback ? ' <span class="kind kind-kb">Kash Back</span>' : ""}</td>
        <td>${esc(proName(l.i.proId))}${l.i.proId2 ? ` + ${esc(proName(l.i.proId2))}` : ""}</td><td class="num">${num(l.i.qty)}</td><td class="num">${money(l.value)}</td></tr>`).join("")}</tbody></table></div>` : "";

  view.innerHTML = `
    <div class="client-head card card-pad">
      ${avatarHTML(c, "avatar-lg")}
      <div class="client-info">
        <h2>${esc(clientDisplayName(c))}</h2>
        ${c.showNick && c.nick ? `<p class="cl-realname">Nome: <b>${esc(c.name)}</b></p>` : c.nick ? `<p class="cl-realname">Apelido: <b>${esc(c.nick)}</b></p>` : ""}
        <p class="muted">${[c.phone, c.email, c.cpf ? `CPF ${c.cpf}` : ""].filter(Boolean).map(esc).join(" · ") || "Sem contato cadastrado"}</p>
        <div class="cl-chips">
          <button class="cl-chip bday ${dtb === 0 ? "today" : ""}" id="editBirth" title="Mudar aniversário">🎂 ${c.birth ? `${fmtBirth(c.birth)}${age !== null && age > 0 && age < 120 ? ` · ${age} anos` : ""}${dtb === 0 ? " · é hoje! 🎉" : dtb <= 30 ? ` · faltam ${dtb} dia(s)` : ""}` : "Adicionar aniversário"} <em>✎</em></button>
          ${address ? `<span class="cl-chip">📍 ${esc(address)}</span>` : `<button class="cl-chip muted" id="addAddress">📍 Adicionar CEP / endereço</button>`}
        </div>
        ${c.tags ? `<div class="tags">${c.tags.split(",").map((t) => t.trim()).filter(Boolean).map((t) => `<span class="pill pill-green">${esc(t)}</span>`).join("")}</div>` : ""}
      </div>
      <div class="client-actions">
        ${c.phone ? `<a class="btn btn-light" target="_blank" rel="noopener" href="${waLink(c.phone, `Olá, ${clientFirstName(c)}! `)}">${waIcon} WhatsApp</a>` : ""}
        <button class="btn btn-light" id="addCredit">+ Crédito</button>
      </div>
    </div>

    <div class="toolbar report-bar">
      ${tabsHTML("cPeriod", [["all", "Tudo"], ["12m", "12 meses"], ["year", "Este ano"], ["month", "Este mês"]], clientPeriod)}
      <span class="muted">Relatório: ${periodLabel}</span>
    </div>
    <div class="stats">
      <div class="stat pos"><small>Total gasto</small><strong>${money(R.spent)}</strong></div>
      <div class="stat"><small>Comandas</small><strong>${R.cmds.length}</strong></div>
      <div class="stat"><small>Ticket médio</small><strong>${money(R.cmds.length ? R.spent / R.cmds.length : 0)}</strong></div>
      <div class="stat"><small>Serviços feitos</small><strong>${num(sum(R.services, (l) => l.i.qty))}</strong></div>
      <div class="stat"><small>Produtos comprados</small><strong>${num(sum(R.products, (l) => l.i.qty))}</strong></div>
      <div class="stat"><small>Última visita</small><strong>${s.last ? fmtShort(s.last) : "—"}</strong></div>
      <div class="stat ${debt > 0 ? "neg" : ""}"><small>Débito (fiado)</small><strong>${money(debt)}</strong></div>
      <div class="stat"><small>Crédito</small><strong>${money(c.credit)}</strong></div>
      <div class="stat"><small>Kash Back</small><strong>${kbMember(c.id) ? fmtPts(kbPoints(c.id)) : "—"}</strong></div>
      <div class="stat ${R.missed ? "neg" : ""}"><small>Faltas</small><strong>${R.missed}</strong></div>
    </div>
    <div class="no-print">${kbClientBox(c)}</div>
    ${openCmds.map((k) => `<a class="open-cmd no-print" href="#comandas/${k.id}"><span class="pill pill-amber">Comanda aberta</span>
      <b>#${k.number}</b><span class="muted">${k.items.map((i) => esc(i.name)).join(", ") || "sem itens"}</span><b class="oc-total">${money(comandaTotals(k).total)}</b><span class="btn btn-sm">Abrir e editar →</span></a>`).join("")}
    ${s.next ? `<div class="info-box" style="margin:1rem 0">📅 Próximo horário: <b>${fmtLongDate(s.next.date)} às ${s.next.time}</b> · ${esc(s.next.serviceName)} com ${esc(proName(s.next.proId))}</div>` : ""}

    <div class="toolbar ct-tabs no-print">${tabsHTML("cTab", TABS, clientTab)}</div>
    ${["pagamentos", "servicos", "produtos", "atendimentos", "comandas"].includes(clientTab) ? `<div class="toolbar search-row no-print">${searchHTML("ficha-" + clientTab, "Buscar neste relatório…", "[data-hist]")}</div>` : ""}

    ${panel("resumo", `<div class="grid-2">
        <div class="card card-pad"><h3>Gasto por mês (últimos 12 meses)</h3>${columnsHTML(R.perMonth, money)}</div>
        <div class="card card-pad"><h3>Serviços mais feitos</h3>${barsHTML(R.svcGroups.slice(0, 8).map((g) => [g.name, g.qty]), (v) => `${num(v)}×`)}</div>
        <div class="card card-pad"><h3>Profissionais que atenderam</h3>${barsHTML(Object.entries(R.prosCount).sort((a, b) => b[1] - a[1]), (v) => `${num(v)}×`)}</div>
        <div class="card card-pad"><h3>Formas de pagamento</h3>${barsHTML(Object.entries(R.byMethod).sort((a, b) => b[1] - a[1]), money)}</div>
      </div>`)}

    ${panel("pagamentos", R.pays.length ? `
      <div class="pay-sum">${Object.entries(R.byMethod).sort((a, b) => b[1] - a[1]).map(([m, v]) => `<span><small>${esc(m)}</small><b>${money(v)}</b></span>`).join("")}<span class="tot"><small>Total</small><b>${money(sum(R.pays, (p) => p.value))}</b></span></div>
      <div class="card table-wrap"><table>
        <thead><tr><th>Data</th><th>Origem</th><th>Forma</th><th>Situação</th><th class="num">Valor</th></tr></thead>
        <tbody>${R.pays.map((p) => `<tr data-hist><td>${fmtDate(p.date)}</td><td>${p.link ? `<a class="link" href="${p.link}">${esc(p.desc)}</a>` : esc(p.desc)}</td><td>${esc(p.method)}</td>
          <td><span class="pill ${p.open ? "pill-red" : "pill-green"}">${esc(p.status)}</span></td><td class="num"><b>${money(p.value)}</b></td></tr>`).join("")}</tbody></table></div>`
      : emptyHTML("💳", "Nenhum pagamento no período."))}

    ${panel("servicos", R.services.length ? groupTable(R.svcGroups, "Serviço") + lineTable(R.services) : emptyHTML("✂️", "Nenhum serviço no período."))}
    ${panel("produtos", R.products.length ? groupTable(R.prodGroups, "Produto") + lineTable(R.products) : emptyHTML("🧴", "Nenhum produto comprado no período."))}

    ${panel("atendimentos", R.appts.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Data</th><th>Serviço</th><th>Profissional</th><th class="num">Valor</th><th>Situação</th><th>Obs.</th></tr></thead>
      <tbody>${R.appts.map((a) => `<tr data-hist><td>${fmtDate(a.date)} <span class="muted">${a.time}</span></td><td>${esc(a.serviceName)}</td><td>${esc(proName(a.proId))}</td>
        <td class="num">${money(a.price)}</td><td><span class="pill ${STATUS[a.status].pill}">${STATUS[a.status].label}</span></td><td class="muted" style="white-space:normal">${esc(a.notes || "")}</td></tr>`).join("")}</tbody></table></div>`
      : emptyHTML("📋", "Sem atendimentos no período."))}

    ${panel("comandas", R.cmds.length || openCmds.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Nº</th><th>Data</th><th>Procedimentos e produtos</th><th>Profissionais</th><th>Pagamento</th><th class="num">Total</th><th>Situação</th><th class="no-print"></th></tr></thead>
      <tbody>${[...openCmds, ...R.cmds].map((k) => `<tr data-hist><td>#${k.number}</td><td>${fmtDate(k.date)}</td>
        <td style="white-space:normal">${k.items.map((i) => `${esc(i.name)}${i.qty > 1 ? ` ×${num(i.qty)}` : ""}`).join(", ") || "—"}</td>
        <td class="muted" style="white-space:normal">${[...new Set(k.items.map((i) => proName(i.proId)))].map(esc).join(", ")}</td>
        <td class="muted" style="white-space:normal">${(k.paymentsNet || k.payments).map((p) => `${esc(p.method)} ${money(p.value)}`).join(" + ") || "—"}</td>
        <td class="num">${money(k.status === "fechada" ? k.total : comandaTotals(k).total)}</td>
        <td><span class="pill ${k.status === "aberta" ? "pill-amber" : "pill-green"}">${k.status === "aberta" ? "Aberta" : "Fechada"}</span></td>
        <td class="actions no-print">${canView("comandas") ? `<a class="btn btn-light btn-sm" href="#comandas/${k.id}">${k.status === "aberta" ? "Abrir e editar" : "Ver / editar"}</a>` : ""}</td></tr>`).join("")}</tbody></table></div>`
      : emptyHTML("🧾", "Nenhuma comanda no período."))}

    ${panel("pacotes", `<div class="grid-2">
      <div class="card card-pad"><h3>Pacotes</h3>
        ${pkgs.length ? pkgs.map((p) => `<div class="pkg-row"><div><b>${esc(p.name)}</b><small class="muted">Comprado em ${fmtDate(p.soldAt)}${p.expires ? ` · validade ${fmtDate(p.expires)}` : ""}</small></div>
          <div class="pkg-progress"><i style="width:${(p.used / p.total) * 100}%"></i></div><span>${p.used}/${p.total}</span></div>`).join("") : '<p class="muted">Nenhum pacote.</p>'}</div>
      <div class="card card-pad"><h3>Débitos em aberto</h3>
        ${debts.length ? debts.map((f) => `<div class="pay"><span>${esc(f.desc)} <small class="muted">vence ${fmtDate(f.due)}</small></span><b>${money(f.value)}</b><button class="btn btn-sm no-print" data-receive="${f.id}">Receber</button></div>`).join("") : '<p class="muted">Nenhum débito. 💚</p>'}
        <h3 style="margin-top:1rem">Crédito</h3><p>${money(c.credit)}</p>
        ${kbMember(c.id) ? `<h3 style="margin-top:1rem">Kash Back</h3><p>${fmtPts(kbPoints(c.id))} · <button type="button" class="a-link link no-print" data-kb-extrato="${c.id}">ver extrato</button></p>` : ""}
      </div></div>`)}

    ${panel("ficha", `<div class="grid-2">
      <div class="card card-pad"><h3>Observações</h3><p style="white-space:pre-wrap">${esc(c.notes) || '<span class="muted">—</span>'}</p></div>
      <div class="card card-pad"><h3>Ficha técnica / anamnese</h3><p style="white-space:pre-wrap">${esc(c.anamnese) || '<span class="muted">—</span>'}</p></div></div>`)}`;

  $("#cTab").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { clientTab = b.dataset.v; render(); } });
  $("#cPeriod").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { clientPeriod = b.dataset.v; render(); } });
  $("#editBirth").addEventListener("click", () => openBirthday(c));
  $("#addAddress")?.addEventListener("click", () => openClient(c));
  $("#addCredit").addEventListener("click", () => openForm({
    title: `Adicionar crédito · ${clientDisplayName(c)}`, values: { method: "Pix" },
    fields: [
      { type: "html", html: `<p class="muted">O crédito fica guardado e pode ser usado como forma de pagamento nas próximas comandas.</p>` },
      { name: "value", label: "Valor (R$)", type: "number", step: "0.01", min: 0, required: true },
      { name: "method", label: "Recebido em", type: "select", options: PAYMENTS },
    ],
    onSave(v) {
      if (!(v.value > 0)) { markError("value"); return false; }
      c.credit = round2((Number(c.credit) || 0) + Number(v.value));
      addFinance({ type: "in", date: todayISO(), value: Number(v.value), method: v.method, cat: "Crédito de cliente", desc: `Crédito antecipado · ${c.name}`, clientId: c.id, source: "credito" });
      persist(); render(); toast("Crédito adicionado 💚");
    },
  }));
  view.addEventListener("click", (e) => { const b = e.target.closest("[data-receive]"); if (b) receiveEntry(S.finance.find((f) => f.id === b.dataset.receive)); });
}

// =========================================================
// LEMBRETES / WHATSAPP
// =========================================================
let remindTab = "amanha";

function renderReminders(view) {
  const tomorrow = addDays(todayISO(), 1);
  const tpl = S.settings.templates;
  let rows = [];
  if (remindTab === "amanha" || remindTab === "hoje") {
    const d = remindTab === "hoje" ? todayISO() : tomorrow;
    rows = S.appts.filter((a) => a.date === d && a.type !== "block" && a.status !== "faltou" && a.status !== "concluido").sort((a, b) => a.time.localeCompare(b.time))
      .map((a) => ({ name: apptClientName(a), phone: a.phone || clientById(a.clientId)?.phone, info: `${a.time} · ${a.serviceName} com ${proName(a.proId)}`, text: reminderText(a), appt: a, sent: a.reminded, kind: "reminder", vars: apptVars(a), err: a.remindError }));
  } else if (remindTab === "aniversario") {
    rows = S.clients.filter((c) => daysToBirthday(c) <= 30).sort((a, b) => daysToBirthday(a) - daysToBirthday(b))
      .map((c) => ({ name: clientDisplayName(c), phone: c.phone, info: daysToBirthday(c) === 0 ? "🎉 Hoje!" : `Em ${daysToBirthday(c)} dia(s) · ${fmtBirth(c.birth)}`, text: fillTemplate(tpl.birthday, { nome: clientFirstName(c), salao: S.settings.salonName }), client: c, kind: "birthday", vars: { nome: clientFirstName(c), salao: S.settings.salonName } }));
  } else {
    const days = Number(remindTab.replace("ausente", ""));
    rows = S.clients.map((c) => ({ c, s: clientStats(c.id) })).filter(({ s }) => s.last && daysBetween(s.last, todayISO()) >= days && !s.next)
      .sort((a, b) => a.s.last.localeCompare(b.s.last))
      .map(({ c, s }) => ({ name: clientDisplayName(c), phone: c.phone, info: `Última visita ${fmtDate(s.last)} (${daysBetween(s.last, todayISO())} dias)`, text: fillTemplate(tpl.inactive, { nome: clientFirstName(c), salao: S.settings.salonName }), client: c, kind: "inactive", vars: { nome: clientFirstName(c), salao: S.settings.salonName } }));
  }

  const api = waApiOn();
  const pending = rows.filter((r) => r.phone && !r.sent);
  if (isAdmin()) topAction(`<button class="btn btn-light">Editar mensagens</button>`, () => go("config"));
  const toConfirm = rows.filter((r) => r.appt && r.appt.status === "agendado");
  if (toConfirm.length) topAction(`<button class="btn btn-light">✓ <span>Confirmar todos (${toConfirm.length})</span></button>`, () => {
    toConfirm.forEach((r) => { r.appt.status = "confirmado"; });
    persist(); render();
    toast(`✓ ${toConfirm.length} horário(s) confirmado(s)`);
  });
  if (api && pending.length) topAction(`<button class="btn">${waIcon}<span>Enviar todos (${pending.length})</span></button>`, async () => {
    if (!confirm(`Enviar ${pending.length} mensagem(ns) pelo WhatsApp agora?`)) return;
    let ok = 0, fail = 0;
    for (const r of pending) { (await sendRow(r)) ? ok++ : fail++; }
    persist(); render();
    toast(`💬 ${ok} enviada(s)${fail ? ` · ${fail} com erro` : ""}`);
  });
  async function sendRow(r) {
    try {
      await waSendTemplate(r.phone, r.kind, r.vars);
      if (r.appt) { r.appt.reminded = Date.now(); r.appt.remindedVia = "api"; delete r.appt.remindError; }
      if (r.client) r.client.lastMsg = Date.now();
      return true;
    } catch (e) { if (r.appt) r.appt.remindError = e.message; toast(`Erro: ${e.message}`); return false; }
  }
  view.innerHTML = `
    ${waStatusHTML()}
    <div class="toolbar">${tabsHTML("remTab", [["amanha", "Confirmar amanhã"], ["hoje", "Hoje"], ["aniversario", "🎂 Aniversariantes"], ["ausente30", "Afastadas 30d"], ["ausente60", "60d"], ["ausente90", "90d"]], remindTab)}
      ${searchHTML("lembretes", "Buscar cliente…", "[data-row]")}</div>
    <p class="muted" style="margin-bottom:1rem">${api ? "As mensagens saem direto pela API oficial, usando os modelos aprovados." : "Clique em <b>Enviar</b> para abrir o WhatsApp com a mensagem pronta."} ${remindTab.startsWith("ausente") ? "Mostra só clientes sem horário futuro marcado." : ""}</p>
    ${rows.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Cliente</th><th>Detalhes</th><th>Mensagem</th><th></th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr data-row>
        <td><b>${esc(r.name)}</b><br><small class="muted">${esc(r.phone) || "sem telefone"}</small></td>
        <td>${esc(r.info)}</td>
        <td class="msg-preview" title="${esc(r.text)}">${esc(r.text)}</td>
        <td class="actions">
          ${!r.phone ? '<span class="muted">—</span>' : api
            ? `${r.sent ? '<span class="pill pill-green">Enviado ✓</span>' : r.err ? `<span class="pill pill-red" title="${esc(r.err)}">Erro</span>` : ""}<button class="btn btn-sm ${r.sent ? "btn-light" : ""}" data-api="${i}">${waIcon} ${r.sent ? "Reenviar" : "Enviar"}</button>`
            : `<a class="btn btn-sm ${r.sent ? "btn-light" : ""}" target="_blank" rel="noopener" data-sent="${i}" href="${waLink(r.phone, r.text)}">${waIcon} ${r.sent ? "Reenviar" : "Enviar"}</a>`}
          ${r.appt && r.appt.status !== "confirmado" ? `<button class="btn btn-light btn-sm" data-confirm="${r.appt.id}">Confirmar</button>` : r.appt ? '<span class="pill pill-blue">Confirmado</span>' : ""}
        </td></tr>`).join("")}</tbody></table></div>` : emptyHTML("💬", "Ninguém nesta lista agora.")}
    ${api && waCfg().autoReminders ? `<p class="muted" style="font-size:.78rem;margin-top:1rem">⚡ Os lembretes de amanhã são enviados sozinhos uma vez por dia, quando alguém abre o sistema.</p>` : ""}`;

  $("#remTab").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { remindTab = b.dataset.v; render(); } });
  view.addEventListener("click", async (e) => {
    if (e.target.closest("[data-wa-setup]")) return openWhatsappSetup();
    const ab = e.target.closest("[data-api]");
    if (ab) { ab.disabled = true; ab.textContent = "Enviando…"; if (await sendRow(rows[ab.dataset.api])) toast("Mensagem enviada ✓"); persist(); render(); return; }
    const s = e.target.closest("[data-sent]");
    if (s && rows[s.dataset.sent].appt) { rows[s.dataset.sent].appt.reminded = Date.now(); persist(); setTimeout(render, 300); }
    const c = e.target.closest("[data-confirm]");
    if (c) { S.appts.find((a) => a.id === c.dataset.confirm).status = "confirmado"; persist(); render(); toast("Horário confirmado ✓"); }
  });
}

// =========================================================
// PACOTES
// =========================================================
function renderPackages(view) {
  if (isAdmin()) topAction(`<button class="btn">${plusIcon}<span>Novo pacote</span></button>`, () => openPackage());
  const sold = [...S.clientPackages].sort((a, b) => b.soldAt.localeCompare(a.soldAt));
  const active = sold.filter((p) => p.used < p.total && (!p.expires || p.expires >= todayISO()));
  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Pacotes cadastrados</small><strong>${S.packages.length}</strong></div>
      <div class="stat"><small>Pacotes ativos de clientes</small><strong>${active.length}</strong></div>
      <div class="stat"><small>Sessões a realizar</small><strong>${sum(active, (p) => p.total - p.used)}</strong></div>
      <div class="stat pos"><small>Vendidos este mês</small><strong>${money(sum(sold.filter((p) => monthOf(p.soldAt) === monthOf(todayISO())), (p) => p.price))}</strong></div>
    </div>
    ${S.packages.length || sold.length ? `<div class="toolbar">${searchHTML("pacotes", "Buscar pacote ou cliente…", ".pkg-card, [data-row]")}</div>` : ""}
    <div class="section-title" style="margin-top:0"><h2>Pacotes à venda</h2></div>
    ${S.packages.length ? `<div class="pkg-grid">${S.packages.map((p) => `
      <button class="pkg-card" data-edit="${p.id}">
        ${thumbHTML(p, giftIcon, "pkg-icon")}<b>${esc(p.name)}</b>
        <span class="muted">${p.sessions}× ${esc(serviceById(p.serviceId)?.name || "serviço")}${p.validityDays ? ` · validade ${p.validityDays} dias` : ""}</span>
        <strong>${money(p.price)}</strong>
        ${serviceById(p.serviceId) ? `<small class="muted">Economia de ${money(serviceById(p.serviceId).price * p.sessions - p.price)}</small>` : ""}
      </button>`).join("")}</div>` : emptyHTML("🎁", "Nenhum pacote cadastrado. Ex.: 4 escovas por R$ 200. Venda pela comanda.")}
    <div class="section-title"><h2>Pacotes das clientes</h2></div>
    ${sold.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Cliente</th><th>Pacote</th><th>Compra</th><th>Validade</th><th>Uso</th><th class="num">Valor</th><th>Situação</th></tr></thead>
      <tbody>${sold.map((p) => { const exp = p.expires && p.expires < todayISO(); const done = p.used >= p.total; return `<tr data-row>
        <td><a class="link" href="#clientes/${p.clientId}">${esc(clientById(p.clientId)?.name || "—")}</a></td><td>${esc(p.name)}</td><td>${fmtDate(p.soldAt)}</td><td>${p.expires ? fmtDate(p.expires) : "—"}</td>
        <td><div class="pkg-progress inline"><i style="width:${(p.used / p.total) * 100}%"></i></div> ${p.used}/${p.total}</td><td class="num">${money(p.price)}</td>
        <td><span class="pill ${done ? "pill-gray" : exp ? "pill-red" : "pill-green"}">${done ? "Concluído" : exp ? "Vencido" : "Ativo"}</span></td></tr>`; }).join("")}</tbody></table></div>` : emptyHTML("🛍", "Nenhum pacote vendido ainda.")}`;
  if (isAdmin()) view.addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openPackage(packageById(b.dataset.edit)); });
}

function openPackage(p = {}) {
  const editing = !!p.id;
  openForm({
    title: editing ? "Editar pacote" : "Novo pacote",
    values: { photo: p.photo, name: p.name, serviceId: p.serviceId || S.services[0]?.id, sessions: p.sessions || 4, price: p.price ?? "", validityDays: p.validityDays ?? 90 },
    fields: [
      { name: "photo", label: "Imagem do pacote", type: "photo", round: false, fallback: () => giftIcon },
      { name: "name", label: "Nome do pacote", required: true, full: true, placeholder: "Ex.: Pacote 4 escovas" },
      { name: "serviceId", label: "Serviço", type: "select", options: () => S.services.map((s) => ({ value: s.id, label: `${s.name} · ${money(s.price)}` })) },
      { name: "sessions", label: "Nº de sessões", type: "number", min: 1, step: "1", required: true },
      { name: "price", label: "Preço do pacote (R$)", type: "number", step: "0.01", min: 0, required: true },
      { name: "validityDays", label: "Validade (dias)", type: "number", min: 0, step: "1", hint: "0 = sem validade" },
    ],
    onSave(v) {
      const data = { photo: v.photo, name: v.name, serviceId: v.serviceId, sessions: Number(v.sessions), price: Number(v.price), validityDays: Number(v.validityDays) || 0 };
      if (editing) Object.assign(packageById(p.id), data); else S.packages.push({ id: uid(), ...data });
      persist(); render(); toast("Pacote salvo 🎁");
    },
    onDelete: editing ? () => { if (!confirm(`Excluir o pacote "${p.name}"? Pacotes já vendidos continuam valendo.`)) return false; S.packages = S.packages.filter((x) => x.id !== p.id); persist(); render(); } : null,
  });
}

VIEWS.clientes = { title: "Clientes", render: renderClients };
VIEWS.lembretes = { title: "Lembretes & WhatsApp", render: renderReminders };
VIEWS.pacotes = { title: "Pacotes", render: renderPackages };
