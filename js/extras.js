/* =========================================================
   Facilidades: arrastar na agenda, etiquetas, confirmar todos,
   encaixe inteligente, metas, comemorações, tour + primeiros
   passos, atalhos de teclado e ajuda de cada tela
   ========================================================= */

// =========================================================
// ETIQUETAS NOS AGENDAMENTOS
// =========================================================
function apptTags(a, cl) {
  const tags = [];
  if (!cl) return tags;
  const before = S.appts.some((x) => x.clientId === cl.id && x.id !== a.id && x.type !== "block" && x.status === "concluido" && x.date < a.date)
    || S.comandas.some((k) => k.clientId === cl.id && k.status === "fechada" && k.date < a.date);
  if (!before && a.status !== "concluido") tags.push(["new", "1ª vez"]);
  if (/\bvip\b/i.test(cl.tags || "")) tags.push(["vip", "VIP"]);
  if (cl.birth && cl.birth.slice(5) === a.date.slice(5)) tags.push(["bday", "🎂"]);
  if (clientDebt(cl.id) > 0) tags.push(["debt", "Débito"]);
  if (a.usePackageId) tags.push(["pkg", "Pacote"]);
  return tags;
}
const tagsHTML = (tags) => (tags.length ? `<span class="a-tags">${tags.map(([k, l]) => `<i class="tg tg-${k}">${l}</i>`).join("")}</span>` : "");

// =========================================================
// CONFIRMAR TODOS DO DIA
// =========================================================
function confirmAllDay() {
  const mine = myProId();
  const list = S.appts.filter((a) => a.date === agendaDate && a.type !== "block" && a.status === "agendado" && (!mine || a.proId === mine));
  if (!list.length) return toast("Nenhum horário para confirmar");
  list.forEach((a) => { a.status = "confirmado"; });
  persist(); render();
  toast(`✓ ${list.length} horário(s) confirmado(s)`);
}

// =========================================================
// ARRASTAR E ESTICAR NA AGENDA
// =========================================================
let dragState = null;

function setupAgendaDrag(view) {
  const grid = $("#grid", view);
  if (!grid) return;
  // depois de arrastar, o clique não abre o formulário
  grid.addEventListener("click", (e) => { if (grid._noClick) { e.stopPropagation(); e.preventDefault(); grid._noClick = false; } }, true);
  grid.addEventListener("pointerdown", (e) => {
    const ap = e.target.closest(".appt");
    if (!ap || e.button > 0) return;
    const a = S.appts.find((x) => x.id === ap.dataset.appt);
    if (!a || a.status === "concluido") return;
    const resize = !!e.target.closest("[data-rz]");
    const st = { a, ap, grid, resize, x0: e.clientX, y0: e.clientY, active: false, touch: e.pointerType === "touch", rowH: $(".g-time", grid).offsetHeight };
    dragState = st;
    if (st.touch) st.timer = setTimeout(() => beginDrag(st), 380); // toque longo para arrastar no celular
    if (resize) e.preventDefault();
  });
}

