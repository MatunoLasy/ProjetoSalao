/* =========================================================
   Pesquisa em todo o sistema
   1) Busca geral (Ctrl+K)
   2) Filtro instantâneo nas listas (.live-search)
   3) Seleções com pesquisa (substitui listas longas)
   4) Seletor rápido para adicionar itens (comanda)
   ========================================================= */
const searchIcon = `<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`;
const SEARCH_MEMO = {};

// Palavras em qualquer ordem, sem acento e sem diferenciar maiúsculas
function matches(text, q) {
  const t = norm(text);
  const qd = digits(q);
  return norm(q).split(/\s+/).filter(Boolean).every((w) => t.includes(w)) || (qd.length >= 3 && digits(text).includes(qd));
}

// ---------------- 2) Filtro nas listas ----------------
function searchHTML(key, placeholder, target) {
  return `<label class="search-box">${searchIcon}<input type="search" class="live-search" data-key="${key}" data-target="${target}"
    placeholder="${esc(placeholder)}" value="${esc(SEARCH_MEMO[key] || "")}" autocomplete="off" /><kbd>/</kbd></label>`;
}

function applyLiveSearch(input) {
  const q = input.value.trim();
  SEARCH_MEMO[input.dataset.key] = input.value;
  const scope = input.closest(".view") || document;
  const items = $$(input.dataset.target, scope);
  let shown = 0;
  items.forEach((el) => { const ok = !q || matches(el.textContent + " " + (el.dataset.search || ""), q); el.hidden = !ok; if (ok) shown++; });
  $$("[data-search-group]", scope).forEach((g) => { g.hidden = !!q && !$$(input.dataset.target, g).some((el) => !el.hidden); });
  let empty = $(".search-empty", scope);
  if (q && !shown && items.length) {
    if (!empty) { empty = document.createElement("div"); empty.className = "search-empty card empty"; input.closest(".toolbar, .search-row")?.after(empty); }
    if (empty) empty.innerHTML = `<span>🔎</span>Nada encontrado para “<b>${esc(q)}</b>”.`;
  } else empty?.remove();
}
document.addEventListener("input", (e) => { if (e.target.classList?.contains("live-search")) applyLiveSearch(e.target); });

// atalho "/" foca a busca da tela
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !modalCfg) {
    const s = $("#view .live-search, #view input[type=search]");
    if (s) { e.preventDefault(); s.focus(); s.select(); }
  }
});

// ---------------- 3) Seleções com pesquisa ----------------
const SS_MIN = 7; // a partir de quantas opções a lista ganha pesquisa
let ssOpen = null;

function makeSearchable(sel) {
  if (sel._ss || sel.dataset.nosearch !== undefined || sel.multiple) return;
  if (sel.options.length < SS_MIN && sel.dataset.search === undefined) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "ss-btn " + (sel.className || "");
  btn.innerHTML = `<span class="ss-label"></span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`;
  sel.classList.add("ss-native");
  sel.tabIndex = -1;
  sel.after(btn);
  sel._ss = btn;
  const refresh = () => {
    $(".ss-label", btn).textContent = sel.selectedOptions[0]?.textContent || "Selecione…";
    btn.disabled = sel.disabled;
  };
  sel._ssRefresh = refresh;
  refresh();
  sel.addEventListener("change", refresh);
  new MutationObserver(refresh).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  btn.addEventListener("click", () => openSS(sel, btn));
  btn.addEventListener("keydown", (e) => { if (/^(ArrowDown|Enter| )$/.test(e.key) || (e.key.length === 1 && /\S/.test(e.key))) { e.preventDefault(); openSS(sel, btn, e.key.length === 1 ? e.key : ""); } });
}

function closeSS() { if (ssOpen) { ssOpen.panel.remove(); ssOpen = null; } }

