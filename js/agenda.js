/* =========================================================
   Agenda (grade por profissional), bloqueios, recorrência
   e lista de espera
   ========================================================= */
let agendaDate = todayISO();
let agendaOnlyBusy = false;

function gridSlots() {
  const { open, close, step } = S.settings;
  const out = [];
  for (let m = toMin(open); m < toMin(close); m += Number(step)) out.push(m);
  return out;
}

function apptClash(proId, date, time, dur, ignoreId) {
  const start = toMin(time), end = start + Number(dur);
  return S.appts.find((x) => x.id !== ignoreId && x.proId === proId && x.date === date && x.status !== "faltou" &&
    toMin(x.time) < end && start < toMin(x.time) + Number(x.dur));
}

function renderAgenda(view) {
  topAction(`<button class="btn btn-light" title="Encaixe: próximos horários livres (E)"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M11 8v6M8 11h6"/></svg><span>Encaixe</span></button>`, () => openEncaixe({ from: agendaDate < todayISO() ? todayISO() : agendaDate }));
  topAction(`<button class="btn btn-light"><svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>Bloquear horário</span></button>`, () => openBlock({ date: agendaDate }));
  topAction(`<button class="btn">${plusIcon}<span>Novo agendamento</span></button>`, () => openAppointment({ date: agendaDate }));

  const mine = myProId();
  let pros = activePros().filter((p) => !mine || p.id === mine);
  const slots = gridSlots();
  const step = Number(S.settings.step);
  const openMin = toMin(S.settings.open);
  const dayAll = S.appts.filter((a) => a.date === agendaDate).sort((a, b) => a.time.localeCompare(b.time));
  const dayAppts = dayAll.filter((a) => a.type !== "block" && (!mine || a.proId === mine));
  if (agendaOnlyBusy) pros = pros.filter((p) => dayAll.some((a) => a.proId === p.id));
  const isToday = agendaDate === todayISO();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isPastDay = agendaDate < todayISO();
  const done = dayAppts.filter((a) => a.status === "concluido");
  const expected = dayAppts.filter((a) => a.status !== "faltou");
  const waitToday = S.waitlist.filter((w) => !w.date || w.date === agendaDate).length;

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
        <span>Previsto <b>${money(sum(expected, (a) => a.price))}</b></span>
        ${dayAppts.some((a) => a.status === "agendado") ? `<button class="chip-link confirm-all" id="confirmAll">✓ Confirmar todos <b>${dayAppts.filter((a) => a.status === "agendado").length}</b></button>` : ""}
        <a href="#espera" class="chip-link">⏳ Lista de espera <b>${waitToday}</b></a>
        ${mine ? "" : `<label class="chip-link"><input type="checkbox" id="onlyBusy" ${agendaOnlyBusy ? "checked" : ""}/> Só com horários</label>`}
      </div>
    </div>`;

  if (!pros.length) {
    html += emptyHTML("🪴", agendaOnlyBusy ? "Nenhuma profissional com horários neste dia." : `Nenhuma profissional ativa. <a href="#profissionais" class="link">Cadastrar profissionais →</a>`);
    view.innerHTML = html;
    bindAgendaBar(view);
    return;
  }

  const counts = {};
  dayAppts.forEach((a) => { counts[a.proId] = (counts[a.proId] || 0) + 1; });

  let cells = `<div class="g-head g-corner" style="grid-row:1;grid-column:1">Hora</div>`;
  pros.forEach((p, c) => {
    cells += `<div class="g-head" style="grid-row:1;grid-column:${c + 2}">${avatarHTML(p, "avatar-xs")}${esc(p.name)}${counts[p.id] ? `<small>${counts[p.id]}</small>` : ""}</div>`;
  });
  slots.forEach((m, r) => {
    const past = isPastDay || (isToday && m + step <= nowMin);
    cells += `<div class="g-time ${m % 60 === 0 ? "hour" : ""}" style="grid-row:${r + 2};grid-column:1">${toTime(m)}</div>`;
    pros.forEach((p, c) => {
      cells += `<button class="cell ${(m + step) % 60 === 0 ? "hour" : ""} ${c % 2 ? "alt" : ""} ${past ? "past" : ""}"
        style="grid-row:${r + 2};grid-column:${c + 2}" data-pro="${p.id}" data-time="${toTime(m)}"
        aria-label="Agendar ${esc(p.name)} às ${toTime(m)}"></button>`;
    });
  });

  const outside = [];
  dayAll.forEach((a, i) => {
    const col = pros.findIndex((p) => p.id === a.proId);
    const start = toMin(a.time);
    const r = Math.floor((start - openMin) / step);
    if (col < 0) return;
    if (r < 0 || r >= slots.length) { outside.push(a); return; }
    const span = Math.max(1, Math.min(Math.ceil(Number(a.dur) / step), slots.length - r));
    const end = toTime(start + Number(a.dur));
    if (a.type === "block") {
      cells += `<button class="appt block ${span < 2 ? "short" : ""}" data-appt="${a.id}" style="grid-row:${r + 2} / span ${span};grid-column:${col + 2}" title="Bloqueado: ${esc(a.reason)}">
        <b>🔒 ${esc(a.reason || "Bloqueado")}</b><span class="a-time">${a.time}–${end}</span><i class="rz" data-rz></i></button>`;
      return;
    }
    const cl = clientById(a.clientId);
    const pkg = a.usePackageId ? " 🎁" : "";
    cells += `<button class="appt st-${a.status} ${span < 2 ? "short" : ""}" data-appt="${a.id}"
      style="grid-row:${r + 2} / span ${span};grid-column:${col + 2};animation-delay:${i * 30}ms"
      title="${esc(apptClientName(a))} · ${esc(a.serviceName)} · ${a.time}–${end}${a.notes ? " · " + esc(a.notes) : ""}">
      <b>${esc(apptClientName(a))}</b>${tagsHTML(apptTags(a, cl))}
      <span class="a-time">${a.time}–${end}${a.recurId ? " ↻" : ""}${pkg}</span>
      <span class="a-svc">${esc(a.serviceName)}</span>
      <span class="a-status">${STATUS[a.status].label}${a.comandaId && a.status !== "concluido" ? " · comanda aberta" : ""}</span>
      ${a.status !== "concluido" ? `<i class="rz" data-rz title="Arraste para mudar a duração"></i>` : ""}
    </button>`;
  });

  if ((S.settings.closedDays || []).includes(fromISO(agendaDate).getDay())) html += `<div class="info-box closed-day">🌙 O salão costuma ficar <b>fechado</b> neste dia da semana (Configurações).</div>`;
  html += `
    <div class="grid-wrap" id="gridWrap">
      <div class="grid" id="grid" style="grid-template-columns:var(--time-w) repeat(${pros.length}, var(--col-w));
        grid-template-rows:46px repeat(${slots.length}, var(--row-h))">${cells}</div>
    </div>
    <div class="legend">
      <span><i style="background:var(--g100);border-color:var(--g600)"></i>Agendado</span>
      <span><i style="background:var(--blue-bg);border-color:var(--blue)"></i>Confirmado</span>
      <span><i style="background:#e4edf1;border-color:var(--g800)"></i>Concluído</span>
      <span><i style="background:var(--red-bg);border-color:var(--red)"></i>Faltou</span>
      <span><i style="background:#e8edef;border-color:#95a4aa"></i>Bloqueado</span>
      <span class="muted">· ↻ recorrente · 🎁 sessão de pacote</span>
    </div>`;

  html += `<div class="section-title"><h2>Atendimentos do dia</h2><button class="btn btn-light btn-sm no-print" id="printDay">Imprimir</button></div>`;
  if (!dayAppts.length) {
    html += emptyHTML("🌱", "Nenhum atendimento marcado para este dia.");
  } else {
    html += `<div class="card table-wrap"><table>
      <thead><tr><th>Horário</th><th>Cliente</th><th>Telefone</th><th>Serviço</th><th>Profissional</th><th class="num">Valor</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dayAppts.map((a) => `
        <tr>
          <td><b>${a.time}</b> <span class="muted">– ${toTime(toMin(a.time) + Number(a.dur))}</span></td>
          <td><a class="link" href="#clientes/${a.clientId}">${esc(apptClientName(a))}</a>${a.notes ? ` <span class="muted" title="${esc(a.notes)}">📝</span>` : ""}</td>
          <td class="muted">${esc(a.phone) || "—"}</td>
          <td>${esc(a.serviceName)}</td>
          <td>${esc(proName(a.proId))}${outside.includes(a) ? ` <span class="pill pill-amber" title="Fora do horário da grade">fora da grade</span>` : ""}</td>
          <td class="num">${money(a.price)}</td>
          <td><span class="pill ${STATUS[a.status].pill}">${STATUS[a.status].label}</span></td>
          <td class="actions">
            ${a.phone ? `<a class="btn btn-light btn-sm" target="_blank" rel="noopener" href="${waLink(a.phone, reminderText(a))}" title="Enviar lembrete por WhatsApp">${waIcon}</a>` : ""}
            ${a.status !== "concluido" && canView("comandas") ? `<button class="btn btn-light btn-sm" data-comanda="${a.id}">Comanda</button>` : ""}
            <button class="btn btn-light btn-sm" data-appt="${a.id}">Editar</button></td>
        </tr>`).join("")}</tbody></table></div>`;
  }

  view.innerHTML = html;
  bindAgendaBar(view);

  $("#grid").addEventListener("click", (e) => {
    const ap = e.target.closest("[data-appt]");
    if (ap) return openApptOrBlock(ap.dataset.appt);
    const cell = e.target.closest(".cell");
    if (cell) openAppointment({ date: agendaDate, time: cell.dataset.time, proId: cell.dataset.pro });
  });
  view.querySelector("tbody")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-appt]");
    if (b) openApptOrBlock(b.dataset.appt);
    const c = e.target.closest("[data-comanda]");
    if (c) comandaFromAppt(S.appts.find((a) => a.id === c.dataset.comanda));
  });
  $("#printDay")?.addEventListener("click", () => window.print());
  $("#onlyBusy")?.addEventListener("change", (e) => { agendaOnlyBusy = e.target.checked; render(); });
  $("#confirmAll")?.addEventListener("click", confirmAllDay);

  drawNowLine();
  if (isToday && !renderAgenda.scrolled) {
    renderAgenda.scrolled = true;
    const r = Math.max(0, Math.floor((nowMin - openMin) / step) - 1);
    const rowH = $(".g-time")?.offsetHeight || 40;
    $("#gridWrap").scrollTop = r * rowH;
  }
}

function openApptOrBlock(id) {
  const a = S.appts.find((x) => x.id === id);
  if (!a) return;
  if (a.type === "block") openBlock(a); else openAppointment(a);
}

function bindAgendaBar(view) {
  $$("[data-nav]", view).forEach((b) => b.addEventListener("click", () => {
    const n = Number(b.dataset.nav);
    agendaDate = n === 0 ? todayISO() : addDays(agendaDate, n);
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
const DUR_OPTS = Array.from({ length: 32 }, (_, i) => (i + 1) * 15).map((m) => ({ value: m, label: fmtDur(m) }));

function reminderText(a) {
  return fillTemplate(S.settings.templates.reminder, {
    nome: clientById(a.clientId) ? clientFirstName(clientById(a.clientId)) : String(a.client).split(" ")[0], salao: S.settings.salonName, data: fmtDate(a.date), hora: a.time,
    servico: a.serviceName, profissional: proName(a.proId),
  });
}

// ---------------- Agendamento ----------------
function openAppointment(a = {}, prefill = {}) {
  const editing = !!a.id;
  const svc = a.serviceId ? serviceById(a.serviceId) : null;
  const mine = myProId();
  const prosOpts = S.pros.filter((p) => (p.active || p.id === a.proId) && (!mine || p.id === mine)).map((p) => ({ value: p.id, label: p.name }));
  const firstSvc = S.services[0];
  const locked = a.status === "concluido";

  const pkgOptions = (clientName) => {
    const c = S.clients.find((x) => norm(x.name) === norm(clientName));
    const list = c ? S.clientPackages.filter((p) => p.clientId === c.id && p.used < p.total && (!p.expires || p.expires >= todayISO())) : [];
    return [{ value: "", label: list.length ? "Não usar pacote" : "— nenhum pacote ativo —" }, ...list.map((p) => ({ value: p.id, label: `${p.name} (${p.total - p.used} restantes)` }))];
  };

  openForm({
    title: editing ? (locked ? "Atendimento concluído" : "Editar agendamento") : "Novo agendamento",
    values: {
      client: a.client || prefill.client, phone: a.phone || prefill.phone,
      serviceId: editing && !a.serviceId ? "outro" : a.serviceId || prefill.serviceId || firstSvc?.id || "",
      customService: editing && !a.serviceId ? a.serviceName : "",
      proId: a.proId || prefill.proId || prosOpts[0]?.value, date: a.date || agendaDate, time: a.time || S.settings.open,
      dur: a.dur || svc?.dur || serviceById(prefill.serviceId)?.dur || firstSvc?.dur || 60,
      price: a.price ?? svc?.price ?? serviceById(prefill.serviceId)?.price ?? firstSvc?.price ?? "",
      status: a.status || "agendado", notes: a.notes || prefill.notes, usePackageId: a.usePackageId || "",
      repeat: "none", times: 4,
    },
    fields: [
      ...(locked ? [{ type: "html", html: `<div class="info-box">✅ Atendimento fechado na comanda <b>#${comandaById(a.comandaId)?.number || "—"}</b>. Para alterar valores, reabra a comanda.</div>` }] : []),
      { name: "client", label: "Cliente", required: true, clientPicker: true, full: true, placeholder: "Digite o nome, apelido ou telefone…" },
      { name: "phone", label: "Telefone / WhatsApp", type: "tel" },
      { name: "serviceId", label: "Serviço", type: "select", options: () => S.services.map((s) => ({ value: s.id, label: `${s.name} · ${money(s.price)}` })).concat([{ value: "outro", label: "Outro serviço…" }]) },
      { name: "proId", label: "Profissional", type: "select", required: true, options: prosOpts },
      { name: "customService", label: "Nome do serviço", hidden: !(editing && !a.serviceId) },
      { name: "date", label: "Data", type: "date", required: true },
      { name: "time", label: "Horário", type: "select", options: () => timeOptions(a.time) },
      { name: "dur", label: "Duração", type: "select", options: DUR_OPTS },
      { name: "price", label: "Valor (R$)", type: "number", step: "0.01", min: 0 },
      { name: "usePackageId", label: "Usar sessão de pacote", type: "select", options: () => pkgOptions(a.client || prefill.client) },
      { name: "status", label: "Situação", type: "chips", full: true, options: Object.entries(STATUS).filter(([k]) => k !== "concluido" || locked).map(([value, s]) => ({ value, label: s.label })) },
      ...(editing ? [] : [
        { name: "repeat", label: "Repetir", type: "select", options: [{ value: "none", label: "Não repetir" }, { value: "7", label: "Toda semana" }, { value: "14", label: "A cada 15 dias" }, { value: "30", label: "Todo mês" }] },
        { name: "times", label: "Quantas vezes (total)", type: "number", min: 2, max: 52, step: "1", hidden: true },
      ]),
      { name: "notes", label: "Observações", type: "textarea", full: true },
    ],
    extraButtons: canView("comandas") && !locked ? [{
      label: "💳 Salvar e abrir comanda", cls: "btn-gold",
      onClick: (v) => { const saved = saveAppt(v); if (!saved) return false; comandaFromAppt(saved); },
    }] : [],
    onChange(name, v) {
      if (name === "serviceId") {
        const s = serviceById(v.serviceId);
        if (s) { setValue("price", s.price); setValue("dur", s.dur); }
        showField("customService", v.serviceId === "outro");
      }
      if (name === "client") {
        const c = S.clients.find((x) => norm(x.name) === norm(v.client));
        if (c && !v.phone && c.phone) setValue("phone", c.phone);
        const sel = $('[name="usePackageId"]');
        sel.innerHTML = pkgOptions(v.client).map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join("");
      }
      if (name === "usePackageId" && v.usePackageId) {
        const p = S.clientPackages.find((x) => x.id === v.usePackageId);
        if (p?.serviceId) { setValue("serviceId", p.serviceId); setValue("dur", serviceById(p.serviceId)?.dur || 60); }
        setValue("price", 0);
      }
      if (name === "repeat") showField("times", v.repeat !== "none");
    },
    onSave: (v) => (saveAppt(v) ? undefined : false),
    onDelete: editing ? () => {
      if (a.comandaId && comandaById(a.comandaId)?.status === "fechada") { toast("Atendimento já fechado em comanda. Cancele a comanda primeiro."); return false; }
      if (!confirm(`Excluir o agendamento de ${a.client} às ${a.time}?`)) return false;
      S.appts = S.appts.filter((x) => x.id !== a.id);
      persist(); render();
      toast("Agendamento excluído");
    } : null,
  });

  function saveAppt(v) {
    const s = serviceById(v.serviceId);
    if (v.serviceId === "outro" && !v.customService) { markError("customService"); toast("Informe o nome do serviço"); return null; }
    const serviceName = s ? s.name : v.customService;
    const clash = apptClash(v.proId, v.date, v.time, v.dur, a.id);
    if (clash) {
      markError("time");
      toast(`${proName(v.proId)} já tem ${clash.type === "block" ? "um bloqueio" : clash.client} às ${clash.time}`);
      return null;
    }
    const client = findOrCreateClient(v.client, v.phone);
    if (v.phone && client && !client.phone) client.phone = v.phone;
    const data = {
      client: client.name, clientId: client.id, phone: v.phone || client.phone, serviceId: s ? s.id : "", serviceName,
      proId: v.proId, date: v.date, time: v.time, dur: Number(v.dur), price: Number(v.price) || 0,
      status: locked ? "concluido" : v.status, notes: v.notes, usePackageId: v.usePackageId || "",
    };
    let appt;
    if (editing) { appt = S.appts.find((x) => x.id === a.id); Object.assign(appt, data); }
    else {
      appt = { id: uid(), createdAt: new Date().toISOString(), ...data };
      S.appts.push(appt);
      if (v.repeat && v.repeat !== "none") {
        const every = Number(v.repeat), times = Math.min(52, Math.max(2, Number(v.times) || 2));
        appt.recurId = uid();
        let skipped = 0, date = v.date;
        for (let i = 1; i < times; i++) {
          date = every === 30 ? addMonths(v.date, i) : addDays(v.date, every * i);
          if (apptClash(v.proId, date, v.time, v.dur)) { skipped++; continue; }
          S.appts.push({ ...data, usePackageId: "", id: uid(), date, recurId: appt.recurId, createdAt: new Date().toISOString() });
        }
        toast(`${times - skipped} agendamentos criados${skipped ? ` · ${skipped} pulados por conflito` : ""} 🌿`);
      }
    }
    // remove da lista de espera, se veio de lá
    if (prefill.waitId) S.waitlist = S.waitlist.filter((w) => w.id !== prefill.waitId);
    persist();
    agendaDate = appt.date;
    if (currentView === "agenda") render();
    if (!(v.repeat && v.repeat !== "none")) toast(editing ? "Agendamento atualizado 🌿" : "Agendamento criado 🌿");
    return appt;
  }
}