function beginDrag(st) {
  if (dragState !== st || st.active) return;
  st.active = true;
  navigator.vibrate?.(15);
  st.ap.classList.add("dragging");
  if (!st.resize) {
    const r = st.ap.getBoundingClientRect();
    st.ghost = st.ap.cloneNode(true);
    st.ghost.classList.add("drag-ghost");
    Object.assign(st.ghost.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    document.body.appendChild(st.ghost);
  } else {
    st.span0 = Math.round(st.ap.getBoundingClientRect().height / st.rowH);
  }
}

function cellAt(x, y) { return document.elementsFromPoint(x, y).find((el) => el.classList?.contains("cell")); }

document.addEventListener("pointermove", (e) => {
  const st = dragState;
  if (!st) return;
  const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
  if (!st.active) {
    if (st.touch) { if (Math.hypot(dx, dy) > 8) { clearTimeout(st.timer); dragState = null; } return; } // rolando a tela
    if (Math.hypot(dx, dy) < 6) return;
    beginDrag(st);
  }
  const step = Number(S.settings.step);
  if (st.resize) {
    const rows = Math.max(1, st.span0 + Math.round(dy / st.rowH));
    const start = toMin(st.a.time);
    st.newDur = Math.min(rows * step, toMin(S.settings.close) - start);
    const r = st.ap.style.gridRow.split("/")[0].trim();
    st.ap.style.gridRow = `${r} / span ${Math.max(1, Math.round(st.newDur / step))}`;
    st.ap.querySelector(".a-time").textContent = `${st.a.time}–${toTime(start + st.newDur)}`;
    const clash = apptClash(st.a.proId, st.a.date, st.a.time, st.newDur, st.a.id);
    st.ap.classList.toggle("drop-bad", !!clash);
    return;
  }
  st.ghost.style.transform = `translate(${dx}px, ${dy}px) rotate(1.5deg)`;
  $$(".cell.drop-ok, .cell.drop-bad").forEach((c) => c.classList.remove("drop-ok", "drop-bad"));
  // ponto de referência: topo do bloco (início do horário)
  const r = st.ap.getBoundingClientRect();
  const cell = cellAt(e.clientX, r.top + dy + 6) || cellAt(e.clientX, e.clientY);
  st.target = cell;
  if (cell) {
    const clash = apptClash(cell.dataset.pro, st.a.date, cell.dataset.time, st.a.dur, st.a.id);
    cell.classList.add(clash ? "drop-bad" : "drop-ok");
    st.ghost.querySelector(".a-time").textContent = `${cell.dataset.time} · ${proName(cell.dataset.pro)}`;
  }
}, { passive: true });

document.addEventListener("touchmove", (e) => { if (dragState?.active) e.preventDefault(); }, { passive: false });

function endDrag(cancel) {
  const st = dragState;
  dragState = null;
  if (!st) return;
  clearTimeout(st.timer);
  if (!st.active) return;
  st.grid._noClick = true;
  setTimeout(() => { st.grid._noClick = false; }, 400);
  st.ghost?.remove();
  $$(".cell.drop-ok, .cell.drop-bad").forEach((c) => c.classList.remove("drop-ok", "drop-bad"));
  const a = st.a;
  if (cancel) return render();
  if (st.resize) {
    if (!st.newDur || st.newDur === Number(a.dur)) return render();
    if (apptClash(a.proId, a.date, a.time, st.newDur, a.id)) { render(); return toast("Esse horário já está ocupado"); }
    a.dur = st.newDur;
    persist(); render();
    return toast(`${a.type === "block" ? "Bloqueio" : a.client} agora vai até ${toTime(toMin(a.time) + a.dur)}`);
  }
  const cell = st.target;
  if (!cell || (cell.dataset.pro === a.proId && cell.dataset.time === a.time)) return render();
  const clash = apptClash(cell.dataset.pro, a.date, cell.dataset.time, a.dur, a.id);
  if (clash) { render(); return toast(`${proName(cell.dataset.pro)} já tem ${clash.type === "block" ? "um bloqueio" : clash.client} nesse horário`); }
  if (toMin(cell.dataset.time) + Number(a.dur) > toMin(S.settings.close) && !confirm("O atendimento vai passar do horário de fechamento. Mover mesmo assim?")) return render();
  a.time = cell.dataset.time;
  a.proId = cell.dataset.pro;
  persist(); render();
  toast(`${a.type === "block" ? "Bloqueio" : a.client} → ${a.time} com ${proName(a.proId)}`);
}
document.addEventListener("pointerup", () => endDrag(false));
document.addEventListener("pointercancel", () => endDrag(true));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dragState?.active) endDrag(true); });

// =========================================================
// ENCAIXE INTELIGENTE (próximos horários livres)
// =========================================================
function findFreeSlots({ serviceId, proId, from, period }, max = 30) {
  const svc = serviceById(serviceId);
  const dur = Number(svc?.dur) || 60;
  const step = Number(S.settings.step);
  const open = toMin(S.settings.open), close = toMin(S.settings.close);
  const pros = activePros().filter((p) => !proId || p.id === proId);
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const inPeriod = (m) => period === "manha" ? m < 720 : period === "tarde" ? m >= 720 && m < 1080 : period === "noite" ? m >= 1080 : true;
  const out = [];
  for (let d = 0; d < 45 && out.length < max; d++) {
    const date = addDays(from, d);
    if ((S.settings.closedDays || []).includes(fromISO(date).getDay())) continue;
    for (let m = open; m + dur <= close && out.length < max; m += step) {
      if (date === todayISO() && m <= nowMin) continue;
      if (!inPeriod(m)) continue;
      pros.forEach((p) => { if (out.length < max && !apptClash(p.id, date, toTime(m), dur)) out.push({ date, time: toTime(m), proId: p.id }); });
    }
  }
  return out;
}