function openSS(sel, btn, initial = "") {
  closeSS();
  const panel = document.createElement("div");
  panel.className = "ss-panel";
  panel.innerHTML = `<label class="ss-search">${searchIcon}<input type="search" placeholder="Pesquisar…" autocomplete="off" /></label><div class="ss-list" role="listbox"></div>`;
  document.body.appendChild(panel);
  const r = btn.getBoundingClientRect();
  const w = Math.max(r.width, 240);
  panel.style.width = w + "px";
  panel.style.left = Math.min(r.left, innerWidth - w - 8) + "px";
  const below = innerHeight - r.bottom;
  if (below < 300 && r.top > below) { panel.style.bottom = innerHeight - r.top + 4 + "px"; panel.classList.add("up"); }
  else panel.style.top = r.bottom + 4 + "px";
  const input = $("input", panel), list = $(".ss-list", panel);
  const opts = [...sel.options].map((o, i) => ({ i, value: o.value, label: o.textContent, disabled: o.disabled }));
  let active = 0, shown = [];
  const draw = () => {
    const q = input.value.trim();
    shown = opts.filter((o) => !q || matches(o.label, q));
    active = Math.max(0, shown.findIndex((o) => o.value === sel.value && !q));
    list.innerHTML = shown.length ? shown.map((o, k) => `<button type="button" class="ss-opt ${o.value === sel.value ? "sel" : ""} ${k === active ? "act" : ""}" data-k="${k}" ${o.disabled ? "disabled" : ""}>${highlight(o.label, q)}</button>`).join("")
      : `<div class="ss-none">Nada encontrado</div>`;
    list.querySelector(".act")?.scrollIntoView({ block: "nearest" });
  };
  const pick = (o) => {
    if (!o || o.disabled) return;
    sel.value = o.value;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    closeSS();
    btn.focus();
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); active = Math.max(0, Math.min(shown.length - 1, active + (e.key === "ArrowDown" ? 1 : -1))); $$(".ss-opt", list).forEach((b, k) => b.classList.toggle("act", k === active)); list.querySelector(".act")?.scrollIntoView({ block: "nearest" }); }
    if (e.key === "Enter") { e.preventDefault(); pick(shown[active]); }
    if (e.key === "Escape") { e.stopPropagation(); closeSS(); btn.focus(); }
    if (e.key === "Tab") closeSS();
  });
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => { const b = e.target.closest(".ss-opt"); if (b) pick(shown[Number(b.dataset.k)]); });
  ssOpen = { panel, btn };
  input.value = initial;
  draw();
  input.focus();
}
function highlight(label, q) {
  let out = esc(label);
  norm(q).split(/\s+/).filter((w) => w.length > 0).forEach((w) => {
    const i = norm(label).indexOf(w);
    if (i >= 0) { const raw = label.slice(i, i + w.length); out = out.replace(esc(raw), `<mark>${esc(raw)}</mark>`); }
  });
  return out;
}
document.addEventListener("mousedown", (e) => { if (ssOpen && !ssOpen.panel.contains(e.target) && e.target !== ssOpen.btn && !ssOpen.btn.contains(e.target)) closeSS(); });
addEventListener("resize", closeSS);
document.addEventListener("scroll", (e) => { if (ssOpen && !ssOpen.panel.contains(e.target)) closeSS(); }, true);

// aplica automaticamente nas telas e nos formulários
function enhanceSelects(root) { $$("select", root).forEach(makeSearchable); }
new MutationObserver((muts) => {
  muts.forEach((m) => m.addedNodes.forEach((n) => {
    if (n.nodeType !== 1) return;
    if (n.tagName === "SELECT") makeSearchable(n); else if (n.querySelector) enhanceSelects(n);
  }));
}).observe(document.querySelector(".app"), { childList: true, subtree: true });
new MutationObserver(() => enhanceSelects($("#modalBody"))).observe($("#modalBody"), { childList: true });

