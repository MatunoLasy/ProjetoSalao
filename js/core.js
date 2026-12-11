/* =========================================================
   Gestão do Salão · núcleo (dados, utilitários, modal, navegação)
   Os dados ficam salvos neste navegador (localStorage).
   ========================================================= */

// ?demo = modo demonstração: dados de exemplo guardados SEPARADOS dos dados reais
const DEMO = new URLSearchParams(location.search).has("demo");
const STORAGE_KEY = DEMO ? "luma_demo_v1" : "salao_gestao_v1";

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
const PAY_FIADO = "Fiado (pagar depois)";
const PAY_CREDIT = "Crédito da cliente";
const CATS_IN = ["Serviços", "Venda de produtos", "Pacotes", "Crédito de cliente", "Outros"];
const CATS_OUT = ["Produtos", "Aluguel", "Água / Luz / Internet", "Comissões / Salários", "Marketing", "Manutenção", "Impostos", "Taxas de cartão", "Outros"];

const ROLES = {
  admin: { label: "Administração", views: "*" },
  recepcao: { label: "Recepção", views: ["hoje", "agenda", "espera", "clientes", "kashback", "comandas", "caixa", "lembretes", "pacotes", "estoque"] },
  profissional: { label: "Profissional", views: ["agenda", "comissoes", "metas"] },
};

const DEFAULT_TEMPLATES = {
  reminder: "Olá, {nome}! 🌿 Passando para lembrar do seu horário no {salao}: {data} às {hora} — {servico} com {profissional}. Podemos confirmar?",
  birthday: "Feliz aniversário, {nome}! 🎉🌸 Toda a equipe do {salao} deseja um dia lindo. Venha comemorar com a gente!",
  inactive: "Oi, {nome}! Sentimos sua falta aqui no {salao} 💚 Que tal agendar um momento para você? É só responder esta mensagem.",
};

// ---------------- Utilitários ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const todayISO = () => toISO(new Date());
const addDays = (iso, n) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const addMonths = (iso, n) => { const d = fromISO(iso); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return toISO(d); };
const daysBetween = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5);
const monthOf = (iso) => iso.slice(0, 7);
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const money = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v, d = 2) => (Number(v) || 0).toLocaleString("pt-BR", { maximumFractionDigits: d });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = (iso) => (iso ? fromISO(iso).toLocaleDateString("pt-BR") : "—");
const fmtShort = (iso) => fromISO(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
const fmtLongDate = (iso) => fromISO(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const fmtMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); };
const fmtDur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ""}`);
const fmtDateTime = (ts) => new Date(ts).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const initials = (n) => String(n || "?").trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const digits = (s) => String(s || "").replace(/\D/g, "");

function toast(msg, opts = {}) {
  const t = $("#toast");
  // logo depois de salvar algo, o aviso oferece "Desfazer"
  const action = opts.action || (!opts.noUndo && Date.now() - (persist.at || 0) < 120 && UNDO.length ? "Desfazer" : "");
  const onAction = opts.onAction || undoLast;
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ""}`;
  if (action) t.querySelector("button").onclick = () => { t.classList.remove("show"); onAction(); };
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), opts.duration || (action ? 6000 : 2800));
}