function openEncaixe(pre = {}) {
  const render = () => {
    const v = formValues();
    const slots = findFreeSlots({ serviceId: v.serviceId, proId: v.proId, from: v.from || todayISO(), period: v.period });
    const byDay = {};
    slots.forEach((s) => { (byDay[s.date] = byDay[s.date] || []).push(s); });
    $("#encaixeRes").innerHTML = slots.length ? Object.entries(byDay).map(([date, list]) => `
      <div class="slot-day"><b>${fmtLongDate(date)}${date === todayISO() ? " · hoje" : ""}</b>
        <div class="slot-list">${list.map((s) => `<button type="button" class="slot-btn" data-slot="${s.date}|${s.time}|${s.proId}">${avatarHTML(proById(s.proId), "avatar-xs")}<span><b>${s.time}</b> ${esc(proName(s.proId))}</span></button>`).join("")}</div>
      </div>`).join("") : `<div class="empty"><span>🌙</span>Nenhum horário livre nos próximos dias com esses filtros.</div>`;
  };
  openForm({
    title: "Encaixe · próximos horários livres",
    wide: true,
    values: { serviceId: pre.serviceId || S.services[0]?.id, proId: pre.proId || "", from: pre.from || todayISO(), period: "" },
    fields: [
      { name: "serviceId", label: "Serviço", type: "select", options: () => S.services.map((s) => ({ value: s.id, label: `${s.name} · ${fmtDur(Number(s.dur))}` })) },
      { name: "proId", label: "Profissional", type: "select", options: () => [{ value: "", label: "Qualquer profissional" }, ...activePros().map((p) => ({ value: p.id, label: p.name }))] },
      { name: "from", label: "A partir de", type: "date" },
      { name: "period", label: "Período", type: "select", options: [{ value: "", label: "Qualquer horário" }, { value: "manha", label: "Manhã" }, { value: "tarde", label: "Tarde" }, { value: "noite", label: "Noite" }] },
      { type: "html", html: `<div id="encaixeRes" class="encaixe-res"></div>` },
    ],
    cancelLabel: "Fechar",
    onOpen() {
      render();
      $("#encaixeRes").addEventListener("click", (e) => {
        const b = e.target.closest("[data-slot]");
        if (!b) return;
        const [date, time, proId] = b.dataset.slot.split("|");
        const serviceId = formValues().serviceId;
        closeModal();
        agendaDate = date;
        go("agenda");
        setTimeout(() => openAppointment({ date, time, proId }, { serviceId }), 80);
      });
    },
    onChange: () => render(),
  });
}

// =========================================================
// METAS
// =========================================================
function proRevenue(month) {
  const out = {};
  let salon = 0;
  S.comandas.filter((c) => c.status === "fechada" && monthOf(c.date) === month).forEach((c) => {
    salon += Number(c.total) || 0;
    const sub = sum(c.items, (x) => x.qty * x.unitPrice - (Number(x.discount) || 0));
    const ratio = sub > 0 ? c.total / sub : 0;
    c.items.forEach((i) => {
      const v = (i.qty * i.unitPrice - (Number(i.discount) || 0)) * ratio;
      (i.proId2 ? [[i.proId, 0.5], [i.proId2, 0.5]] : [[i.proId, 1]]).forEach(([p, sh]) => { out[p] = (out[p] || 0) + v * sh; });
    });
  });
  return { pros: out, salon };
}

// planta que cresce conforme a meta: broto → folhas → botão → flor
function plantSVG(pct, big) {
  const p = Math.max(0, Math.min(1, pct));
  const h = 18 + p * 62;
  const top = 96 - h;
  const leaf = (y, side, s, show) => `<path class="pl-leaf ${show ? "on" : ""}" style="transform-origin:60px ${y}px" d="M60 ${y}c${side * 14 * s} -2 ${side * 24 * s} -12 ${side * 24 * s} -24c${-side * 14 * s} 0 ${-side * 24 * s} 10 ${-side * 24 * s} 24z" />`;
  const petals = Array.from({ length: 6 }, (_, i) => `<ellipse cx="60" cy="${top - 9}" rx="6" ry="11" transform="rotate(${i * 60} 60 ${top})" />`).join("");
  return `<svg class="plant-meter ${big ? "big" : ""} ${p >= 1 ? "done" : ""}" viewBox="0 0 120 110" aria-hidden="true">
    <ellipse cx="60" cy="100" rx="34" ry="6" class="pl-soil" />
    <path d="M42 96h36l-4 12H46z" class="pl-pot" />
    <path class="pl-stem" d="M60 96 C 58 ${96 - h * 0.5}, 62 ${96 - h * 0.7}, 60 ${top}" />
    ${leaf(96 - h * 0.3, -1, 0.8, p >= 0.15)}${leaf(96 - h * 0.45, 1, 0.9, p >= 0.35)}${leaf(96 - h * 0.65, -1, 0.75, p >= 0.55)}${leaf(96 - h * 0.8, 1, 0.65, p >= 0.75)}
    ${p >= 1 ? `<g class="pl-flower">${petals}<circle cx="60" cy="${top}" r="5.5" /></g>` : p >= 0.9 ? `<circle class="pl-bud" cx="60" cy="${top - 3}" r="5" />` : ""}
  </svg>`;
}

let goalMonth = monthOf(todayISO());