// ---------------- Bloqueio de horário ----------------
function openBlock(b = {}) {
  const editing = !!b.id;
  const mine = myProId();
  openForm({
    title: editing ? "Editar bloqueio" : "Bloquear horário",
    values: { proId: b.proId || mine || activePros()[0]?.id, date: b.date || agendaDate, time: b.time || "12:00", dur: b.dur || 60, reason: b.reason || "Almoço", repeat: "none", times: 4 },
    fields: [
      { name: "proId", label: "Profissional", type: "select", options: activePros().filter((p) => !mine || p.id === mine).map((p) => ({ value: p.id, label: p.name })) },
      { name: "reason", label: "Motivo", list: () => ["Almoço", "Folga", "Férias", "Curso", "Médico", "Intervalo"] },
      { name: "date", label: "Data", type: "date", required: true },
      { name: "time", label: "Início", type: "select", options: () => timeOptions(b.time) },
      { name: "dur", label: "Duração", type: "select", options: DUR_OPTS.concat([{ value: toMin(S.settings.close) - toMin(S.settings.open), label: "Dia inteiro" }]) },
      ...(editing ? [] : [
        { name: "repeat", label: "Repetir", type: "select", options: [{ value: "none", label: "Não repetir" }, { value: "1", label: "Todos os dias" }, { value: "7", label: "Toda semana" }] },
        { name: "times", label: "Quantas vezes", type: "number", min: 2, max: 60, hidden: true },
      ]),
    ],
    onChange(name, v) { if (name === "repeat") showField("times", v.repeat !== "none"); if (name === "dur" && Number(v.dur) >= toMin(S.settings.close) - toMin(S.settings.open)) setValue("time", S.settings.open); },
    onSave(v) {
      const data = { type: "block", proId: v.proId, date: v.date, time: v.time, dur: Number(v.dur), reason: v.reason || "Bloqueado", status: "agendado", client: "", serviceName: "", price: 0 };
      if (apptClash(v.proId, v.date, v.time, v.dur, b.id)) { toast("Já existe atendimento nesse período"); markError("time"); return false; }
      if (editing) Object.assign(S.appts.find((x) => x.id === b.id), data);
      else {
        const n = v.repeat !== "none" ? Math.min(60, Number(v.times) || 2) : 1;
        for (let i = 0; i < n; i++) {
          const date = addDays(v.date, i * (Number(v.repeat) || 0));
          if (i && apptClash(v.proId, date, v.time, v.dur)) continue;
          S.appts.push({ ...data, id: uid(), date });
        }
      }
      persist(); render();
      toast("Horário bloqueado 🔒");
    },
    onDelete: editing ? () => { S.appts = S.appts.filter((x) => x.id !== b.id); persist(); render(); toast("Bloqueio removido"); } : null,
  });
}