function waLink(phone, text) {
  let d = digits(phone);
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}
function fillTemplate(tpl, vars) {
  return String(tpl || "").replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

// ---------------- Estado ----------------
function defaultSettings() {
  return {
    salonName: "Meu Salão", open: "08:00", close: "20:00", step: 30,
    fees: { "Cartão de débito": 1.5, "Cartão de crédito": 3.5 },
    commissionAfterFees: false,
    templates: { ...DEFAULT_TEMPLATES },
    closedDays: [],
    bigTicket: 300,
  };
}

function defaultState() {
  return {
    settings: defaultSettings(),
    pros: DEFAULT_PROS.map((name) => ({ id: uid(), name, role: "", phone: "", commission: 0, productCommission: 0, active: true })),
    services: DEFAULT_SERVICES.map(([name, cat, dur, price]) => ({ id: uid(), name, cat, dur, price, commission: "", consumes: [] })),
    clients: [],
    appts: [],
    comandas: [],
    cash: [],
    products: [],
    moves: [],
    finance: [],
    packages: [],
    clientPackages: [],
    waitlist: [],
    goals: { salon: 0, pros: {} },
    cashback: { pointsPerReal: 1, members: {}, moves: [], rewards: [] },
    onboard: { tourDone: false, dismissed: false, servicesReviewed: false, waVisited: false, celebrated: false },
    seq: { comanda: 0 },
  };
}

// Atualiza dados salvos por versões anteriores
function migrate(s) {
  const d = defaultState();
  s = { ...d, ...s };
  s.settings = { ...defaultSettings(), ...s.settings };
  if (s.settings.salonName === "Folha Verde") s.settings.salonName = "Meu Salão"; // nome provisório antigo
  s.settings.fees = { ...defaultSettings().fees, ...s.settings.fees };
  s.settings.templates = { ...DEFAULT_TEMPLATES, ...s.settings.templates };
  s.seq = { comanda: 0, ...s.seq };
  s.goals = { salon: 0, pros: {}, ...s.goals };
  s.cashback = { pointsPerReal: 1, members: {}, moves: [], rewards: [], ...s.cashback };
  delete s.settings.loyalty; // o antigo "Fidelidade" foi substituído pelo Kash Back
  s.onboard = { ...d.onboard, ...s.onboard };
  if (!Array.isArray(s.settings.closedDays)) s.settings.closedDays = [];
  s.services.forEach((x) => { if (!Array.isArray(x.consumes)) x.consumes = []; if (x.commission === undefined) x.commission = ""; });
  s.pros.forEach((p) => { if (p.productCommission === undefined) p.productCommission = 0; });
  s.finance.forEach((f) => { if (f.paid === undefined) { f.paid = true; f.paidAt = f.date; } if (!f.due) f.due = f.date; });
  // clientes a partir dos agendamentos antigos
  s.appts.forEach((a) => {
    if (a.type === "block" || a.clientId) return;
    let c = s.clients.find((x) => norm(x.name) === norm(a.client));
    if (!c) { c = { id: uid(), name: a.client, phone: a.phone || "", email: "", birth: "", notes: "", tags: "", credit: 0, points: 0, createdAt: a.date }; s.clients.push(c); }
    a.clientId = c.id;
  });
  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) { /* sem acesso ao armazenamento */ }
  return defaultState();
}

let S = load();

// Histórico de alterações para "Desfazer" (Ctrl+Z)
const UNDO = [];
let lastSaved = JSON.stringify(S);

function persist() {
  const json = JSON.stringify(S);
  if (json !== lastSaved) { UNDO.push(lastSaved); if (UNDO.length > 25) UNDO.shift(); persist.at = Date.now(); }
  lastSaved = json;
  try { localStorage.setItem(STORAGE_KEY, json); }
  catch (e) { toast("⚠️ Não foi possível salvar neste navegador", { noUndo: true }); }
  updateChrome();
}

function undoLast() {
  if (!UNDO.length) return toast("Nada para desfazer", { noUndo: true });
  S = migrate(JSON.parse(UNDO.pop()));
  lastSaved = JSON.stringify(S);
  try { localStorage.setItem(STORAGE_KEY, lastSaved); } catch (e) { /* ignora */ }
  updateChrome();
  closeModal?.();
  render();
  toast("Desfeito ↩", { noUndo: true });
}

const proById = (id) => S.pros.find((p) => p.id === id);
const serviceById = (id) => S.services.find((s) => s.id === id);
const productById = (id) => S.products.find((p) => p.id === id);
const clientById = (id) => S.clients.find((c) => c.id === id);
const comandaById = (id) => S.comandas.find((c) => c.id === id);
const packageById = (id) => S.packages.find((p) => p.id === id);
const activePros = () => S.pros.filter((p) => p.active);
const lowStock = () => S.products.filter((p) => Number(p.qty) <= Number(p.min));
const openCash = () => S.cash.find((c) => !c.closedAt);
const proName = (id) => proById(id)?.name || "—";

