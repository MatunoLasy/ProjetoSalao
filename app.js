/* =========================================================
   Gestão do Salão · uso interno
   Todos os dados ficam salvos neste navegador (localStorage).
   Use Configurações → Backup para exportar/importar.
   ========================================================= */

const STORAGE_KEY = "salao_gestao_v1";

const DEFAULT_PROS = ["Junior", "Jessika", "Angel", "Pam", "Beatriz", "Bianca", "Maiara", "Camila", "Carla", "Suelen", "Tamy", "Milena", "Andresa", "Aline"];

const DEFAULT_SERVICES = [
  ["Corte feminino", "Cabelo", 60, 90], ["Corte masculino", "Cabelo", 30, 50], ["Escova", "Cabelo", 60, 60],
  ["Coloração", "Cabelo", 120, 180], ["Mechas / Luzes", "Cabelo", 180, 320], ["Hidratação", "Cabelo", 60, 100],
  ["Progressiva", "Cabelo", 180, 250], ["Manicure", "Unhas", 30, 40], ["Pedicure", "Unhas", 60, 50],
  ["Pé e mão", "Unhas", 90, 80], ["Alongamento de unhas", "Unhas", 120, 150], ["Design de sobrancelha", "Rosto", 30, 45],
  ["Maquiagem", "Rosto", 60, 150], ["Limpeza de pele", "Estética", 90, 140], ["Depilação", "Estética", 30, 50],
];

const STATUS = {
  agendado: { label: "Agendado", pill: "pill-green" },
  confirmado: { label: "Confirmado", pill: "pill-blue" },
  concluido: { label: "Concluído ✓", pill: "pill-gray" },
  faltou: { label: "Faltou", pill: "pill-red" },
};
const PAYMENTS = ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito"];
const CATS_IN = ["Serviços", "Venda de produtos", "Outros"];
const CATS_OUT = ["Produtos", "Aluguel", "Água / Luz / Internet", "Comissões / Salários", "Marketing", "Manutenção", "Impostos", "Outros"];