// =========================================================
// LISTA DE ESPERA
// =========================================================
function renderWaitlist(view) {
  topAction(`<button class="btn">${plusIcon}<span>Adicionar à lista</span></button>`, () => openWait());
  const list = [...S.waitlist].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.createdAt.localeCompare(b.createdAt));
  view.innerHTML = `
    <p class="muted" style="margin-bottom:1rem">Clientes que querem um horário que não estava disponível. Quando surgir uma vaga, clique em <b>Agendar</b>.</p>
    ${list.length ? `<div class="toolbar">${searchHTML("espera", "Buscar cliente, serviço ou profissional…", "[data-row]")}</div>` : ""}
    ${list.length ? `<div class="card table-wrap"><table>
      <thead><tr><th>Cliente</th><th>Telefone</th><th>Serviço</th><th>Profissional</th><th>Data desejada</th><th>Período</th><th>Obs.</th><th></th></tr></thead>
      <tbody>${list.map((w) => `<tr data-row>
        <td><b>${esc((() => { const c = S.clients.find((x) => norm(x.name) === norm(w.client)); return c ? clientDisplayName(c) : w.client; })())}</b></td>
        <td class="muted">${esc(w.phone) || "—"}</td>
        <td>${esc(serviceById(w.serviceId)?.name || "—")}</td>
        <td>${w.proId ? esc(proName(w.proId)) : '<span class="muted">Qualquer uma</span>'}</td>
        <td>${w.date ? fmtDate(w.date) : '<span class="muted">Qualquer dia</span>'}</td>
        <td>${esc(w.period || "Qualquer")}</td>
        <td class="muted" style="white-space:normal;max-width:220px">${esc(w.notes)}</td>
        <td class="actions">
          ${w.phone ? `<a class="btn btn-light btn-sm" target="_blank" rel="noopener" href="${waLink(w.phone, `Oi, ${w.client.split(" ")[0]}! Surgiu um horário no ${S.settings.salonName} 🌿 Ainda tem interesse?`)}">${waIcon}</a>` : ""}
          <button class="btn btn-sm" data-book="${w.id}">Agendar</button>
          <button class="btn btn-light btn-sm" data-edit="${w.id}">Editar</button></td>
      </tr>`).join("")}</tbody></table></div>` : emptyHTML("⏳", "Ninguém na lista de espera.")}`;
  view.querySelector("tbody")?.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const w = S.waitlist.find((x) => x.id === (b.dataset.book || b.dataset.edit));
    if (b.dataset.edit) openWait(w);
    if (b.dataset.book) {
      if (w.date) agendaDate = w.date;
      go("agenda");
      setTimeout(() => openAppointment({}, { client: w.client, phone: w.phone, serviceId: w.serviceId, proId: w.proId, notes: w.notes, waitId: w.id }), 50);
    }
  });
}