function findOrCreateClient(name, phone) {
  name = String(name || "").trim();
  if (!name) return null;
  let c = S.clients.find((x) => norm(x.name) === norm(name)) || (digits(phone).length >= 8 && S.clients.find((x) => digits(x.phone) === digits(phone)));
  if (!c) {
    c = { id: uid(), name, phone: phone || "", email: "", birth: "", notes: "", tags: "", credit: 0, points: 0, createdAt: todayISO() };
    S.clients.push(c);
  } else if (phone && !c.phone) c.phone = phone;
  return c;
}

// Nome mostrado no sistema: apelido (se escolhido) ou nome
const clientDisplayName = (c) => (c ? (c.showNick && c.nick ? c.nick : c.name) : "");
const clientFirstName = (c) => (c ? (c.showNick && c.nick ? c.nick : String(c.name || "").split(" ")[0]) : "");
function apptClientName(a) { const c = clientById(a.clientId); return c ? clientDisplayName(c) : a.client; }
function comandaClientName(k) { const c = clientById(k.clientId); return c ? clientDisplayName(c) : k.clientName; }

// Débito (fiado) em aberto da cliente
const clientDebt = (id) => sum(S.finance.filter((f) => f.clientId === id && f.type === "in" && !f.paid), (f) => f.value);

// ---------------- Usuário / permissões ----------------
function currentUser() { return window.Auth?.currentUser?.() || { role: "admin", name: "Administração" }; }
function canView(view) {
  const r = ROLES[currentUser().role] || ROLES.admin;
  return r.views === "*" || r.views.includes(view);
}
const isAdmin = () => currentUser().role === "admin";
const myProId = () => (currentUser().role === "profissional" ? currentUser().proId : null);

function updateChrome() {
  $("#brandName").textContent = S.settings.salonName || "Meu Salão";
  document.title = `${S.settings.salonName || "Salão"} · LUMA`;
  const badge = (id, n) => { const b = $(id); if (b) { b.hidden = !n; b.textContent = n; } };
  badge("#stockBadge", lowStock().length);
  badge("#comandaBadge", S.comandas.filter((c) => c.status === "aberta").length);
  badge("#waitBadge", S.waitlist.length);
  const cashDot = $("#cashDot");
  if (cashDot) cashDot.hidden = !openCash();
  $$("#menu a[data-view]").forEach((a) => { a.hidden = !canView(a.dataset.view); });
  $$("#menu .menu-group").forEach((g) => {
    let el = g.nextElementSibling, any = false;
    while (el && !el.classList.contains("menu-group")) { if (!el.hidden) any = true; el = el.nextElementSibling; }
    g.hidden = !any;
  });
}

// ---------------- Modal / formulários ----------------
let modalCfg = null;

function fieldHTML(f, v) {
  const val = v ?? f.default ?? "";
  if (f.type === "html") return `<div class="field ${f.full !== false ? "full" : ""}">${f.html}</div>`;
  if (f.type === "photo") return photoFieldHTML(f, val);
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
  } else if (f.type === "rows") {
    // lista de linhas (ex.: produtos consumidos por serviço)
    const rows = Array.isArray(val) ? val : [];
    input = `<div class="rows" data-rows="${f.name}">${rows.map((r) => f.rowHTML(r)).join("")}</div>
      <button type="button" class="btn btn-light btn-sm" data-addrow="${f.name}" style="align-self:flex-start">+ Adicionar</button>`;
  } else {
    const list = f.list ? `list="dl-${f.name}"` : "";
    const dl = f.list ? `<datalist id="dl-${f.name}">${f.list().map((x) => `<option value="${esc(x)}">`).join("")}</datalist>` : "";
    input = `<input type="${f.type || "text"}" name="${f.name}" value="${esc(val)}" ${list} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ""}
      ${f.step ? `step="${f.step}"` : ""} ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.max !== undefined ? `max="${f.max}"` : ""} autocomplete="off" />${dl}`;
  }
  return `<div class="field ${f.full ? "full" : ""}" data-field="${f.name}" ${f.hidden ? "hidden" : ""}>
    <label>${f.label}${req}</label>${input}${f.hint ? `<span class="hint">${f.hint}</span>` : ""}</div>`;
}