// ---------------- Utilitários ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const todayISO = () => toISO(new Date());
const monthOf = (iso) => iso.slice(0, 7);
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const money = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (iso) => fromISO(iso).toLocaleDateString("pt-BR");
const fmtLongDate = (iso) => fromISO(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const fmtMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); };
const fmtDur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ""}`);
const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const initials = (n) => n.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 2600);
}

// ---------------- Estado ----------------
function defaultState() {
  return {
    settings: { salonName: "Folha Verde", open: "08:00", close: "20:00", step: 30 },
    pros: DEFAULT_PROS.map((name) => ({ id: uid(), name, role: "", phone: "", commission: 0, active: true })),
    services: DEFAULT_SERVICES.map(([name, cat, dur, price]) => ({ id: uid(), name, cat, dur, price })),
    appts: [],
    products: [],
    moves: [],
    finance: [],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultState(), ...JSON.parse(raw) };
  } catch (e) { /* sem acesso ao armazenamento */ }
  return defaultState();
}

let S = load();

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); }
  catch (e) { toast("⚠️ Não foi possível salvar neste navegador"); }
  updateChrome();
}

const proById = (id) => S.pros.find((p) => p.id === id);
const serviceById = (id) => S.services.find((s) => s.id === id);
const productById = (id) => S.products.find((p) => p.id === id);
const activePros = () => S.pros.filter((p) => p.active);
const lowStock = () => S.products.filter((p) => Number(p.qty) <= Number(p.min));

function updateChrome() {
  $("#brandName").textContent = S.settings.salonName || "Meu Salão";
  document.title = `${S.settings.salonName || "Salão"} · Gestão`;
  const low = lowStock().length;
  $("#stockBadge").hidden = !low;
  $("#stockBadge").textContent = low;
}

// Lançamento automático no financeiro quando o atendimento é concluído
function syncApptFinance(a) {
  S.finance = S.finance.filter((f) => f.apptId !== a.id);
  if (a.status === "concluido" && Number(a.price) > 0) {
    S.finance.push({
      id: uid(), apptId: a.id, type: "in", date: a.date, cat: "Serviços", method: a.payment || "Pix",
      value: Number(a.price), desc: `${a.serviceName} · ${a.client} (${proById(a.proId)?.name || "—"})`,
    });
  }
}

// ---------------- Modal / formulários ----------------
let modalCfg = null;

function fieldHTML(f, v) {
  const val = v ?? f.default ?? "";
  const req = f.required ? " *" : "";
  let input = "";
  const opts = typeof f.options === "function" ? f.options() : f.options || [];
  if (f.type === "select") {
    input = `<select name="${f.name}">${opts.map((o) => {
      const [ov, ol] = typeof o === "object" ? [o.value, o.label] : [o, o];
      return `<option value="${esc(ov)}" ${String(ov) === String(val) ? "selected" : ""}>${esc(ol)}</option>`;
    }).join("")}</select>`;
  } else if (f.type === "chips") {
    input = `<input type="hidden" name="${f.name}" value="${esc(val)}" />
      <div class="status-pick" data-chips="${f.name}">${opts.map((o) =>
        `<button type="button" data-value="${o.value}" class="${o.value === val ? "active" : ""}">${o.label}</button>`).join("")}</div>`;
  } else if (f.type === "textarea") {
    input = `<textarea name="${f.name}" rows="3">${esc(val)}</textarea>`;
  } else {
    const list = f.list ? `list="dl-${f.name}"` : "";
    const dl = f.list ? `<datalist id="dl-${f.name}">${f.list().map((x) => `<option value="${esc(x)}">`).join("")}</datalist>` : "";
    input = `<input type="${f.type || "text"}" name="${f.name}" value="${esc(val)}" ${list}
      ${f.step ? `step="${f.step}"` : ""} ${f.min !== undefined ? `min="${f.min}"` : ""} autocomplete="off" />${dl}`;
  }
  return `<div class="field ${f.full ? "full" : ""}" data-field="${f.name}">
    <label>${f.label}${req}</label>${input}${f.hint ? `<span class="hint">${f.hint}</span>` : ""}</div>`;
}

function formValues() {
  const out = {};
  modalCfg.fields.forEach((f) => {
    const el = $(`[name="${f.name}"]`, $("#modalForm"));
    if (!el) return;
    out[f.name] = f.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value.trim();
  });
  return out;
}

function setValue(name, value) {
  const el = $(`[name="${name}"]`, $("#modalForm"));
  if (!el) return;
  el.value = value;
  const chips = $(`[data-chips="${name}"]`);
  if (chips) $$("button", chips).forEach((b) => b.classList.toggle("active", b.dataset.value === value));
}

function markError(name) {
  const el = $(`[data-field="${name}"]`);
  if (el) { el.classList.remove("error"); void el.offsetWidth; el.classList.add("error"); }
}

function openForm(cfg) {
  modalCfg = cfg;
  const values = cfg.values || {};
  $("#modalTitle").textContent = cfg.title;
  $("#modalBody").innerHTML = cfg.fields.map((f) => fieldHTML(f, values[f.name])).join("");
  $("#modalFooter").innerHTML = `
    ${cfg.onDelete ? `<button type="button" class="btn btn-danger" data-delete>${cfg.deleteLabel || "Excluir"}</button>` : ""}
    <span class="spacer"></span>
    <button type="button" class="btn btn-light" data-close>Cancelar</button>
    <button type="submit" class="btn">${cfg.saveLabel || "Salvar"}</button>`;
  $("#modal").classList.add("open");
  $("#modal").setAttribute("aria-hidden", "false");
  setTimeout(() => $("input:not([type=hidden]), select", $("#modalBody"))?.focus(), 60);
}
function closeModal() {
  $("#modal").classList.remove("open");
  $("#modal").setAttribute("aria-hidden", "true");
  modalCfg = null;
}

$("#modalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!modalCfg) return;
  $$(".field.error").forEach((f) => f.classList.remove("error"));
  const v = formValues();
  const missing = modalCfg.fields.filter((f) => f.required && (v[f.name] === "" || v[f.name] === undefined));
  if (missing.length) { missing.forEach((f) => markError(f.name)); return toast("Preencha os campos obrigatórios"); }
  if (modalCfg.onSave(v) !== false) closeModal();
});
$("#modalForm").addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) return closeModal();
  if (e.target.closest("[data-delete]") && modalCfg?.onDelete) {
    if (modalCfg.onDelete() !== false) closeModal();
    return;
  }
  const chip = e.target.closest("[data-chips] button");
  if (chip) {
    const name = chip.parentElement.dataset.chips;
    setValue(name, chip.dataset.value);
    modalCfg.onChange?.(name, formValues());
  }
});
$("#modalForm").addEventListener("change", (e) => {
  if (modalCfg?.onChange && e.target.name) modalCfg.onChange(e.target.name, formValues());
});
$("#modal").addEventListener("mousedown", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modalCfg) closeModal(); });

// ---------------- Navegação ----------------
const VIEWS = {
  agenda: { title: "Agenda", render: renderAgenda },
  profissionais: { title: "Profissionais", render: renderPros },
  servicos: { title: "Serviços", render: renderServices },
  estoque: { title: "Estoque", render: renderStock },
  financeiro: { title: "Financeiro", render: renderFinance },
  relatorios: { title: "Relatórios", render: renderReports },
  config: { title: "Configurações", render: renderConfig },
};
let currentView = "agenda";

function route() {
  const name = location.hash.slice(1);
  currentView = VIEWS[name] ? name : "agenda";
  $$("#menu a").forEach((a) => a.classList.toggle("active", a.dataset.view === currentView));
  $("#viewTitle").textContent = VIEWS[currentView].title;
  closeMenu();
  render(true);
}
function render(animate = false) {
  const old = $("#view");
  const view = old.cloneNode(false); // nova seção = sem listeners antigos
  if (!animate) view.style.animation = "none";
  old.replaceWith(view);
  $("#topbarActions").innerHTML = "";
  VIEWS[currentView].render(view);
}
window.addEventListener("hashchange", route);

function closeMenu() { $("#sidebar").classList.remove("open"); $("#backdrop").classList.remove("open"); }
$("#menuBtn").addEventListener("click", () => { $("#sidebar").classList.add("open"); $("#backdrop").classList.add("open"); });
$("#backdrop").addEventListener("click", closeMenu);

function topAction(html, handler) {
  const wrap = document.createElement("span");
  wrap.innerHTML = html;
  const btn = wrap.firstElementChild;
  btn.addEventListener("click", handler);
  $("#topbarActions").appendChild(btn);
}
const plusIcon = `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>`;

// =========================================================
// AGENDA
// =========================================================
let agendaDate = todayISO();

function gridSlots() {
  const { open, close, step } = S.settings;
  const out = [];
  for (let m = toMin(open); m < toMin(close); m += Number(step)) out.push(m);
  return out;
}

function renderAgenda(view) {
  topAction(`<button class="btn">${plusIcon}<span>Novo agendamento</span></button>`, () => openAppointment({ date: agendaDate }));

  const pros = activePros();
  const slots = gridSlots();
  const step = Number(S.settings.step);
  const openMin = toMin(S.settings.open);
  const dayAppts = S.appts.filter((a) => a.date === agendaDate).sort((a, b) => a.time.localeCompare(b.time));
  const isToday = agendaDate === todayISO();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isPastDay = agendaDate < todayISO();

  const done = dayAppts.filter((a) => a.status === "concluido");
  const expected = dayAppts.filter((a) => a.status !== "faltou");

  let html = `
    <div class="agenda-bar">
      <button class="icon-btn" data-nav="-1" aria-label="Dia anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
      <button class="btn btn-light btn-sm" data-nav="0">Hoje</button>
      <button class="icon-btn" data-nav="1" aria-label="Próximo dia"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
      <input type="date" class="input" id="agendaDate" value="${agendaDate}" />
      <span class="date-label">${fmtLongDate(agendaDate)}${isToday ? " · hoje" : ""}</span>
      <div class="day-stats">
        <span>Atendimentos <b>${expected.length}</b></span>
        <span>Concluídos <b>${done.length}</b></span>
        <span>Recebido <b>${money(sum(done, (a) => a.price))}</b></span>
        <span>Previsto <b>${money(sum(expected, (a) => a.price))}</b></span>
      </div>
    </div>`;

  if (!pros.length) {
    html += `<div class="card empty"><span>🪴</span>Nenhuma profissional ativa. <a href="#profissionais" style="color:var(--g700);font-weight:500">Cadastrar profissionais →</a></div>`;
    view.innerHTML = html;
    bindAgendaBar(view);
    return;
  }

  const counts = {};
  dayAppts.forEach((a) => { counts[a.proId] = (counts[a.proId] || 0) + 1; });

  let cells = `<div class="g-head g-corner" style="grid-row:1;grid-column:1">Hora</div>`;
  pros.forEach((p, c) => {
    cells += `<div class="g-head" style="grid-row:1;grid-column:${c + 2}">${esc(p.name)}${counts[p.id] ? `<small>${counts[p.id]}</small>` : ""}</div>`;
  });
  slots.forEach((m, r) => {
    const hour = m % 60 === 0;
    const past = isPastDay || (isToday && m + step <= nowMin);
    cells += `<div class="g-time ${hour ? "hour" : ""}" style="grid-row:${r + 2};grid-column:1">${toTime(m)}</div>`;
    pros.forEach((p, c) => {
      cells += `<button class="cell ${hour ? "" : ""} ${(m + step) % 60 === 0 ? "hour" : ""} ${c % 2 ? "alt" : ""} ${past ? "past" : ""}"
        style="grid-row:${r + 2};grid-column:${c + 2}" data-pro="${p.id}" data-time="${toTime(m)}"
        aria-label="Agendar ${esc(p.name)} às ${toTime(m)}"></button>`;
    });
  });

  const outside = [];
  dayAppts.forEach((a, i) => {
    const col = pros.findIndex((p) => p.id === a.proId);
    const start = toMin(a.time);
    const r = Math.floor((start - openMin) / step);
    if (col < 0 || r < 0 || r >= slots.length) { outside.push(a); return; }
    const span = Math.max(1, Math.min(Math.ceil(Number(a.dur) / step), slots.length - r));
    cells += `<button class="appt st-${a.status} ${span < 2 ? "short" : ""}" data-appt="${a.id}"
      style="grid-row:${r + 2} / span ${span};grid-column:${col + 2};animation-delay:${i * 30}ms"
      title="${esc(a.client)} · ${esc(a.serviceName)} · ${a.time}–${toTime(start + Number(a.dur))}">
      <b>${esc(a.client)}</b>
      <span class="a-time">${a.time}–${toTime(start + Number(a.dur))}</span>
      <span class="a-svc">${esc(a.serviceName)}</span>
      <span class="a-status">${STATUS[a.status].label}</span>
    </button>`;
  });

  html += `
    <div class="grid-wrap" id="gridWrap">
      <div class="grid" id="grid" style="grid-template-columns:var(--time-w) repeat(${pros.length}, var(--col-w));
        grid-template-rows:46px repeat(${slots.length}, var(--row-h))">${cells}</div>
    </div>
    <div class="legend">
      <span><i style="background:var(--g100);border-color:var(--g600)"></i>Agendado</span>
      <span><i style="background:var(--blue-bg);border-color:var(--blue)"></i>Confirmado</span>
      <span><i style="background:#e6efe8;border-color:var(--g800)"></i>Concluído</span>
      <span><i style="background:var(--red-bg);border-color:var(--red)"></i>Faltou</span>
      <span class="muted">· Clique num horário vazio para agendar, ou num agendamento para editar.</span>
    </div>`;

  // Lista do dia
  html += `<div class="section-title"><h2>Atendimentos do dia</h2><button class="btn btn-light btn-sm no-print" id="printDay">Imprimir</button></div>`;
  if (!dayAppts.length) {
    html += `<div class="card empty"><span>🌱</span>Nenhum atendimento marcado para este dia.</div>`;
  } else {
    html += `<div class="card table-wrap"><table>
      <thead><tr><th>Horário</th><th>Cliente</th><th>Telefone</th><th>Serviço</th><th>Profissional</th><th class="num">Valor</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dayAppts.map((a) => `
        <tr>
          <td><b>${a.time}</b> <span class="muted">– ${toTime(toMin(a.time) + Number(a.dur))}</span></td>
          <td>${esc(a.client)}${a.notes ? ` <span class="muted" title="${esc(a.notes)}">📝</span>` : ""}</td>
          <td class="muted">${esc(a.phone) || "—"}</td>
          <td>${esc(a.serviceName)}</td>
          <td>${esc(proById(a.proId)?.name || "—")}${outside.includes(a) ? ` <span class="pill pill-amber" title="Fora do horário da grade">fora da grade</span>` : ""}</td>
          <td class="num">${money(a.price)}</td>
          <td><span class="pill ${STATUS[a.status].pill}">${STATUS[a.status].label}</span>${a.status === "concluido" ? ` <span class="muted">${esc(a.payment)}</span>` : ""}</td>
          <td class="actions"><button class="btn btn-light btn-sm" data-appt="${a.id}">Editar</button></td>
        </tr>`).join("")}</tbody></table></div>`;
  }

  view.innerHTML = html;
  bindAgendaBar(view);

  $("#grid").addEventListener("click", (e) => {
    const ap = e.target.closest("[data-appt]");
    if (ap) return openAppointment(S.appts.find((a) => a.id === ap.dataset.appt));
    const cell = e.target.closest(".cell");
    if (cell) openAppointment({ date: agendaDate, time: cell.dataset.time, proId: cell.dataset.pro });
  });
  view.querySelector("tbody")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-appt]");
    if (b) openAppointment(S.appts.find((a) => a.id === b.dataset.appt));
  });
  $("#printDay")?.addEventListener("click", () => window.print());

  drawNowLine();
  if (isToday && !renderAgenda.scrolled) {
    renderAgenda.scrolled = true;
    const r = Math.max(0, Math.floor((nowMin - openMin) / step) - 1);
    const rowH = $(".g-time")?.offsetHeight || 40;
    $("#gridWrap").scrollTop = r * rowH;
  }
}

function bindAgendaBar(view) {
  $$("[data-nav]", view).forEach((b) => b.addEventListener("click", () => {
    const n = Number(b.dataset.nav);
    if (n === 0) agendaDate = todayISO();
    else { const d = fromISO(agendaDate); d.setDate(d.getDate() + n); agendaDate = toISO(d); }
    render();
  }));
  $("#agendaDate", view).addEventListener("change", (e) => { if (e.target.value) { agendaDate = e.target.value; render(); } });
}

function drawNowLine() {
  const grid = $("#grid");
  if (!grid || agendaDate !== todayISO()) return;
  $(".now-line", grid)?.remove();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const openMin = toMin(S.settings.open), closeMin = toMin(S.settings.close);
  if (nowMin < openMin || nowMin > closeMin) return;
  const head = $(".g-corner", grid);
  const rowH = $(".g-time", grid).offsetHeight;
  const line = document.createElement("div");
  line.className = "now-line";
  line.style.top = head.offsetHeight + ((nowMin - openMin) / Number(S.settings.step)) * rowH + "px";
  line.style.left = head.offsetWidth + "px";
  line.style.width = grid.scrollWidth - head.offsetWidth + "px";
  grid.appendChild(line);
}
setInterval(() => { if (currentView === "agenda") drawNowLine(); }, 60000);

function timeOptions(extra) {
  const set = new Set(gridSlots().map(toTime));
  if (extra) set.add(extra);
  return [...set].sort();
}
const DUR_OPTS = Array.from({ length: 24 }, (_, i) => (i + 1) * 15).map((m) => ({ value: m, label: fmtDur(m) }));

function openAppointment(a = {}) {
  const editing = !!a.id;
  const svc = a.serviceId ? serviceById(a.serviceId) : null;
  const prosOpts = S.pros.filter((p) => p.active || p.id === a.proId).map((p) => ({ value: p.id, label: p.name }));
  const clients = [...new Set(S.appts.map((x) => x.client))].sort((x, y) => x.localeCompare(y));
  const firstSvc = S.services[0];

  openForm({
    title: editing ? "Editar agendamento" : "Novo agendamento",
    values: {
      client: a.client, phone: a.phone, serviceId: editing && !a.serviceId ? "outro" : a.serviceId || firstSvc?.id || "",
      customService: editing && !a.serviceId ? a.serviceName : "",
      proId: a.proId || prosOpts[0]?.value, date: a.date || agendaDate, time: a.time || S.settings.open,
      dur: a.dur || svc?.dur || firstSvc?.dur || 60, price: a.price ?? svc?.price ?? firstSvc?.price ?? "",
      status: a.status || "agendado", payment: a.payment || "", notes: a.notes,
    },
    fields: [
      { name: "client", label: "Cliente", required: true, list: () => clients },
      { name: "phone", label: "Telefone / WhatsApp", type: "tel" },
      { name: "serviceId", label: "Serviço", type: "select", options: () => S.services.map((s) => ({ value: s.id, label: `${s.name} · ${money(s.price)}` })).concat([{ value: "outro", label: "Outro serviço…" }]) },
      { name: "proId", label: "Profissional", type: "select", required: true, options: prosOpts },
      { name: "date", label: "Data", type: "date", required: true },
      { name: "time", label: "Horário", type: "select", options: () => timeOptions(a.time) },
      { name: "dur", label: "Duração", type: "select", options: DUR_OPTS },
      { name: "price", label: "Valor (R$)", type: "number", step: "0.01", min: 0 },
      { name: "customService", label: "Nome do serviço", hint: "Só quando o serviço é “Outro”" },
      { name: "status", label: "Situação", type: "chips", full: true, options: Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })) },
      { name: "payment", label: "Forma de pagamento", type: "select", options: [{ value: "", label: "—" }, ...PAYMENTS], hint: "Obrigatório ao concluir" },
      { name: "notes", label: "Observações", type: "textarea", full: true },
    ],
    onChange(name, v) {
      if (name === "serviceId") {
        const s = serviceById(v.serviceId);
        if (s) { setValue("price", s.price); setValue("dur", s.dur); }
      }
      if (name === "client" && !v.phone) {
        const last = [...S.appts].reverse().find((x) => x.client.toLowerCase() === v.client.toLowerCase() && x.phone);
        if (last) setValue("phone", last.phone);
      }
      if (name === "status" && v.status === "concluido" && !v.payment) setValue("payment", "Pix");
    },
    onSave(v) {
      const s = serviceById(v.serviceId);
      const serviceName = s ? s.name : v.customService;
      if (v.serviceId === "outro" && !v.customService) { markError("customService"); toast("Informe o nome do serviço"); return false; }
      if (v.status === "concluido" && !v.payment) { markError("payment"); toast("Escolha a forma de pagamento"); return false; }
      const start = toMin(v.time), end = start + Number(v.dur);
      const clash = S.appts.find((x) => x.id !== a.id && x.proId === v.proId && x.date === v.date && x.status !== "faltou" &&
        toMin(x.time) < end && start < toMin(x.time) + Number(x.dur));
      if (clash) {
        markError("time");
        toast(`${proById(v.proId).name} já tem ${clash.client} às ${clash.time}`);
        return false;
      }
      const data = {
        client: v.client, phone: v.phone, serviceId: s ? s.id : "", serviceName, proId: v.proId, date: v.date,
        time: v.time, dur: Number(v.dur), price: Number(v.price) || 0, status: v.status, payment: v.payment, notes: v.notes,
      };
      let appt;
      if (editing) { appt = S.appts.find((x) => x.id === a.id); Object.assign(appt, data); }
      else { appt = { id: uid(), createdAt: new Date().toISOString(), ...data }; S.appts.push(appt); }
      syncApptFinance(appt);
      persist();
      agendaDate = appt.date;
      render();
      toast(editing ? "Agendamento atualizado 🌿" : "Agendamento criado 🌿");
    },
    onDelete: editing ? () => {
      if (!confirm(`Excluir o agendamento de ${a.client} às ${a.time}?`)) return false;
      S.appts = S.appts.filter((x) => x.id !== a.id);
      S.finance = S.finance.filter((f) => f.apptId !== a.id);
      persist(); render();
      toast("Agendamento excluído");
    } : null,
  });
}

// =========================================================
// PROFISSIONAIS
// =========================================================
function renderPros(view) {
  topAction(`<button class="btn">${plusIcon}<span>Nova profissional</span></button>`, () => openPro());
  const month = monthOf(todayISO());
  const monthAppts = S.appts.filter((a) => monthOf(a.date) === month && a.status === "concluido");

  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Profissionais ativas</small><strong>${activePros().length}</strong></div>
      <div class="stat"><small>Atendimentos concluídos (mês)</small><strong>${monthAppts.length}</strong></div>
      <div class="stat"><small>Faturamento (mês)</small><strong>${money(sum(monthAppts, (a) => a.price))}</strong></div>
    </div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Profissional</th><th>Função</th><th>Telefone</th><th class="num">Comissão</th><th class="num">Atend. (mês)</th><th class="num">Faturado (mês)</th><th>Situação</th><th></th></tr></thead>
      <tbody>${S.pros.map((p) => {
        const mine = monthAppts.filter((a) => a.proId === p.id);
        return `<tr>
          <td><span class="avatar-sm">${esc(initials(p.name))}</span> <b>${esc(p.name)}</b></td>
          <td>${esc(p.role) || '<span class="muted">—</span>'}</td>
          <td class="muted">${esc(p.phone) || "—"}</td>
          <td class="num">${Number(p.commission) || 0}%</td>
          <td class="num">${mine.length}</td>
          <td class="num">${money(sum(mine, (a) => a.price))}</td>
          <td><span class="pill ${p.active ? "pill-green" : "pill-gray"}">${p.active ? "Ativa" : "Inativa"}</span></td>
          <td class="actions"><button class="btn btn-light btn-sm" data-edit="${p.id}">Editar</button></td>
        </tr>`;
      }).join("")}</tbody></table></div>
    <p class="muted" style="margin-top:.8rem">Profissionais inativas não aparecem na grade da agenda, mas o histórico delas é mantido.</p>`;

  $("tbody", view).addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]");
    if (b) openPro(proById(b.dataset.edit));
  });
}