function renderGoals(view) {
  const mine = myProId();
  if (isAdmin()) topAction(`<button class="btn">✎ <span>Editar metas</span></button>`, openGoalsForm);
  const { pros: rev, salon } = proRevenue(goalMonth);
  const [y, mo] = goalMonth.split("-").map(Number);
  const daysIn = new Date(y, mo, 0).getDate();
  const isCur = goalMonth === monthOf(todayISO());
  const daysLeft = isCur ? daysIn - new Date().getDate() + 1 : goalMonth > monthOf(todayISO()) ? daysIn : 0;
  const card = (title, value, goal, extra = "", big = false, attrs = "") => {
    const pct = goal > 0 ? value / goal : 0;
    const left = Math.max(0, goal - value);
    return `<div class="goal-card ${big ? "big" : ""} ${pct >= 1 ? "hit" : ""}" ${attrs}>
      ${plantSVG(pct, big)}
      <div class="goal-info">
        <div class="goal-title">${title}</div>
        ${goal > 0 ? `<div class="goal-nums"><b>${money(value)}</b><span>de ${money(goal)}</span></div>
          <div class="goal-bar"><i style="width:${Math.min(100, pct * 100)}%"></i></div>
          <div class="goal-foot"><span class="goal-pct">${Math.round(pct * 100)}%</span>
            ${pct >= 1 ? `<span class="pill pill-green">🌸 Meta batida${value > goal ? ` · +${money(value - goal)}` : ""}</span>` : `<span class="muted">Faltam ${money(left)}${daysLeft ? ` · ${money(left / daysLeft)}/dia` : ""}</span>`}</div>`
          : `<div class="goal-nums"><b>${money(value)}</b></div><p class="muted">Sem meta definida${isAdmin() ? ` — <a class="link" href="#" data-edit-goals>definir</a>` : ""}</p>`}
        ${extra}
      </div></div>`;
  };
  const pros = activePros().filter((p) => !mine || p.id === mine);
  view.innerHTML = `
    <div class="toolbar"><input type="month" id="goalMonth" value="${goalMonth}" />
      <span class="date-label" style="min-width:0">${fmtMonth(goalMonth)}</span>
      ${isCur ? `<span class="muted">${daysLeft} dia(s) restantes no mês</span>` : ""}</div>
    ${mine ? "" : card("Meta do salão", salon, Number(S.goals.salon) || 0, "", true)}
    <div class="section-title"><h2>${mine ? "Minha meta" : "Metas por profissional"}</h2>${mine ? "" : searchHTML("metas", "Buscar profissional…", ".goal-card[data-row]")}</div>
    <div class="goal-grid">${pros.map((p) => card(`${avatarHTML(p)} ${esc(p.name)}`, round2(rev[p.id] || 0), Number(S.goals.pros[p.id]) || 0, "", false, `data-row data-search="${esc(p.role || "")}"`)).join("")}</div>
    <p class="muted" style="margin-top:1rem;font-size:.8rem">O valor considera as comandas fechadas no mês (serviços divididos contam metade para cada uma). As metas podem ser alteradas a qualquer momento.</p>`;
  $("#goalMonth").addEventListener("change", (e) => { if (e.target.value) { goalMonth = e.target.value; render(); } });
  view.addEventListener("click", (e) => { if (e.target.closest("[data-edit-goals]")) { e.preventDefault(); openGoalsForm(); } });
}

function openGoalsForm() {
  const pros = activePros();
  const values = { salon: S.goals.salon || "" };
  pros.forEach((p) => { values["g_" + p.id] = S.goals.pros[p.id] || ""; });
  openForm({
    title: "Metas mensais",
    wide: true,
    values,
    fields: [
      { name: "salon", label: "Meta do salão (R$ por mês)", type: "number", min: 0, step: "100", full: true },
      { type: "html", html: `<div class="goal-tools"><b>Metas por profissional</b><span>
        <button type="button" class="btn btn-light btn-sm" data-split>Dividir a meta do salão igualmente</button>
        <button type="button" class="btn btn-light btn-sm" data-clear>Limpar</button></span></div>` },
      ...pros.map((p) => ({ name: "g_" + p.id, label: p.name, type: "number", min: 0, step: "50" })),
    ],
    onOpen() {
      $("[data-split]").addEventListener("click", () => {
        const total = Number($('[name="salon"]').value) || 0;
        if (!total) return toast("Defina primeiro a meta do salão");
        const each = Math.round(total / pros.length / 10) * 10;
        pros.forEach((p) => setValue("g_" + p.id, each));
      });
      $("[data-clear]").addEventListener("click", () => pros.forEach((p) => setValue("g_" + p.id, "")));
    },
    onSave(v) {
      S.goals.salon = Number(v.salon) || 0;
      pros.forEach((p) => { const g = Number(v["g_" + p.id]) || 0; if (g) S.goals.pros[p.id] = g; else delete S.goals.pros[p.id]; });
      persist(); render();
      toast("Metas salvas 🎯");
    },
  });
}