function formValues() {
  const out = {};
  modalCfg.fields.forEach((f) => {
    if (!f.name) return;
    if (f.type === "rows") {
      out[f.name] = $$(`[data-rows="${f.name}"] .row-item`).map((row) => f.readRow(row)).filter(Boolean);
      return;
    }
    const el = $(`[name="${f.name}"]`, $("#modalForm"));
    if (!el) return;
    out[f.name] = f.type === "number" ? (el.value === "" ? "" : Number(el.value)) : f.type === "checkbox" ? el.checked : el.value.trim();
  });
  return out;
}

function setValue(name, value) {
  const el = $(`[name="${name}"]`, $("#modalForm"));
  if (!el) return;
  el.value = value;
  el._ssRefresh?.();
  const chips = $(`[data-chips="${name}"]`);
  if (chips) $$("button", chips).forEach((b) => b.classList.toggle("active", b.dataset.value === String(value)));
}
function showField(name, show) { const el = $(`[data-field="${name}"]`); if (el) el.hidden = !show; }

function markError(name) {
  const el = $(`[data-field="${name}"]`);
  if (el) { el.classList.remove("error"); void el.offsetWidth; el.classList.add("error"); }
}

function openForm(cfg) {
  modalCfg = cfg;
  const values = cfg.values || {};
  $("#modalTitle").textContent = cfg.title;
  $("#modalForm").classList.toggle("wide", !!cfg.wide);
  $("#modalBody").innerHTML = cfg.fields.map((f) => fieldHTML(f, values[f.name])).join("");
  $("#modalFooter").innerHTML = `
    ${cfg.onDelete ? `<button type="button" class="btn btn-danger" data-delete>${cfg.deleteLabel || "Excluir"}</button>` : ""}
    ${(cfg.extraButtons || []).map((b, i) => `<button type="button" class="btn ${b.cls || "btn-light"}" data-extra="${i}">${b.label}</button>`).join("")}
    <span class="spacer"></span>
    <button type="button" class="btn btn-light" data-close>${cfg.cancelLabel || "Cancelar"}</button>
    ${cfg.onSave ? `<button type="submit" class="btn">${cfg.saveLabel || "Salvar"}</button>` : ""}`;
  $("#modal").classList.add("open");
  $("#modal").setAttribute("aria-hidden", "false");
  cfg.fields.filter((f) => f.clientPicker).forEach((f) => window.attachClientPicker?.($(`[name="${f.name}"]`, $("#modalForm"))));
  cfg.onOpen?.();
  setTimeout(() => $("input:not([type=hidden]):not([type=file]), .ss-btn, select:not(.ss-native), textarea", $("#modalBody"))?.focus(), 60);
}
function closeModal() {
  if ($("#modal").contains(document.activeElement)) document.activeElement.blur();
  $("#modal").classList.remove("open");
  $("#modal").setAttribute("aria-hidden", "true");
  modalCfg = null;
}

$("#modalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!modalCfg?.onSave) return;
  $$(".field.error").forEach((f) => f.classList.remove("error"));
  const v = formValues();
  const missing = modalCfg.fields.filter((f) => f.required && !f.hidden && $(`[data-field="${f.name}"]`)?.hidden !== true && (v[f.name] === "" || v[f.name] === undefined));
  if (missing.length) { missing.forEach((f) => markError(f.name)); return toast("Preencha os campos obrigatórios"); }
  if (modalCfg.onSave(v) !== false) closeModal();
});
$("#modalForm").addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) return closeModal();
  if (e.target.closest("[data-delete]") && modalCfg?.onDelete) {
    if (modalCfg.onDelete() !== false) closeModal();
    return;
  }
  const extra = e.target.closest("[data-extra]");
  if (extra && modalCfg) {
    const b = modalCfg.extraButtons[Number(extra.dataset.extra)];
    if (b.onClick(formValues()) !== false) closeModal();
    return;
  }
  const add = e.target.closest("[data-addrow]");
  if (add) {
    const f = modalCfg.fields.find((x) => x.name === add.dataset.addrow);
    $(`[data-rows="${f.name}"]`).insertAdjacentHTML("beforeend", f.rowHTML({}));
    return;
  }
  if (e.target.closest("[data-delrow]")) { e.target.closest(".row-item").remove(); return; }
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
const VIEWS = {};
let currentView = "agenda";
let routeParam = null;