function openPro(p = {}) {
  const editing = !!p.id;
  openForm({
    title: editing ? `Editar ${p.name}` : "Nova profissional",
    values: { name: p.name, role: p.role, phone: p.phone, commission: p.commission ?? 0, active: p.active === false ? "0" : "1" },
    fields: [
      { name: "name", label: "Nome", required: true },
      { name: "role", label: "Função", list: () => ["Cabeleireira", "Cabeleireiro", "Manicure", "Esteticista", "Maquiadora", "Designer de sobrancelhas", "Recepcionista"] },
      { name: "phone", label: "Telefone", type: "tel" },
      { name: "commission", label: "Comissão (%)", type: "number", min: 0, step: "1" },
      { name: "active", label: "Situação", type: "select", options: [{ value: "1", label: "Ativa (aparece na agenda)" }, { value: "0", label: "Inativa" }] },
    ],
    onSave(v) {
      const data = { name: v.name, role: v.role, phone: v.phone, commission: Number(v.commission) || 0, active: v.active === "1" };
      if (editing) Object.assign(proById(p.id), data);
      else S.pros.push({ id: uid(), ...data });
      persist(); render();
      toast("Profissional salva 🌿");
    },
    onDelete: editing ? () => {
      const has = S.appts.some((a) => a.proId === p.id);
      if (has) {
        if (!confirm(`${p.name} tem atendimentos no histórico. Deseja marcá-la como inativa em vez de excluir?`)) return false;
        proById(p.id).active = false;
      } else {
        if (!confirm(`Excluir ${p.name}?`)) return false;
        S.pros = S.pros.filter((x) => x.id !== p.id);
      }
      persist(); render();
    } : null,
  });
}