function openWait(w = {}) {
  const editing = !!w.id;
  openForm({
    title: editing ? "Editar lista de espera" : "Adicionar à lista de espera",
    values: { client: w.client, phone: w.phone, serviceId: w.serviceId || S.services[0]?.id, proId: w.proId || "", date: w.date || "", period: w.period || "Qualquer", notes: w.notes },
    fields: [
      { name: "client", label: "Cliente", required: true, clientPicker: true, full: true },
      { name: "phone", label: "Telefone", type: "tel" },
      { name: "serviceId", label: "Serviço", type: "select", options: () => S.services.map((s) => ({ value: s.id, label: s.name })) },
      { name: "proId", label: "Profissional", type: "select", options: () => [{ value: "", label: "Qualquer uma" }, ...activePros().map((p) => ({ value: p.id, label: p.name }))] },
      { name: "date", label: "Data desejada", type: "date", hint: "Vazio = qualquer dia" },
      { name: "period", label: "Período", type: "select", options: ["Qualquer", "Manhã", "Tarde", "Noite"] },
      { name: "notes", label: "Observações", type: "textarea", full: true },
    ],
    onChange(name, v) { if (name === "client" && !v.phone) { const c = S.clients.find((x) => norm(x.name) === norm(v.client)); if (c?.phone) setValue("phone", c.phone); } },
    onSave(v) {
      if (editing) Object.assign(S.waitlist.find((x) => x.id === w.id), v);
      else S.waitlist.push({ id: uid(), createdAt: new Date().toISOString(), ...v });
      persist(); render();
      toast("Lista de espera atualizada ⏳");
    },
    onDelete: editing ? () => { S.waitlist = S.waitlist.filter((x) => x.id !== w.id); persist(); render(); } : null,
  });
}

VIEWS.agenda = { title: "Agenda", render: renderAgenda };
VIEWS.espera = { title: "Lista de espera", render: renderWaitlist };