function route() {
  const [name, param] = location.hash.slice(1).split("/");
  const start = S.settings.startView === "hoje" && VIEWS.hoje && canView("hoje") ? "hoje" : "agenda";
  currentView = VIEWS[name] && canView(name) ? name : start;
  routeParam = param ? decodeURIComponent(param) : null;
  $$("#menu a").forEach((a) => a.classList.toggle("active", a.dataset.view === currentView));
  $("#viewTitle").textContent = VIEWS[currentView].title;
  closeMenu();
  updateChrome();
  render(true);
}
function go(view, param) {
  const h = `#${view}${param ? "/" + encodeURIComponent(param) : ""}`;
  if (location.hash === h) route(); else location.hash = h;
}
function render(animate = false) {
  const old = $("#view");
  const view = old.cloneNode(false); // nova seção = sem listeners antigos
  if (!animate) view.style.animation = "none";
  old.replaceWith(view);
  $("#topbarActions").innerHTML = "";
  VIEWS[currentView].render(view, routeParam);
  document.dispatchEvent(new CustomEvent("luma:render", { detail: view }));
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
const waIcon = `<svg viewBox="0 0 24 24"><path d="M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6L3 21z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.2-1.8-1-1 .8c-1-.4-2-1.4-2.4-2.4l.8-1-1-1.8L9 9.5z"/></svg>`;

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

// Colunas verticais (ex.: faturamento por dia)
function columnsHTML(entries, fmt = (v) => v) {
  const max = Math.max(...entries.map((e) => e[1]), 0) || 1;
  return `<div class="cols">${entries.map(([label, value], i) => `
    <div class="col" title="${esc(label)}: ${esc(fmt(value))}">
      <div class="col-track"><div class="col-fill" style="height:${(value / max) * 100}%;animation-delay:${i * 15}ms"></div></div>
      <small>${esc(label)}</small>
    </div>`).join("")}</div>`;
}

function emptyHTML(icon, text) { return `<div class="card empty"><span>${icon}</span>${text}</div>`; }

function tabsHTML(id, tabs, active) {
  return `<div class="seg" id="${id}">${tabs.map(([v, l]) => `<button data-v="${v}" class="${active === v ? "active" : ""}">${l}</button>`).join("")}</div>`;
}


// =========================================================
// FOTOS (clientes, profissionais, usuários, produtos, serviços, pacotes)
// =========================================================
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const safePhoto = (src) => (typeof src === "string" && PHOTO_RE.test(src) ? src : "");
const giftIcon = `<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1"/></svg>`;
const scissorsIcon = `<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 7.5 20 18M8.5 16.5 20 6"/></svg>`;
const bottleIcon = `<svg viewBox="0 0 24 24"><path d="M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z"/><path d="M8 13h8"/></svg>`;
const camIcon = `<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>`;
const galIcon = `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="M21 16l-5-5-8 8"/></svg>`;

function avatarHTML(o, cls = "avatar-sm") {
  const src = safePhoto(o?.photo);
  return src ? `<span class="${cls} photo"><img src="${src}" alt="" loading="lazy" /></span>` : `<span class="${cls}">${esc(initials(o?.name || o?.email || "?"))}</span>`;
}
function thumbHTML(o, icon, cls = "thumb") {
  const src = safePhoto(o?.photo);
  return src ? `<span class="${cls} photo"><img src="${src}" alt="" loading="lazy" /></span>` : `<span class="${cls} ph">${icon}</span>`;
}

function photoFieldHTML(f, val) {
  const src = safePhoto(val);
  const fallback = f.fallback ? f.fallback() : "";
  return `<div class="field full photo-field" data-field="${f.name}" data-photo="${f.name}">
    <input type="hidden" name="${f.name}" value="${esc(src)}" />
    <div class="photo-preview ${f.round === false ? "square" : ""}">${src ? `<img src="${src}" alt="" />` : `<span>${fallback}</span>`}</div>
    <div class="photo-side">
      <label>${f.label}</label>
      <div class="photo-btns">
        <button type="button" class="btn btn-light btn-sm" data-photo-cam>${camIcon} Tirar foto</button>
        <button type="button" class="btn btn-light btn-sm" data-photo-pick>${galIcon} Escolher da galeria</button>
        <button type="button" class="btn btn-danger btn-sm" data-photo-del ${src ? "" : "hidden"}>Remover</button>
      </div>
      <input type="file" accept="image/*" capture="user" hidden data-cam-input />
      <input type="file" accept="image/*" hidden data-pick-input />
    </div>
  </div>`;
}

// Recorta no centro (quadrado) e reduz para guardar leve no navegador
function imageToPhoto(source, w, h, max = 240) {
  const side = Math.min(w, h);
  const c = document.createElement("canvas");
  c.width = c.height = Math.min(max, side);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.78);
}
function fileToPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) return reject(new Error("tipo"));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { try { resolve(imageToPhoto(img, img.naturalWidth, img.naturalHeight)); } catch (e) { reject(e); } URL.revokeObjectURL(url); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("imagem")); };
    img.src = url;
  });
}
function setPhoto(box, src) {
  const name = box.dataset.photo;
  $(`[name="${name}"]`, box).value = src || "";
  const f = modalCfg?.fields.find((x) => x.name === name);
  $(".photo-preview", box).innerHTML = src ? `<img src="${src}" alt="" />` : `<span>${f?.fallback ? f.fallback() : ""}</span>`;
  $("[data-photo-del]", box).hidden = !src;
}