// =========================================================
// SERVIÇOS
// =========================================================
function renderServices(view) {
  topAction(`<button class="btn">${plusIcon}<span>Novo serviço</span></button>`, () => openService());
  const cats = [...new Set(S.services.map((s) => s.cat || "Outros"))];
  view.innerHTML = cats.map((cat) => `
    <div class="section-title" style="margin-top:${cat === cats[0] ? 0 : "1.6rem"}"><h2>${esc(cat)}</h2></div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Serviço</th><th class="num">Duração</th><th class="num">Preço</th><th></th></tr></thead>
      <tbody>${S.services.filter((s) => (s.cat || "Outros") === cat).map((s) => `
        <tr><td><b>${esc(s.name)}</b></td><td class="num">${fmtDur(Number(s.dur))}</td><td class="num">${money(s.price)}</td>
        <td class="actions"><button class="btn btn-light btn-sm" data-edit="${s.id}">Editar</button></td></tr>`).join("")}
      </tbody></table></div>`).join("") || `<div class="card empty"><span>✂️</span>Nenhum serviço cadastrado.</div>`;
  view.addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]");
    if (b) openService(serviceById(b.dataset.edit));
  });
}

function openService(s = {}) {
  const editing = !!s.id;
  openForm({
    title: editing ? "Editar serviço" : "Novo serviço",
    values: { name: s.name, cat: s.cat, dur: s.dur || 60, price: s.price ?? "" },
    fields: [
      { name: "name", label: "Nome do serviço", required: true, full: true },
      { name: "cat", label: "Categoria", list: () => [...new Set(S.services.map((x) => x.cat).filter(Boolean))] },
      { name: "dur", label: "Duração", type: "select", options: DUR_OPTS },
      { name: "price", label: "Preço (R$)", type: "number", step: "0.01", min: 0, required: true },
    ],
    onSave(v) {
      const data = { name: v.name, cat: v.cat || "Outros", dur: Number(v.dur), price: Number(v.price) };
      if (editing) Object.assign(serviceById(s.id), data);
      else S.services.push({ id: uid(), ...data });
      persist(); render();
      toast("Serviço salvo 🌿");
    },
    onDelete: editing ? () => {
      if (!confirm(`Excluir o serviço "${s.name}"? Os agendamentos antigos continuam com o nome salvo.`)) return false;
      S.services = S.services.filter((x) => x.id !== s.id);
      persist(); render();
    } : null,
  });
}