// =========================================================
// COMEMORAÇÕES
// =========================================================
function celebrate(title, sub = "") {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return toast(`🎉 ${title}`, { noUndo: true });
  $(".celebrate")?.remove();
  const el = document.createElement("div");
  el.className = "celebrate";
  const colors = ["#12a3d3", "#70cbea", "#f6d6d0", "#fbe7c6", "#f3b7b0", "#d9a441", "#a5dcf0"];
  let bits = "";
  for (let i = 0; i < 70; i++) {
    const leaf = i % 3 === 0;
    bits += `<i class="cb ${leaf ? "leaf" : ""}" style="left:${Math.random() * 100}%;background:${colors[i % colors.length]};--d:${(2.2 + Math.random() * 2).toFixed(2)}s;--delay:${(Math.random() * 0.6).toFixed(2)}s;--x:${(Math.random() * 200 - 100).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg"></i>`;
  }
  el.innerHTML = `${bits}<div class="cb-card"><div class="cb-emoji">🌸</div><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</div>`;
  document.body.appendChild(el);
  el.addEventListener("click", () => el.remove());
  setTimeout(() => el.classList.add("out"), 3600);
  setTimeout(() => el.remove(), 4300);
}

// verifica metas e comandas grandes ao fechar uma comanda
const _closeComanda = closeComanda;
closeComanda = function (c) {
  const m = monthOf(c.date);
  const before = proRevenue(m);
  const err = _closeComanda(c);
  if (err) return err;
  setTimeout(() => {
    const after = proRevenue(m);
    const g = S.goals;
    if (g.salon > 0 && before.salon < g.salon && after.salon >= g.salon) return celebrate("Meta do salão batida!", `${money(after.salon)} em ${fmtMonth(m)}`);
    for (const pid of Object.keys(g.pros)) {
      if ((before.pros[pid] || 0) < g.pros[pid] && (after.pros[pid] || 0) >= g.pros[pid]) return celebrate(`${proName(pid)} bateu a meta!`, `${money(after.pros[pid])} de ${money(g.pros[pid])}`);
    }
    if (Number(S.settings.bigTicket) > 0 && c.total >= Number(S.settings.bigTicket)) celebrate(`Comanda de ${money(c.total)}!`, `${c.clientName} · #${c.number}`);
  }, 350);
  return null;
};

// =========================================================
// PRIMEIROS PASSOS + TOUR
// =========================================================
function onboardingItems() {
  const o = S.onboard;
  return [
    { done: S.settings.salonName && S.settings.salonName !== "Meu Salão", label: "Dê o nome do seu salão", go: () => go("config") },
    { done: o.servicesReviewed, label: "Revise os serviços e preços", go: () => go("servicos") },
    { done: S.pros.some((p) => Number(p.commission) > 0), label: "Defina as comissões da equipe", go: () => go("profissionais") },
    { done: S.appts.some((a) => a.type !== "block"), label: "Faça o primeiro agendamento", go: () => { go("agenda"); setTimeout(() => openAppointment({ date: agendaDate }), 80); } },
    { done: S.comandas.some((c) => c.status === "fechada"), label: "Feche a primeira comanda", go: () => go("comandas") },
    { done: Number(S.goals.salon) > 0 || Object.keys(S.goals.pros).length > 0, label: "Defina as metas do mês", go: () => go("metas") },
    { done: S.settings.whatsapp?.mode === "api" || o.waVisited, label: "Conecte o WhatsApp", go: () => { go("lembretes"); setTimeout(openWhatsappSetup, 80); } },
  ];
}

function renderOnboard() {
  let box = $("#onboard");
  const items = onboardingItems();
  const done = items.filter((i) => i.done).length;
  if (!isAdmin() || S.onboard.dismissed || document.body.classList.contains("locked")) { box?.remove(); return; }
  if (done === items.length) {
    box?.remove();
    if (!S.onboard.celebrated) { S.onboard.celebrated = true; persist(); celebrate("Seu salão está pronto!", "Todos os primeiros passos concluídos 🌿"); }
    return;
  }
  if (!box) { box = document.createElement("div"); box.id = "onboard"; box.className = "onboard"; document.body.appendChild(box); }
  const open = box.classList.contains("open");
  box.innerHTML = `
    <button class="ob-pill" data-ob-toggle>${plantSVG(done / items.length)}<span>Primeiros passos <b>${done}/${items.length}</b></span></button>
    <div class="ob-panel">
      <div class="ob-head"><b>Configure o seu salão</b><button class="icon-btn sm" data-ob-toggle aria-label="Fechar">×</button></div>
      <div class="ob-bar"><i style="width:${(done / items.length) * 100}%"></i></div>
      ${items.map((it, k) => `<button class="ob-item ${it.done ? "done" : ""}" data-ob="${k}"><span class="ob-check">${it.done ? "✓" : k + 1}</span>${esc(it.label)}${it.done ? "" : "<em>→</em>"}</button>`).join("")}
      <div class="ob-foot"><button class="a-link" data-ob-tour>▶ Fazer o tour</button><button class="a-link" data-ob-hide>Esconder</button></div>
    </div>`;
  box.classList.toggle("open", open);
  box.onclick = (e) => {
    if (e.target.closest("[data-ob-toggle]")) return box.classList.toggle("open");
    const it = e.target.closest("[data-ob]");
    if (it) { box.classList.remove("open"); items[Number(it.dataset.ob)].go(); }
    if (e.target.closest("[data-ob-tour]")) { box.classList.remove("open"); startTour(); }
    if (e.target.closest("[data-ob-hide]")) { S.onboard.dismissed = true; persist(); box.remove(); toast("Você encontra os primeiros passos de novo no botão ? de ajuda"); }
  };
}