// Câmera no computador (no celular abre a câmera do próprio aparelho)
const isTouch = () => matchMedia("(pointer: coarse)").matches;
function openCamera(onShot, onFail) {
  if (!navigator.mediaDevices?.getUserMedia) return onFail();
  let facing = "user", stream = null;
  const ov = document.createElement("div");
  ov.className = "cam-overlay";
  ov.innerHTML = `<div class="cam-card"><video autoplay playsinline muted></video><div class="cam-ring"></div>
    <div class="cam-actions"><button type="button" class="btn btn-light" data-cam-cancel>Cancelar</button>
    <button type="button" class="cam-shot" data-cam-shot aria-label="Tirar foto"></button>
    <button type="button" class="btn btn-light" data-cam-flip>Trocar câmera</button></div></div>`;
  document.body.appendChild(ov);
  const video = $("video", ov);
  const stop = () => stream?.getTracks().forEach((t) => t.stop());
  const close = () => { stop(); ov.remove(); };
  const start = () => {
    stop();
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false })
      .then((st) => { stream = st; video.srcObject = st; })
      .catch(() => { close(); onFail(); });
  };
  ov.addEventListener("click", (e) => {
    if (e.target.closest("[data-cam-cancel]") || e.target === ov) close();
    if (e.target.closest("[data-cam-flip]")) { facing = facing === "user" ? "environment" : "user"; start(); }
    if (e.target.closest("[data-cam-shot]") && video.videoWidth) { onShot(imageToPhoto(video, video.videoWidth, video.videoHeight)); close(); }
  });
  start();
}

$("#modalForm").addEventListener("click", (e) => {
  const box = e.target.closest("[data-photo]");
  if (!box) return;
  if (e.target.closest("[data-photo-pick]")) $("[data-pick-input]", box).click();
  if (e.target.closest("[data-photo-cam]")) {
    if (isTouch()) $("[data-cam-input]", box).click();
    else openCamera((src) => setPhoto(box, src), () => { toast("Câmera indisponível — escolha uma foto do computador"); $("[data-pick-input]", box).click(); });
  }
  if (e.target.closest("[data-photo-del]")) setPhoto(box, "");
});
$("#modalForm").addEventListener("change", (e) => {
  const input = e.target.closest("[data-cam-input],[data-pick-input]");
  if (!input) return;
  const box = input.closest("[data-photo]");
  fileToPhoto(input.files[0]).then((src) => setPhoto(box, src)).catch(() => toast("Não foi possível ler essa imagem"));
  input.value = "";
});