// =========================================================
// ESTOQUE
// =========================================================
const stockFilter = { q: "", cat: "", low: false };

function renderStock(view) {
  topAction(`<button class="btn">${plusIcon}<span>Novo produto</span></button>`, () => openProduct());
  const cats = [...new Set(S.products.map((p) => p.cat).filter(Boolean))].sort();
  const list = S.products
    .filter((p) => !stockFilter.q || p.name.toLowerCase().includes(stockFilter.q.toLowerCase()))
    .filter((p) => !stockFilter.cat || p.cat === stockFilter.cat)
    .filter((p) => !stockFilter.low || Number(p.qty) <= Number(p.min))
    .sort((a, b) => a.name.localeCompare(b.name));

  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Produtos cadastrados</small><strong>${S.products.length}</strong></div>
      <div class="stat"><small>Itens em estoque</small><strong>${sum(S.products, (p) => p.qty)}</strong></div>
      <div class="stat"><small>Valor em estoque (custo)</small><strong>${money(sum(S.products, (p) => p.qty * p.cost))}</strong></div>
      <div class="stat ${lowStock().length ? "neg" : ""}"><small>Estoque baixo</small><strong>${lowStock().length}</strong></div>
    </div>
    <div class="toolbar">
      <input type="search" id="stockQ" placeholder="Buscar produto…" value="${esc(stockFilter.q)}" />
      <select id="stockCat"><option value="">Todas as categorias</option>${cats.map((c) => `<option ${c === stockFilter.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <label class="muted" style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" id="stockLow" ${stockFilter.low ? "checked" : ""}/> Só estoque baixo</label>
    </div>
    ${!S.products.length ? `<div class="card empty"><span>📦</span>Nenhum produto cadastrado ainda.<br/>Clique em <b>Novo produto</b> para começar.</div>` : `
    <div class="card table-wrap"><table>
      <thead><tr><th>Produto</th><th>Categoria</th><th class="num">Quantidade</th><th class="num">Mínimo</th><th class="num">Custo</th><th class="num">Venda</th><th>Situação</th><th></th></tr></thead>
      <tbody>${list.map((p) => {
        const low = Number(p.qty) <= Number(p.min);
        return `<tr>
          <td><b>${esc(p.name)}</b></td>
          <td class="muted">${esc(p.cat) || "—"}</td>
          <td class="num"><button class="icon-btn" style="width:26px;height:26px" data-dec="${p.id}" aria-label="Usar 1">−</button>
            <b style="display:inline-block;min-width:44px;text-align:center">${p.qty} ${esc(p.unit || "")}</b>
            <button class="icon-btn" style="width:26px;height:26px" data-inc="${p.id}" aria-label="Adicionar 1">+</button></td>
          <td class="num">${p.min}</td>
          <td class="num">${money(p.cost)}</td>
          <td class="num">${Number(p.price) ? money(p.price) : "—"}</td>
          <td><span class="pill ${low ? "pill-red" : "pill-green"}">${low ? "⚠ Baixo" : "OK"}</span></td>
          <td class="actions"><button class="btn btn-light btn-sm" data-move="${p.id}">Movimentar</button><button class="btn btn-light btn-sm" data-edit="${p.id}">Editar</button></td>
        </tr>`;
      }).join("") || `<tr><td colspan="8" class="empty">Nenhum produto encontrado.</td></tr>`}</tbody></table></div>`}

    <div class="section-title"><h2>Últimas movimentações</h2></div>
    ${S.moves.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th class="num">Qtd</th><th class="num">Valor total</th></tr></thead>
      <tbody>${S.moves.slice(-30).reverse().map((m) => `<tr>
        <td>${fmtDate(m.date)}</td><td>${esc(productById(m.productId)?.name || m.productName)}</td>
        <td><span class="pill ${{ entrada: "pill-green", uso: "pill-gray", venda: "pill-blue" }[m.type]}">${{ entrada: "Entrada", uso: "Uso no salão", venda: "Venda" }[m.type]}</span></td>
        <td class="num">${m.type === "entrada" ? "+" : "−"}${m.qty}</td><td class="num">${m.total ? money(m.total) : "—"}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty">Nenhuma movimentação registrada.</div>`}`;

  $("#stockQ").addEventListener("input", (e) => { stockFilter.q = e.target.value; render(); $("#stockQ").focus(); $("#stockQ").setSelectionRange(99, 99); });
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
      if (type === "uso" && Number(p.qty) <= 0) return toast("Estoque já está zerado");
      p.qty = Number(p.qty) + (type === "entrada" ? 1 : -1);
      S.moves.push({ id: uid(), date: todayISO(), productId: p.id, productName: p.name, type, qty: 1, total: 0 });
      persist(); render();
    }
  });
}