// ---------------- 4) Seletor rápido (lista de resultados embaixo de um campo) ----------------
function quickPicker(input, getItems, onPick) {
  const wrap = input.closest(".qp") || input.parentElement;
  const box = document.createElement("div");
  box.className = "qp-results";
  box.hidden = true;
  wrap.appendChild(box);
  let items = [], active = 0;
  const draw = () => {
    const q = input.value.trim();
    items = q ? getItems().filter((it) => matches(it.label + " " + (it.extra || ""), q)).slice(0, 12) : getItems().slice(0, 8);
    active = 0;
    box.innerHTML = items.length ? items.map((it, k) => `<button type="button" class="qp-item ${k ? "" : "act"}" data-k="${k}">
      ${it.thumb || ""}<span><b>${highlight(it.label, q)}</b>${it.extra ? `<small>${esc(it.extra)}</small>` : ""}</span>${it.tag ? `<span class="kind kind-${it.kindClass || ""}">${it.tag}</span>` : ""}${it.price !== undefined ? `<em>${money(it.price)}</em>` : ""}</button>`).join("")
      : `<div class="ss-none">Nada encontrado</div>`;
    box.hidden = false;
  };
  const pick = (it) => { if (!it) return; input.value = ""; box.hidden = true; onPick(it); };
  input.addEventListener("input", () => (input.value.trim() ? draw() : (box.hidden = true)));
  input.addEventListener("click", draw);
  input.addEventListener("keydown", (e) => {
    if (box.hidden) { if (e.key === "ArrowDown") { e.preventDefault(); draw(); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); active = Math.max(0, Math.min(items.length - 1, active + (e.key === "ArrowDown" ? 1 : -1))); $$(".qp-item", box).forEach((b, k) => b.classList.toggle("act", k === active)); }
    if (e.key === "Enter") { e.preventDefault(); pick(items[active]); }
    if (e.key === "Escape") { box.hidden = true; input.blur(); }
  });
  input.addEventListener("blur", () => setTimeout(() => { box.hidden = true; }, 150));
  box.addEventListener("mousedown", (e) => e.preventDefault());
  box.addEventListener("click", (e) => { const b = e.target.closest(".qp-item"); if (b) pick(items[Number(b.dataset.k)]); });
}

// ---------------- 1) Busca geral ----------------
function globalResults(q) {
  const out = [];
  const add = (group, list) => { if (list.length) out.push({ group, list }); };
  const limit = q ? 6 : 4;
  if (canView("clientes")) add("Clientes", S.clients.filter((c) => !q || matches(`${c.name} ${c.nick || ""} ${c.phone} ${c.email} ${c.tags}`, q)).slice(0, limit)
    .map((c) => ({ label: clientDisplayName(c) + (c.showNick && c.nick ? ` (${c.name})` : ""), extra: [c.phone, clientDebt(c.id) > 0 ? `débito ${money(clientDebt(c.id))}` : ""].filter(Boolean).join(" · "), thumb: avatarHTML(c), go: () => go("clientes", c.id) })));
  if (canView("agenda") && q) {
    const mine = myProId();
    add("Agendamentos", S.appts.filter((a) => a.type !== "block" && (!mine || a.proId === mine) && matches(`${a.client} ${a.serviceName} ${proName(a.proId)} ${fmtDate(a.date)}`, q))
      .sort((a, b) => Math.abs(daysBetween(todayISO(), a.date)) - Math.abs(daysBetween(todayISO(), b.date))).slice(0, limit)
      .map((a) => ({ label: `${a.client} · ${a.serviceName}`, extra: `${fmtDate(a.date)} às ${a.time} com ${proName(a.proId)} · ${STATUS[a.status].label}`, thumb: thumbHTML(null, `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`),
        go: () => { agendaDate = a.date; go("agenda"); setTimeout(() => openAppointment(a), 80); } })));
  }
  if (canView("comandas")) add("Comandas", S.comandas.filter((c) => c.status !== "cancelada" && (q ? matches(`#${c.number} ${c.number} ${c.clientName} ${c.items.map((i) => i.name).join(" ")}`, q) : c.status === "aberta")).sort((a, b) => b.number - a.number).slice(0, limit)
    .map((c) => ({ label: `Comanda #${c.number} · ${c.clientName}`, extra: `${c.status === "aberta" ? "Aberta" : "Fechada"} · ${fmtDate(c.date)} · ${money(c.status === "fechada" ? c.total : comandaTotals(c).total)}`, thumb: thumbHTML(null, `<svg viewBox="0 0 24 24"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6"/></svg>`), go: () => go("comandas", c.id) })));
  if (q && canView("servicos")) add("Serviços", S.services.filter((s) => matches(`${s.name} ${s.cat}`, q)).slice(0, limit)
    .map((s) => ({ label: s.name, extra: `${s.cat} · ${fmtDur(Number(s.dur))} · ${money(s.price)}`, thumb: thumbHTML(s, scissorsIcon), go: () => { go("servicos"); setTimeout(() => openService(s), 80); } })));
  if (q && canView("estoque")) add("Produtos", S.products.filter((p) => matches(`${p.name} ${p.cat} ${p.brand}`, q)).slice(0, limit)
    .map((p) => ({ label: p.name, extra: `${num(p.qty, 3)} ${p.unit || "un"} em estoque${Number(p.qty) <= Number(p.min) ? " · ⚠ baixo" : ""}`, thumb: thumbHTML(p, bottleIcon), go: () => { stockFilter.q = p.name; go("estoque"); } })));
  if (q && canView("profissionais")) add("Profissionais", S.pros.filter((p) => matches(`${p.name} ${p.role}`, q)).slice(0, limit)
    .map((p) => ({ label: p.name, extra: p.role || (p.active ? "Ativa" : "Inativa"), thumb: avatarHTML(p), go: () => { go("profissionais"); setTimeout(() => openPro(p), 80); } })));
  if (q && canView("pacotes")) add("Pacotes", S.packages.filter((p) => matches(p.name, q)).slice(0, limit)
    .map((p) => ({ label: p.name, extra: `${p.sessions} sessões · ${money(p.price)}`, thumb: thumbHTML(p, giftIcon), go: () => go("pacotes") })));
  if (!q) {
    const acts = [];
    if (canView("agenda")) acts.push({ label: "Novo agendamento", extra: "Agenda", thumb: thumbHTML(null, plusIcon), go: () => { go("agenda"); setTimeout(() => openAppointment({ date: agendaDate }), 80); } });
    if (canView("comandas")) acts.push({ label: "Nova comanda", extra: "Comandas", thumb: thumbHTML(null, plusIcon), go: () => { go("comandas"); setTimeout(openNewComanda, 80); } });
    if (canView("clientes")) acts.push({ label: "Nova cliente", extra: "Clientes", thumb: thumbHTML(null, plusIcon), go: () => { go("clientes"); setTimeout(() => openClient(), 80); } });
    out.unshift({ group: "Ações rápidas", list: acts });
  }
  return out;
}