const TOUR = [
  { sel: "#menu", title: "Menu", text: "Aqui ficam todas as áreas do salão: agenda, comandas, caixa, clientes, financeiro, metas e mais." },
  { sel: "#globalSearchBtn", title: "Busca geral", text: "Ache qualquer cliente, comanda, produto ou serviço. Atalho: Ctrl + K." },
  { sel: "#grid", title: "Agenda", text: "Clique num horário vazio para agendar. Arraste um atendimento para mudar o horário ou a profissional, e puxe a borda de baixo para mudar a duração." },
  { sel: "#topbarActions", title: "Ações da tela", text: "Novo agendamento, bloqueio de horário e encaixe inteligente ficam aqui." },
  { sel: '#menu a[data-view="comandas"]', title: "Comandas", text: "Feche o atendimento: serviços, produtos, desconto e pagamento. O financeiro, o estoque e as comissões se atualizam sozinhos." },
  { sel: '#menu a[data-view="metas"]', title: "Metas", text: "Defina a meta do salão e de cada profissional e veja a plantinha crescer até florir. 🌸" },
  { sel: "#helpBtn", title: "Ajuda", text: "Em qualquer tela, toque no ? para ver dicas e atalhos. Errou algo? Use Desfazer (Ctrl + Z)." },
];

function startTour() {
  if (currentView !== "agenda") go("agenda");
  closeMenu();
  let i = 0;
  const ov = document.createElement("div");
  ov.className = "tour";
  ov.innerHTML = `<div class="tour-hole"></div><div class="tour-tip"><small></small><b></b><p></p>
    <div class="tour-actions"><button class="a-link" data-skip>Pular</button><span><button class="btn btn-light btn-sm" data-prev>Voltar</button> <button class="btn btn-sm" data-next>Próximo</button></span></div></div>`;
  document.body.appendChild(ov);
  const steps = () => TOUR.filter((s) => { const el = $(s.sel); const r = el?.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 && r.right > 0; });
  const show = () => {
    const list = steps();
    if (i >= list.length) return finish();
    const s = list[i];
    const el = $(s.sel);
    el.scrollIntoView?.({ block: "nearest" });
    const r = el.getBoundingClientRect();
    const pad = 8;
    const box = { top: Math.max(4, r.top - pad), left: Math.max(4, r.left - pad), width: Math.min(innerWidth - 8, r.width + pad * 2), height: Math.min(innerHeight - 8, r.height + pad * 2) };
    Object.assign($(".tour-hole", ov).style, { top: box.top + "px", left: box.left + "px", width: box.width + "px", height: box.height + "px" });
    const tip = $(".tour-tip", ov);
    $("small", tip).textContent = `${i + 1} de ${list.length}`;
    $("b", tip).textContent = s.title;
    $("p", tip).textContent = s.text;
    $("[data-prev]", tip).style.visibility = i ? "visible" : "hidden";
    $("[data-next]", tip).textContent = i === list.length - 1 ? "Concluir" : "Próximo";
    const tw = Math.min(320, innerWidth - 24);
    tip.style.width = tw + "px";
    const spaceRight = innerWidth - (box.left + box.width);
    let left, top;
    if (box.height > innerHeight * 0.55) { left = (innerWidth - tw) / 2; top = innerHeight - 250; }
    else if (spaceRight > tw + 24) { left = box.left + box.width + 14; top = Math.min(innerHeight - 200, Math.max(12, box.top)); }
    else if (box.top + box.height + 190 < innerHeight) { left = Math.min(innerWidth - tw - 12, Math.max(12, box.left)); top = box.top + box.height + 12; }
    else { left = Math.min(innerWidth - tw - 12, Math.max(12, box.left)); top = Math.max(12, box.top - 190); }
    Object.assign(tip.style, { left: left + "px", top: top + "px" });
    tip.classList.remove("in"); void tip.offsetWidth; tip.classList.add("in");
  };
  const finish = () => { ov.remove(); S.onboard.tourDone = true; persist(); renderOnboard(); toast("Tour concluído! Bom trabalho 🌿", { noUndo: true }); };
  ov.addEventListener("click", (e) => {
    if (e.target.closest("[data-next]")) { i++; show(); }
    if (e.target.closest("[data-prev]")) { i = Math.max(0, i - 1); show(); }
    if (e.target.closest("[data-skip]")) finish();
  });
  addEventListener("resize", show);
  setTimeout(show, 250);
}