function openProduct(p = {}) {
  const editing = !!p.id;
  openForm({
    title: editing ? "Editar produto" : "Novo produto",
    values: { name: p.name, cat: p.cat, unit: p.unit || "un", qty: p.qty ?? 0, min: p.min ?? 2, cost: p.cost ?? "", price: p.price ?? "" },
    fields: [
      { name: "name", label: "Nome do produto", required: true, full: true },
      { name: "cat", label: "Categoria", list: () => [...new Set(["Cabelo", "Unhas", "Pele", "Descartáveis", "Limpeza", ...S.products.map((x) => x.cat).filter(Boolean)])] },
      { name: "unit", label: "Unidade", type: "select", options: ["un", "frasco", "caixa", "pacote", "ml", "g", "kg", "L"] },
      { name: "qty", label: "Quantidade atual", type: "number", min: 0, step: "1" },
      { name: "min", label: "Estoque mínimo (alerta)", type: "number", min: 0, step: "1" },
      { name: "cost", label: "Custo unitário (R$)", type: "number", step: "0.01", min: 0 },
      { name: "price", label: "Preço de venda (R$)", type: "number", step: "0.01", min: 0, hint: "Deixe vazio se for só para uso interno" },
    ],
    onSave(v) {
      const data = { name: v.name, cat: v.cat, unit: v.unit, qty: Number(v.qty) || 0, min: Number(v.min) || 0, cost: Number(v.cost) || 0, price: Number(v.price) || 0 };
      if (editing) Object.assign(productById(p.id), data);
      else S.products.push({ id: uid(), ...data });
      persist(); render();
      toast("Produto salvo 📦");
    },
    onDelete: editing ? () => {
      if (!confirm(`Excluir "${p.name}" do estoque?`)) return false;
      S.products = S.products.filter((x) => x.id !== p.id);
      persist(); render();
    } : null,
  });
}

function openMove(p) {
  const unitFor = (type) => (type === "venda" ? p.price || p.cost : p.cost);
  openForm({
    title: `Movimentar · ${p.name}`,
    values: { type: "entrada", qty: 1, unitValue: p.cost || "", date: todayISO(), finance: "1", method: "Pix" },
    fields: [
      { name: "type", label: "Tipo de movimentação", type: "chips", full: true, options: [
        { value: "entrada", label: "➕ Entrada (compra)" }, { value: "uso", label: "✂️ Uso no salão" }, { value: "venda", label: "🛍 Venda para cliente" }] },
      { name: "qty", label: `Quantidade (${p.unit || "un"})`, type: "number", min: 1, step: "1", required: true, hint: `Em estoque: ${p.qty}` },
      { name: "unitValue", label: "Valor unitário (R$)", type: "number", step: "0.01", min: 0 },
      { name: "date", label: "Data", type: "date", required: true },
      { name: "finance", label: "Lançar no financeiro?", type: "select", options: [{ value: "1", label: "Sim" }, { value: "0", label: "Não" }] },
      { name: "method", label: "Forma de pagamento", type: "select", options: PAYMENTS },
    ],
    onChange(name, v) {
      if (name === "type") {
        setValue("unitValue", unitFor(v.type) || "");
        setValue("finance", v.type === "uso" ? "0" : "1");
      }
    },
    onSave(v) {
      const qty = Number(v.qty);
      if (!(qty > 0)) { markError("qty"); return false; }
      if (v.type !== "entrada" && qty > Number(p.qty)) { markError("qty"); toast(`Só há ${p.qty} em estoque`); return false; }
      p.qty = Number(p.qty) + (v.type === "entrada" ? qty : -qty);
      const total = qty * (Number(v.unitValue) || 0);
      S.moves.push({ id: uid(), date: v.date, productId: p.id, productName: p.name, type: v.type, qty, total });
      if (v.finance === "1" && v.type !== "uso" && total > 0) {
        S.finance.push({
          id: uid(), type: v.type === "entrada" ? "out" : "in", date: v.date, method: v.method, value: total, source: "estoque",
          cat: v.type === "entrada" ? "Produtos" : "Venda de produtos",
          desc: `${v.type === "entrada" ? "Compra" : "Venda"}: ${p.name} (${qty} ${p.unit || "un"})`,
        });
      }
      persist(); render();
      toast("Estoque atualizado 📦");
    },
  });
}

// =========================================================
// FINANCEIRO
// =========================================================
const finFilter = { month: monthOf(todayISO()), type: "all", q: "" };