function openGlobalSearch() {
  if ($(".gs-overlay")) return;
  closeModal();
  const ov = document.createElement("div");
  ov.className = "gs-overlay";
  ov.innerHTML = `<div class="gs-card" role="dialog" aria-label="Pesquisar">
    <label class="gs-input">${searchIcon}<input type="search" placeholder="Buscar cliente, telefone, comanda, serviço, produto…" autocomplete="off" /><kbd>Esc</kbd></label>
    <div class="gs-results"></div>
    <div class="gs-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Ctrl</kbd><kbd>K</kbd> abrir a busca</span></div></div>`;
  document.body.appendChild(ov);
  const input = $("input", ov), res = $(".gs-results", ov);
  let flat = [], active = 0;
  const draw = () => {
    const groups = globalResults(input.value.trim());
    flat = groups.flatMap((g) => g.list);
    active = 0;
    let k = 0;
    res.innerHTML = groups.length ? groups.map((g) => `<div class="gs-group"><small>${g.group}</small>${g.list.map((it) => `
      <button type="button" class="gs-item ${k === 0 ? "act" : ""}" data-k="${k++}">${it.thumb}<span><b>${highlight(it.label, input.value.trim())}</b><small>${esc(it.extra || "")}</small></span><svg class="gs-go" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>`).join("")}</div>`).join("")
      : `<div class="gs-none"><span>🌿</span>Nada encontrado para “${esc(input.value)}”.</div>`;
  };
  const close = () => ov.remove();
  const pick = (it) => { if (!it) return; close(); it.go(); };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      active = Math.max(0, Math.min(flat.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
      $$(".gs-item", res).forEach((b, k) => b.classList.toggle("act", k === active));
      $(".gs-item.act", res)?.scrollIntoView({ block: "nearest" });
    }
    if (e.key === "Enter") { e.preventDefault(); pick(flat[active]); }
    if (e.key === "Escape") close();
  });
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) close(); });
  res.addEventListener("click", (e) => { const b = e.target.closest(".gs-item"); if (b) pick(flat[Number(b.dataset.k)]); });
  draw();
  input.focus();
  setTimeout(() => input.focus(), 20);
}
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.body.classList.contains("locked")) { e.preventDefault(); openGlobalSearch(); }
});
$("#globalSearchBtn")?.addEventListener("click", openGlobalSearch);

// reaplica filtros depois de cada tela desenhada
document.addEventListener("luma:render", (e) => { $$(".live-search", e.detail).forEach((i) => { if (i.value) applyLiveSearch(i); }); });