function welcome() {
  if (!isAdmin() || S.onboard.tourDone) return;
  openForm({
    title: "Boas-vindas ao LUMA 🌿",
    fields: [{ type: "html", html: `<div class="welcome">${plantSVG(0.6, true)}<p>Que bom ter você aqui! Em 1 minuto mostramos onde fica cada coisa. Depois, siga os <b>primeiros passos</b> no canto da tela para deixar o salão pronto.</p></div>` }],
    saveLabel: "Fazer o tour (1 min)",
    cancelLabel: "Agora não",
    onSave() { setTimeout(startTour, 100); },
  });
  const cancel = $("#modalFooter [data-close]");
  cancel?.addEventListener("click", () => { S.onboard.tourDone = true; persist(); renderOnboard(); }, { once: true });
}

// =========================================================
// AJUDA DE CADA TELA + ATALHOS
// =========================================================
const SHORTCUTS = [
  ["Ctrl + K", "Busca geral"], ["/", "Buscar nesta tela"], ["N", "Novo agendamento"], ["C", "Nova comanda"], ["V", "Venda rápida (balcão)"],
  ["E", "Encaixe (horários livres)"], ["B", "Bloquear horário"], ["T", "Agenda de hoje"], ["← →", "Dia anterior / próximo (agenda)"],
  ["Ctrl + Z", "Desfazer"], ["?", "Ajuda desta tela"], ["Esc", "Fechar janela"],
];
const HELP = {
  hoje: ["O resumo do dia, para começar o trabalho sabendo o que vem pela frente.", ["Próximas clientes: clique para abrir o agendamento.", "Atenção: estoque baixo, contas vencendo, fiados vencidos e lista de espera.", "Aniversários: o botão Parabéns abre o WhatsApp com a mensagem pronta.", "Venda rápida (tecla V): vende produtos no balcão sem abrir comanda.", "Em Configurações você escolhe se o sistema abre na Agenda ou aqui."]],
  agenda: ["A grade mostra o dia com uma coluna por profissional.", ["Clique num horário vazio para agendar.", "Arraste o atendimento para outro horário ou profissional. No celular, segure o dedo um instante antes de arrastar.", "Puxe a borda de baixo do bloco para mudar a duração.", "Etiquetas: 1ª vez, VIP, 🎂 aniversário, Débito e Pacote.", "“Confirmar todos” marca como confirmados os horários do dia."]],
  espera: ["Clientes aguardando uma vaga.", ["Use Agendar quando abrir um horário: a cliente sai da lista sozinha.", "O botão do WhatsApp avisa que surgiu vaga."]],
  comandas: ["Onde o atendimento é fechado e pago.", ["Digite no campo de busca para adicionar procedimento, produto ou pacote.", "Tudo é editável na linha: profissional, assistente, quantidade, valor e desconto.", "Comanda fechada pode ser editada: tudo é refeito ao fechar de novo."]],
  caixa: ["Controle do dinheiro na gaveta.", ["Abra o caixa no início do dia.", "Sangria = retirada · Suprimento = reforço.", "No fechamento, conte o dinheiro: o sistema mostra a diferença."]],
  clientes: ["Cadastro e histórico de cada cliente.", ["Na ficha: comandas, pacotes, débitos, créditos e Kash Back.", "Use o filtro para achar aniversariantes e clientes sumidas.", "Escreva VIP nas etiquetas para destacar na agenda."]],
  lembretes: ["Mensagens prontas para o WhatsApp.", ["Confirmar amanhã: envie o lembrete e marque como confirmado.", "Conecte a API oficial para enviar direto e automático."]],
  financeiro: ["Receitas, despesas e contas.", ["Comandas fechadas entram sozinhas.", "Use A receber para cobrar fiados e A pagar para as contas do mês.", "Despesas fixas: use Repetir mensalmente."]],
  comissoes: ["Quanto cada profissional tem a receber.", ["Escolha o período e clique em Detalhar.", "Pagar registra a saída no financeiro."]],
  kashback: ["Programa de pontos: cada real pago vira ponto.", ["Cadastre as clientes que quiserem participar.", "Os pontos entram sozinhos ao fechar a comanda (e quando um fiado é pago).", "Em Serviços para troca, adicione ou exclua os serviços que podem ser trocados por pontos.", "Na comanda e na ficha da cliente aparece o saldo e o botão Trocar pontos."]],
  metas: ["Metas do mês do salão e de cada profissional.", ["A plantinha cresce conforme o faturamento e floresce ao bater a meta. 🌸", "As metas podem ser mudadas a qualquer momento em Editar metas.", "“Faltam R$ X/dia” mostra quanto precisa por dia para chegar lá."]],
  estoque: ["Produtos e quantidades.", ["Informe o conteúdo por unidade (ex.: 1000 ml) para o estoque baixar sozinho pelos serviços.", "O − e o + ajustam uma unidade."]],
  pacotes: ["Pacotes de sessões.", ["Crie o pacote aqui e venda pela comanda.", "Cada sessão usada é descontada na comanda."]],
  relatorios: ["Os números do mês.", ["Faturamento por dia, profissional, serviço e forma de pagamento.", "O DRE mostra o lucro estimado."]],
  profissionais: ["Equipe do salão.", ["Defina a comissão de serviços e de produtos.", "Inativas saem da agenda, mas o histórico fica."]],
  servicos: ["Serviços, preços e duração.", ["A comissão específica do serviço vale mais que a da profissional.", "Em Produtos consumidos, diga quanto o serviço gasta do estoque."]],
  usuarios: ["Quem pode entrar no sistema.", ["Recepção não vê financeiro nem relatórios.", "Profissional vê só a própria agenda, comissões e metas."]],
  config: ["Dados do salão e preferências.", ["Horários, dias fechados, taxas de cartão e mensagens.", "Faça backup toda semana."]],
};