function renderFinance(view) {
  topAction(`<button class="btn btn-light">${plusIcon}<span>Saída</span></button>`, () => openEntry({ type: "out" }));
  topAction(`<button class="btn">${plusIcon}<span>Entrada</span></button>`, () => openEntry({ type: "in" }));

  const monthList = S.finance.filter((f) => monthOf(f.date) === finFilter.month);
  const ins = monthList.filter((f) => f.type === "in");
  const outs = monthList.filter((f) => f.type === "out");
  const totalIn = sum(ins, (f) => f.value), totalOut = sum(outs, (f) => f.value);
  const list = monthList
    .filter((f) => finFilter.type === "all" || f.type === finFilter.type)
    .filter((f) => !finFilter.q || (f.desc + f.cat).toLowerCase().includes(finFilter.q.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));

  const groupBy = (arr, key) => {
    const m = {};
    arr.forEach((f) => { m[f[key] || "—"] = (m[f[key] || "—"] || 0) + Number(f.value); });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  };

  view.innerHTML = `
    <div class="toolbar">
      <input type="month" id="finMonth" value="${finFilter.month}" />
      <div class="seg" id="finType">
        ${[["all", "Todos"], ["in", "Entradas"], ["out", "Saídas"]].map(([v, l]) => `<button data-v="${v}" class="${finFilter.type === v ? "active" : ""}">${l}</button>`).join("")}
      </div>
      <input type="search" id="finQ" placeholder="Buscar lançamento…" value="${esc(finFilter.q)}" />
    </div>
    <div class="stats">
      <div class="stat pos"><small>Entradas · ${fmtMonth(finFilter.month)}</small><strong>${money(totalIn)}</strong></div>
      <div class="stat neg"><small>Saídas</small><strong>${money(totalOut)}</strong></div>
      <div class="stat ${totalIn - totalOut >= 0 ? "pos" : "neg"}"><small>Saldo do mês</small><strong>${money(totalIn - totalOut)}</strong></div>
      <div class="stat"><small>Lançamentos</small><strong>${monthList.length}</strong></div>
    </div>
    <div class="grid-2">
      <div class="card card-pad"><h3>Entradas por forma de pagamento</h3>${barsHTML(groupBy(ins, "method"), money)}</div>
      <div class="card card-pad"><h3>Saídas por categoria</h3>${barsHTML(groupBy(outs, "cat"), money)}</div>
    </div>
    <div class="section-title"><h2>Lançamentos</h2></div>
    ${list.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Forma</th><th>Origem</th><th class="num">Valor</th><th></th></tr></thead>
      <tbody>${list.map((f) => `<tr>
        <td>${fmtDate(f.date)}</td>
        <td>${esc(f.desc)}</td>
        <td class="muted">${esc(f.cat)}</td>
        <td class="muted">${esc(f.method) || "—"}</td>
        <td>${f.apptId ? '<span class="pill pill-green">Agenda</span>' : f.source === "estoque" ? '<span class="pill pill-blue">Estoque</span>' : '<span class="pill pill-gray">Manual</span>'}</td>
        <td class="num" style="color:${f.type === "in" ? "var(--g700)" : "var(--red)"};font-weight:600">${f.type === "in" ? "+" : "−"} ${money(f.value)}</td>
        <td class="actions">${f.apptId ? `<button class="btn btn-light btn-sm" data-goto="${f.apptId}">Ver na agenda</button>` : `<button class="btn btn-light btn-sm" data-edit="${f.id}">Editar</button>`}</td>
      </tr>`).join("")}</tbody></table></div>` : `<div class="card empty"><span>💸</span>Nenhum lançamento neste período.<br/><span class="muted" style="font-size:.85rem;display:inline">Atendimentos concluídos na agenda entram aqui automaticamente.</span></div>`}`;

  $("#finMonth").addEventListener("change", (e) => { if (e.target.value) { finFilter.month = e.target.value; render(); } });
  $("#finType").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { finFilter.type = b.dataset.v; render(); } });
  $("#finQ").addEventListener("input", (e) => { finFilter.q = e.target.value; render(); $("#finQ").focus(); $("#finQ").setSelectionRange(99, 99); });
  view.querySelector("tbody")?.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.edit) openEntry(S.finance.find((f) => f.id === b.dataset.edit));
    if (b.dataset.goto) {
      const a = S.appts.find((x) => x.id === b.dataset.goto);
      if (a) { agendaDate = a.date; location.hash = "agenda"; }
    }
  });
}

function openEntry(f = {}) {
  const editing = !!f.id;
  const catsFor = (t) => (t === "in" ? CATS_IN : CATS_OUT);
  openForm({
    title: editing ? "Editar lançamento" : f.type === "in" ? "Nova entrada" : "Nova saída",
    values: { type: f.type || "out", date: f.date || todayISO(), desc: f.desc, cat: f.cat || catsFor(f.type || "out")[0], method: f.method || "Pix", value: f.value ?? "" },
    fields: [
      { name: "type", label: "Tipo", type: "chips", full: true, options: [{ value: "in", label: "⬆ Entrada" }, { value: "out", label: "⬇ Saída" }] },
      { name: "desc", label: "Descrição", required: true, full: true },
      { name: "value", label: "Valor (R$)", type: "number", step: "0.01", min: 0, required: true },
      { name: "date", label: "Data", type: "date", required: true },
      { name: "cat", label: "Categoria", type: "select", options: () => catsFor(f.type || "out") },
      { name: "method", label: "Forma de pagamento", type: "select", options: PAYMENTS },
    ],
    onChange(name, v) {
      if (name === "type") {
        $('[name="cat"]', $("#modalForm")).innerHTML = catsFor(v.type).map((c) => `<option>${esc(c)}</option>`).join("");
      }
    },
    onSave(v) {
      if (!(Number(v.value) > 0)) { markError("value"); return false; }
      const data = { type: v.type, date: v.date, desc: v.desc, cat: v.cat, method: v.method, value: Number(v.value) };
      if (editing) Object.assign(S.finance.find((x) => x.id === f.id), data);
      else S.finance.push({ id: uid(), source: "manual", ...data });
      finFilter.month = monthOf(v.date);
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

// Barras horizontais (uma série, uma cor; valor sempre escrito ao lado)
function barsHTML(entries, fmt = (v) => v) {
  if (!entries.length) return `<p class="muted">Sem dados no período.</p>`;
  const max = Math.max(...entries.map((e) => e[1])) || 1;
  return `<div class="bars">${entries.map(([label, value], i) => `
    <div class="bar-row" title="${esc(label)}: ${esc(fmt(value))}">
      <span class="label">${esc(label)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${(value / max) * 100}%;animation-delay:${i * 50}ms"></div></div>
      <span class="value">${fmt(value)}</span>
    </div>`).join("")}</div>`;
}

// =========================================================
// RELATÓRIOS
// =========================================================
let reportMonth = monthOf(todayISO());

function renderReports(view) {
  topAction(`<button class="btn btn-light">Imprimir</button>`, () => window.print());

  const appts = S.appts.filter((a) => monthOf(a.date) === reportMonth);
  const done = appts.filter((a) => a.status === "concluido");
  const missed = appts.filter((a) => a.status === "faltou");
  const revenue = sum(done, (a) => a.price);
  const fin = S.finance.filter((f) => monthOf(f.date) === reportMonth);
  const finIn = sum(fin.filter((f) => f.type === "in"), (f) => f.value);
  const finOut = sum(fin.filter((f) => f.type === "out"), (f) => f.value);

  const byPro = S.pros.map((p) => {
    const mine = done.filter((a) => a.proId === p.id);
    const total = sum(mine, (a) => a.price);
    return { p, count: mine.length, total, commission: (total * (Number(p.commission) || 0)) / 100 };
  }).filter((x) => x.count || x.p.active).sort((a, b) => b.total - a.total);
  const totalCommission = sum(byPro, (x) => x.commission);

  const svcCount = {};
  done.forEach((a) => { svcCount[a.serviceName] = (svcCount[a.serviceName] || 0) + 1; });
  const clients = {};
  done.forEach((a) => {
    const k = a.client.trim();
    clients[k] = clients[k] || { visits: 0, spent: 0 };
    clients[k].visits++; clients[k].spent += Number(a.price);
  });
  const topClients = Object.entries(clients).sort((a, b) => b[1].visits - a[1].visits || b[1].spent - a[1].spent).slice(0, 10);

  view.innerHTML = `
    <div class="toolbar"><input type="month" id="repMonth" value="${reportMonth}" /><span class="date-label" style="min-width:0">${fmtMonth(reportMonth)}</span></div>
    <div class="stats">
      <div class="stat"><small>Atendimentos concluídos</small><strong>${done.length}</strong></div>
      <div class="stat pos"><small>Faturamento em serviços</small><strong>${money(revenue)}</strong></div>
      <div class="stat"><small>Ticket médio</small><strong>${money(done.length ? revenue / done.length : 0)}</strong></div>
      <div class="stat"><small>Clientes atendidas</small><strong>${Object.keys(clients).length}</strong></div>
      <div class="stat ${missed.length ? "neg" : ""}"><small>Faltas</small><strong>${missed.length}</strong></div>
    </div>

    <div class="grid-2">
      <div class="card card-pad"><h3>Faturamento por profissional</h3>
        ${barsHTML(byPro.filter((x) => x.total > 0).map((x) => [x.p.name, x.total]), money)}</div>
      <div class="card card-pad"><h3>Serviços mais realizados</h3>
        ${barsHTML(Object.entries(svcCount).sort((a, b) => b[1] - a[1]).slice(0, 8), (v) => `${v}×`)}</div>
    </div>

    <div class="section-title"><h2>Comissões do mês</h2></div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Profissional</th><th class="num">Atendimentos</th><th class="num">Faturado</th><th class="num">Comissão</th><th class="num">A pagar</th></tr></thead>
      <tbody>${byPro.map((x) => `<tr><td><b>${esc(x.p.name)}</b></td><td class="num">${x.count}</td><td class="num">${money(x.total)}</td>
        <td class="num">${Number(x.p.commission) || 0}%</td><td class="num"><b>${money(x.commission)}</b></td></tr>`).join("")}
        <tr style="background:var(--g50)"><td><b>Total</b></td><td class="num"><b>${done.length}</b></td><td class="num"><b>${money(revenue)}</b></td><td></td><td class="num"><b>${money(totalCommission)}</b></td></tr>
      </tbody></table></div>
    ${byPro.every((x) => !Number(x.p.commission)) ? `<p class="muted" style="margin-top:.6rem">Dica: defina a % de comissão de cada uma em <a href="#profissionais" style="color:var(--g700)">Profissionais</a>.</p>` : ""}

    <div class="grid-2" style="margin-top:1.6rem">
      <div class="card card-pad"><h3>Resumo financeiro</h3>
        <table><tbody>
          <tr><td>Entradas (todas)</td><td class="num" style="color:var(--g700)">${money(finIn)}</td></tr>
          <tr><td>Saídas (todas)</td><td class="num" style="color:var(--red)">− ${money(finOut)}</td></tr>
          <tr><td><b>Saldo</b></td><td class="num"><b>${money(finIn - finOut)}</b></td></tr>
          <tr><td class="muted">Comissões calculadas</td><td class="num muted">− ${money(totalCommission)}</td></tr>
          <tr style="background:var(--g50)"><td><b>Lucro estimado</b></td><td class="num"><b>${money(finIn - finOut - totalCommission)}</b></td></tr>
        </tbody></table>
        <p class="muted" style="font-size:.78rem;margin-top:.6rem">Se você já lançou as comissões como saída no Financeiro, desconsidere a linha de comissões.</p>
      </div>
      <div class="card card-pad"><h3>Clientes mais frequentes</h3>
        ${topClients.length ? `<table><thead><tr><th>Cliente</th><th class="num">Visitas</th><th class="num">Gasto</th></tr></thead><tbody>
          ${topClients.map(([n, c]) => `<tr><td>${esc(n)}</td><td class="num">${c.visits}</td><td class="num">${money(c.spent)}</td></tr>`).join("")}
        </tbody></table>` : `<p class="muted">Sem atendimentos concluídos no período.</p>`}
      </div>
    </div>`;

  $("#repMonth").addEventListener("change", (e) => { if (e.target.value) { reportMonth = e.target.value; render(); } });
}

// =========================================================
// CONFIGURAÇÕES
// =========================================================
function renderConfig(view) {
  const st = S.settings;
  view.innerHTML = `
    <div class="grid-2">
      <div class="card card-pad">
        <h3>Dados do salão</h3>
        <div class="modal-body" style="padding:0">
          <div class="field full"><label>Nome do salão</label><input id="cfName" value="${esc(st.salonName)}" /></div>
          <div class="field"><label>Abre às</label><input type="time" id="cfOpen" value="${st.open}" step="1800" /></div>
          <div class="field"><label>Fecha às</label><input type="time" id="cfClose" value="${st.close}" step="1800" /></div>
          <div class="field full"><label>Intervalo da grade da agenda</label>
            <select id="cfStep">${[15, 30, 60].map((m) => `<option value="${m}" ${Number(st.step) === m ? "selected" : ""}>${m} minutos</option>`).join("")}</select></div>
        </div>
        <button class="btn" id="cfSave" style="margin-top:1rem">Salvar</button>
      </div>

      <div class="card card-pad">
        <h3>Backup dos dados</h3>
        <p class="muted" style="margin-bottom:1rem">Tudo fica salvo <b>neste navegador, neste computador</b>. Faça backup com frequência (ex.: toda semana) e guarde o arquivo no Google Drive ou pendrive. Se limpar o navegador ou trocar de computador, é só importar o backup.</p>
        <div style="display:flex;gap:.6rem;flex-wrap:wrap">
          <button class="btn" id="cfExport">⬇ Baixar backup</button>
          <label class="btn btn-light" style="cursor:pointer">⬆ Importar backup<input type="file" id="cfImport" accept="application/json,.json" hidden /></label>
        </div>
        <p class="muted" style="font-size:.78rem;margin-top:.8rem">${S.appts.length} agendamentos · ${S.products.length} produtos · ${S.finance.length} lançamentos</p>
      </div>
    </div>

    <div class="card card-pad" style="margin-top:1rem">
      <h3>Acesso ao sistema</h3>
      <p class="muted" style="margin-bottom:1rem">E-mail e senha usados na tela de entrada.</p>
      <div class="modal-body" style="padding:0">
        <div class="field"><label>Seu nome</label><input id="acName" value="${esc(window.Auth?.account()?.name || "")}" /></div>
        <div class="field"><label>E-mail</label><input type="email" id="acEmail" value="${esc(window.Auth?.account()?.email || "")}" /></div>
        <div class="field"><label>Nova senha</label><input type="password" id="acPass" placeholder="Deixe vazio para manter" autocomplete="new-password" /></div>
        <div class="field"><label>Confirmar nova senha</label><input type="password" id="acPass2" autocomplete="new-password" /></div>
        <div class="field full"><label>Senha atual *</label><input type="password" id="acCurrent" autocomplete="current-password" /></div>
      </div>
      <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap">
        <button class="btn" id="acSave">Salvar acesso</button>
        <button class="btn btn-light" id="acLogout">Sair do sistema</button>
      </div>
    </div>

    <div class="card card-pad" style="margin-top:1rem;border-color:#efc9bf">
      <h3 style="color:var(--red)">Zona de perigo</h3>
      <p class="muted" style="margin-bottom:1rem">Apaga todos os agendamentos, estoque e financeiro e volta para a configuração inicial. Não tem como desfazer.</p>
      <button class="btn btn-danger" id="cfReset">Apagar todos os dados</button>
    </div>`;

  $("#acLogout").addEventListener("click", () => window.Auth?.logout());
  $("#acSave").addEventListener("click", async () => {
    const email = $("#acEmail").value.trim(), pass = $("#acPass").value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast("Digite um e-mail válido");
    if (pass && pass.length < 6) return toast("A nova senha precisa ter pelo menos 6 caracteres");
    if (pass !== $("#acPass2").value) return toast("As senhas novas não conferem");
    if (!$("#acCurrent").value) return toast("Digite a senha atual para confirmar");
    const err = await window.Auth.changeCredentials({ current: $("#acCurrent").value, email, name: $("#acName").value.trim(), password: pass });
    if (err) return toast(err);
    render();
    toast("Acesso atualizado 🔒");
  });
  $("#cfSave").addEventListener("click", () => {
    const open = $("#cfOpen").value, close = $("#cfClose").value;
    if (!open || !close || toMin(close) <= toMin(open)) return toast("O horário de fechamento deve ser depois da abertura");
    Object.assign(S.settings, { salonName: $("#cfName").value.trim() || "Meu Salão", open, close, step: Number($("#cfStep").value) });
    persist();
    toast("Configurações salvas 🌿");
  });
  $("#cfExport").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `backup-salao-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Backup baixado ✅");
  });
  $("#cfImport").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.pros) || !Array.isArray(data.appts)) throw new Error("formato");
      if (!confirm("Importar este backup vai substituir todos os dados atuais. Continuar?")) return;
      S = { ...defaultState(), ...data };
      persist(); render();
      toast("Backup importado ✅");
    } catch (err) {
      toast("Arquivo de backup inválido");
    }
  });
  $("#cfReset").addEventListener("click", () => {
    if (!confirm("Tem certeza? Isso apaga TODOS os dados.")) return;
    if (prompt('Digite APAGAR para confirmar') !== "APAGAR") return;
    S = defaultState();
    persist(); render();
    toast("Dados apagados");
  });
}

// ---------------- Início ----------------
updateChrome();
route();