function openHelp() {
  const h = HELP[currentView] || ["", []];
  $(".help-pop")?.remove();
  const pop = document.createElement("div");
  pop.className = "help-pop";
  pop.innerHTML = `<div class="hp-head"><b>${esc(VIEWS[currentView]?.title || "Ajuda")}</b><button class="icon-btn sm" data-hp-close aria-label="Fechar">×</button></div>
    ${h[0] ? `<p>${esc(h[0])}</p>` : ""}
    ${h[1].length ? `<ul>${h[1].map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    <div class="hp-keys"><small>Atalhos de teclado</small>${SHORTCUTS.map(([k, d]) => `<div><span>${k.split(" ").map((x) => (x === "+" ? "+" : `<kbd>${esc(x)}</kbd>`)).join(" ")}</span>${esc(d)}</div>`).join("")}</div>
    <div class="hp-foot">${isAdmin() ? `<button class="btn btn-light btn-sm" data-hp-tour>▶ Fazer o tour</button><button class="btn btn-light btn-sm" data-hp-steps>Primeiros passos</button>` : ""}</div>`;
  document.body.appendChild(pop);
  const r = $("#helpBtn").getBoundingClientRect();
  pop.style.top = r.bottom + 8 + "px";
  pop.style.left = Math.max(12, Math.min(innerWidth - 352, r.left - 20)) + "px";
  pop.addEventListener("click", (e) => {
    if (e.target.closest("[data-hp-close]")) pop.remove();
    if (e.target.closest("[data-hp-tour]")) { pop.remove(); startTour(); }
    if (e.target.closest("[data-hp-steps]")) { pop.remove(); S.onboard.dismissed = false; persist(); renderOnboard(); $("#onboard")?.classList.add("open"); }
  });
  setTimeout(() => document.addEventListener("mousedown", function off(e) { if (!pop.contains(e.target) && e.target.id !== "helpBtn") { pop.remove(); document.removeEventListener("mousedown", off); } }), 0);
}
$("#helpBtn").addEventListener("click", () => ($(".help-pop") ? $(".help-pop").remove() : openHelp()));

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && !document.body.classList.contains("locked")) { e.preventDefault(); return undoLast(); }
  if (e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains("locked") || modalCfg || $(".gs-overlay, .tour, .cam-overlay")) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  const k = e.key.toLowerCase();
  const act = {
    n: () => canView("agenda") && (go("agenda"), setTimeout(() => openAppointment({ date: agendaDate }), 60)),
    c: () => canView("comandas") && (go("comandas"), setTimeout(openNewComanda, 60)),
    e: () => canView("agenda") && openEncaixe(),
    b: () => canView("agenda") && (go("agenda"), setTimeout(() => openBlock({ date: agendaDate }), 60)),
    t: () => { agendaDate = todayISO(); go("agenda"); },
    "?": openHelp,
    arrowleft: () => currentView === "agenda" && ((agendaDate = addDays(agendaDate, -1)), render()),
    arrowright: () => currentView === "agenda" && ((agendaDate = addDays(agendaDate, 1)), render()),
  }[k === "?" ? "?" : k];
  if (act) { e.preventDefault(); act(); }
});

// =========================================================
// LIGAÇÕES COM AS TELAS
// =========================================================
VIEWS.metas = { title: "Metas", render: renderGoals };

document.addEventListener("luma:render", (e) => {
  if (currentView === "agenda") setupAgendaDrag(e.detail);
  if (currentView === "servicos" && !S.onboard.servicesReviewed) { S.onboard.servicesReviewed = true; persist(); }
  renderOnboard();
});
const _openWa = openWhatsappSetup;
openWhatsappSetup = function () { if (!S.onboard.waVisited) { S.onboard.waVisited = true; persist(); } return _openWa(); };
addEventListener("luma:ready", () => { renderOnboard(); setTimeout(welcome, 700); });
