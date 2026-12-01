/* =========================================================
   Folha Verde · Salão de Beleza
   Agendamentos salvos no navegador (localStorage)
   ========================================================= */

// ---------- Dados ----------
const PROS = [
  { id: "marina",  name: "Marina Alves",   role: "Cabeleireira · Colorista", color: "#2d6a4f", tags: ["Coloração", "Mechas", "Corte"] },
  { id: "rafael",  name: "Rafael Costa",   role: "Cabeleireiro · Barbeiro",  color: "#40916c", tags: ["Corte", "Barba", "Escova"] },
  { id: "carla",   name: "Carla Mendes",   role: "Terapeuta Capilar",        color: "#52b788", tags: ["Hidratação", "Progressiva", "Escova"] },
  { id: "beatriz", name: "Beatriz Lima",   role: "Manicure · Nail Designer",  color: "#74a57f", tags: ["Unhas", "Nail Art", "Pedicure"] },
  { id: "helena",  name: "Helena Rocha",   role: "Esteticista",              color: "#1b4332", tags: ["Limpeza de pele", "Massagem"] },
  { id: "livia",   name: "Lívia Santos",   role: "Maquiadora · Design de sobrancelhas", color: "#c97b5a", tags: ["Maquiagem", "Sobrancelhas"] },
];

const SERVICES = [
  { id: "corte",      name: "Corte feminino",     cat: "Cabelo", icon: "✂️", price: 90,  dur: 60,  desc: "Corte personalizado com lavagem e finalização.", pros: ["marina", "rafael"] },
  { id: "corte-m",    name: "Corte masculino",    cat: "Cabelo", icon: "💈", price: 55,  dur: 30,  desc: "Corte na tesoura ou máquina, com acabamento.",    pros: ["rafael"] },
  { id: "escova",     name: "Escova modelada",    cat: "Cabelo", icon: "💨", price: 60,  dur: 60,  desc: "Escova com movimento e brilho duradouro.",       pros: ["rafael", "carla", "marina"] },
  { id: "coloracao",  name: "Coloração",          cat: "Cabelo", icon: "🎨", price: 180, dur: 120, desc: "Cor uniforme com produtos veganos e sem amônia.", pros: ["marina"] },
  { id: "mechas",     name: "Mechas & Luzes",     cat: "Cabelo", icon: "🌟", price: 320, dur: 180, desc: "Iluminado natural, morena iluminada ou balayage.", pros: ["marina"] },
  { id: "hidratacao", name: "Hidratação botânica",cat: "Cabelo", icon: "🌿", price: 110, dur: 60,  desc: "Máscara com óleos vegetais e ativos naturais.",   pros: ["carla"] },
  { id: "manicure",   name: "Manicure",           cat: "Unhas",  icon: "💅", price: 40,  dur: 30,  desc: "Cutilagem, lixamento e esmaltação.",             pros: ["beatriz"] },
  { id: "pedicure",   name: "Pedicure",           cat: "Unhas",  icon: "🦶", price: 50,  dur: 60,  desc: "Pés cuidados com esfoliação e hidratação.",      pros: ["beatriz"] },
  { id: "nailart",    name: "Nail Art",           cat: "Unhas",  icon: "🌸", price: 85,  dur: 90,  desc: "Desenhos exclusivos à mão livre.",               pros: ["beatriz"] },
  { id: "limpeza",    name: "Limpeza de pele",    cat: "Pele",   icon: "✨", price: 150, dur: 90,  desc: "Limpeza profunda com extração e máscara calmante.", pros: ["helena"] },
  { id: "massagem",   name: "Massagem relaxante", cat: "Pele",   icon: "🍃", price: 130, dur: 60,  desc: "Óleos essenciais e pedras quentes.",            pros: ["helena"] },
  { id: "sobrancelha",name: "Design de sobrancelha", cat: "Rosto", icon: "👁️", price: 45, dur: 30, desc: "Design com pinça e henna opcional.",           pros: ["livia"] },
  { id: "make",       name: "Maquiagem",          cat: "Rosto",  icon: "💄", price: 160, dur: 60,  desc: "Make para eventos, noivas e ensaios.",          pros: ["livia"] },
];

// Horário de funcionamento por dia da semana (0 = domingo)
const HOURS = { 0: null, 1: null, 2: [9, 19], 3: [9, 19], 4: [9, 19], 5: [9, 19], 6: [9, 17] };
const SLOT_MIN = 30;
const DAYS_AHEAD = 30;
const STORAGE_KEY = "folhaverde_agendamentos";

// ---------- Utilitários ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const proById = (id) => PROS.find((p) => p.id === id);
const serviceById = (id) => SERVICES.find((s) => s.id === id);
const initials = (name) => name.split(" ").map((n) => n[0]).slice(0, 2).join("");
const money = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const WEEK = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const fmtDate = (iso) => { const d = fromISO(iso); return `${WEEK[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const avatarHTML = (p, cls = "") =>
  `<div class="avatar ${cls}" style="background:linear-gradient(135deg, ${p.color}, #12301f)">${initials(p.name)}</div>`;
const escapeHTML = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2800);
}

// ---------- Armazenamento ----------
function loadAppointments() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignora */ }
  const seed = seedAppointments();
  saveAppointments(seed);
  return seed;
}
function saveAppointments(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch (e) { /* ignora */ }
}

// Alguns agendamentos de exemplo para a agenda não começar vazia
function seedAppointments() {
  const names = ["Ana Paula", "Fernanda Dias", "Luana Prado", "Mariana Freitas", "Bruna Teles", "Sofia Ramos", "Gabriela Nunes", "Larissa Melo"];
  const plan = [
    ["coloracao", "marina", "10:00"], ["manicure", "beatriz", "09:30"], ["limpeza", "helena", "14:00"],
    ["escova", "carla", "11:00"], ["sobrancelha", "livia", "15:30"], ["corte-m", "rafael", "16:00"],
    ["nailart", "beatriz", "13:00"], ["corte", "marina", "15:00"],
  ];
  const list = [];
  let d = new Date(); let i = 0;
  while (list.length < plan.length) {
    d.setDate(d.getDate() + 1);
    if (!HOURS[d.getDay()]) continue;
    for (let k = 0; k < 3 && list.length < plan.length; k++, i++) {
      const [service, pro, time] = plan[i];
      list.push({ id: crypto.randomUUID?.() || String(Date.now() + i), service, pro, date: toISO(d), time, name: names[i], phone: "(11) 9" + (8000 + i * 137) + "-" + (1000 + i * 311), notes: "" });
    }
  }
  return list;
}

let appointments = loadAppointments();

// ---------- Disponibilidade ----------
function isBusy(proId, date, startMin, dur, ignoreId) {
  const end = startMin + dur;
  return appointments.some((a) => {
    if (a.pro !== proId || a.date !== date || a.id === ignoreId) return false;
    const s = toMin(a.time);
    const e = s + serviceById(a.service).dur;
    return startMin < e && s < end;
  });
}

function slotsFor(serviceId, proId, date) {
  const hours = HOURS[fromISO(date).getDay()];
  if (!hours) return [];
  const svc = serviceById(serviceId);
  const candidates = proId === "any" ? svc.pros : [proId];
  const now = new Date();
  const isToday = date === toISO(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out = [];
  for (let m = hours[0] * 60; m + svc.dur <= hours[1] * 60; m += SLOT_MIN) {
    const past = isToday && m <= nowMin;
    const freePro = candidates.find((p) => !isBusy(p, date, m, svc.dur));
    out.push({ time: toTime(m), available: !past && !!freePro, pro: freePro });
  }
  return out;
}

// ---------- Navegação / efeitos ----------
const nav = $("#nav");
window.addEventListener("scroll", () => {
  nav.classList.toggle("scrolled", window.scrollY > 30);
  const pos = window.scrollY + 140;
  $$(".nav-links a").forEach((a) => {
    const sec = $(a.getAttribute("href"));
    a.classList.toggle("active", sec && sec.offsetTop <= pos && sec.offsetTop + sec.offsetHeight > pos);
  });
}, { passive: true });

$("#menuToggle").addEventListener("click", (e) => {
  e.currentTarget.classList.toggle("open");
  $("#navLinks").classList.toggle("open");
});
$$(".nav-links a").forEach((a) => a.addEventListener("click", () => {
  $("#menuToggle").classList.remove("open");
  $("#navLinks").classList.remove("open");
}));

// Revelar ao rolar + contador
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add("visible");
    $$("[data-count]", en.target).forEach(countUp);
    io.unobserve(en.target);
  });
}, { threshold: 0.15 });
$$(".reveal").forEach((el) => io.observe(el));

function countUp(el) {
  const target = +el.dataset.count;
  const start = performance.now();
  const step = (t) => {
    const p = Math.min((t - start) / 1600, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = (target >= 1000 ? "+" : "") + Math.round(target * eased).toLocaleString("pt-BR");
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Folhas caindo
const leafSVG = `<svg viewBox="0 0 24 24"><path d="M12 2C6 6 4 12 6 18c1 2 3 3 6 4 3-1 5-2 6-4 2-6 0-12-6-16zm0 4v14"/></svg>`;
function spawnLeaf() {
  if (document.hidden) return;
  const leaf = document.createElement("div");
  leaf.className = "falling-leaf";
  leaf.innerHTML = leafSVG;
  const size = 14 + Math.random() * 18;
  const dur = 9 + Math.random() * 8;
  Object.assign(leaf.style, { left: Math.random() * 100 + "vw", width: size + "px", height: size + "px", animationDuration: dur + "s" });
  leaf.firstChild.style.animationDuration = 2 + Math.random() * 2 + "s";
  leaf.firstChild.style.fill = ["#52b788", "#95d5b2", "#40916c", "#74a57f"][Math.floor(Math.random() * 4)];
  $(".leaves").appendChild(leaf);
  setTimeout(() => leaf.remove(), dur * 1000);
}
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  for (let i = 0; i < 4; i++) setTimeout(spawnLeaf, i * 700);
  setInterval(spawnLeaf, 2200);
}

// ---------- Serviços ----------
const CATS = ["Todos", ...new Set(SERVICES.map((s) => s.cat))];
let currentCat = "Todos";

function renderFilters() {
  $("#serviceFilters").innerHTML = CATS.map((c) => `<button class="chip ${c === currentCat ? "active" : ""}" data-cat="${c}">${c}</button>`).join("");
}
function renderServices() {
  const list = SERVICES.filter((s) => currentCat === "Todos" || s.cat === currentCat);
  $("#servicesGrid").innerHTML = list.map((s, i) => `
    <article class="service-card" style="animation-delay:${i * 60}ms">
      <span class="service-icon">${s.icon}</span>
      <h3>${s.name}</h3>
      <p>${s.desc}</p>
      <div class="service-meta">
        <span class="price">${money(s.price)}</span>
        <span class="duration">⏱ ${s.dur} min</span>
      </div>
      <button class="btn-link" data-book="${s.id}">Agendar <span>→</span></button>
    </article>`).join("");
}
$("#serviceFilters").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-cat]");
  if (!btn) return;
  currentCat = btn.dataset.cat;
  renderFilters(); renderServices();
});
$("#servicesGrid").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-book]");
  if (!btn) return;
  startBooking({ service: btn.dataset.book });
});

// ---------- Equipe ----------
function renderTeam() {
  $("#teamGrid").innerHTML = PROS.map((p) => `
    <article class="pro-card">
      ${avatarHTML(p)}
      <h3>${p.name}</h3>
      <p class="pro-role">${p.role}</p>
      <div class="pro-tags">${p.tags.map((t) => `<span>${t}</span>`).join("")}</div>
      <button class="btn btn-small btn-ghost" data-pro="${p.id}">Agendar com ${p.name.split(" ")[0]}</button>
    </article>`).join("");
}
$("#teamGrid").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-pro]");
  if (!btn) return;
  startBooking({ pro: btn.dataset.pro });
});

// ---------- Agendamento (wizard) ----------
const booking = { step: 1, service: null, pro: null, date: null, time: null, lockedPro: null };
let dateOffset = 0;

function startBooking({ service = null, pro = null }) {
  Object.assign(booking, { service, pro: null, date: null, time: null, lockedPro: pro });
  if (pro && service && !serviceById(service).pros.includes(pro)) booking.lockedPro = null;
  goToStep(service ? 2 : 1);
  if (service && booking.lockedPro) { booking.pro = booking.lockedPro; goToStep(3); }
  $("#agendar").scrollIntoView({ behavior: "smooth" });
  if (pro) toast(`Mostrando serviços de ${proById(pro).name.split(" ")[0]} 🌿`);
}

function renderStepServices() {
  const list = booking.lockedPro ? SERVICES.filter((s) => s.pros.includes(booking.lockedPro)) : SERVICES;
  $("#stepServices").innerHTML = list.map((s) => `
    <button type="button" class="option ${booking.service === s.id ? "selected" : ""}" data-service="${s.id}">
      <span class="o-icon">${s.icon}</span>
      <span><strong>${s.name}</strong><small>${money(s.price)} · ${s.dur} min</small></span>
    </button>`).join("");
}

function renderStepPros() {
  const svc = serviceById(booking.service);
  const pros = svc.pros.map(proById);
  const anyOpt = pros.length > 1 ? `
    <button type="button" class="option any ${booking.pro === "any" ? "selected" : ""}" data-pro-pick="any">
      <div class="avatar sm">✦</div>
      <span><strong>Sem preferência</strong><small>Primeira profissional livre</small></span>
    </button>` : "";
  $("#stepPros").innerHTML = pros.map((p) => `
    <button type="button" class="option ${booking.pro === p.id ? "selected" : ""}" data-pro-pick="${p.id}">
      ${avatarHTML(p, "sm")}
      <span><strong>${p.name}</strong><small>${p.role}</small></span>
    </button>`).join("") + anyOpt;
}

function bookableDays() {
  const days = [];
  const d = new Date();
  for (let i = 0; i <= DAYS_AHEAD; i++) {
    days.push(toISO(d));
    d.setDate(d.getDate() + 1);
  }
  return days;
}

function visibleDayCount() {
  return window.innerWidth < 640 ? 4 : 7;
}

function renderDates() {
  const days = bookableDays();
  const n = visibleDayCount();
  dateOffset = Math.max(0, Math.min(dateOffset, days.length - n));
  $("#dateStrip").innerHTML = days.slice(dateOffset, dateOffset + n).map((iso) => {
    const d = fromISO(iso);
    const closed = !HOURS[d.getDay()];
    return `<button type="button" class="day ${closed ? "closed" : ""} ${booking.date === iso ? "selected" : ""}" data-date="${iso}">
      <small>${WEEK[d.getDay()]}</small><strong>${d.getDate()}</strong><small>${MONTHS[d.getMonth()]}</small>
    </button>`;
  }).join("");
  $("#datePrev").disabled = dateOffset === 0;
  $("#dateNext").disabled = dateOffset + n >= days.length;
}

function renderSlots() {
  const hint = $("#slotsHint");
  if (!booking.date) {
    $("#slots").innerHTML = "";
    hint.textContent = "👆 Selecione um dia para ver os horários livres.";
    return;
  }
  const slots = slotsFor(booking.service, booking.pro, booking.date);
  const free = slots.filter((s) => s.available).length;
  $("#slots").innerHTML = slots.map((s, i) => `
    <button type="button" class="slot ${s.available ? "" : "taken"} ${booking.time === s.time ? "selected" : ""}"
      data-time="${s.time}" style="animation-delay:${i * 18}ms" ${s.available ? "" : "disabled"}>${s.time}</button>`).join("");
  const who = booking.pro === "any" ? "nenhuma profissional" : proById(booking.pro).name.split(" ")[0];
  hint.textContent = free ? `🌱 ${free} horário${free > 1 ? "s" : ""} disponível${free > 1 ? "is" : ""} em ${fmtDate(booking.date)}.` : `😔 ${who === "nenhuma profissional" ? "Nenhuma profissional" : who} sem horários neste dia. Tente outra data.`;
}

function resolvedPro() {
  if (booking.pro !== "any") return booking.pro;
  const s = slotsFor(booking.service, "any", booking.date).find((x) => x.time === booking.time);
  return s?.pro || null;
}

function renderSummary() {
  const svc = serviceById(booking.service);
  const pro = proById(resolvedPro());
  $("#summary").innerHTML = `
    <div><small>Serviço</small><strong>${svc.icon} ${svc.name}</strong></div>
    <div><small>Profissional</small><strong>${pro.name}</strong></div>
    <div><small>Quando</small><strong>${fmtDate(booking.date)} · ${booking.time}</strong></div>
    <div><small>Valor</small><strong>${money(svc.price)}</strong></div>`;
}

function goToStep(n) {
  const back = n < booking.step;
  booking.step = n;
  $$(".step-panel").forEach((p) => {
    p.classList.toggle("active", +p.dataset.step === n);
    p.classList.toggle("back", back);
  });
  $$("#steps li").forEach((li, i) => {
    li.classList.toggle("active", i + 1 === n);
    li.classList.toggle("done", i + 1 < n);
  });
  $(".steps-progress").style.width = `${((n - 1) / 3) * 84}%`;
  if (n === 1) renderStepServices();
  if (n === 2) renderStepPros();
  if (n === 3) {
    if (booking.date) {
      const idx = bookableDays().indexOf(booking.date);
      if (idx >= 0) dateOffset = Math.max(0, idx - 2);
    }
    renderDates(); renderSlots();
  }
  if (n === 4) renderSummary();
  updateButtons();
}

function updateButtons() {
  const ok = { 1: !!booking.service, 2: !!booking.pro, 3: !!booking.time, 4: true }[booking.step];
  $("#nextBtn").disabled = !ok;
  $("#nextBtn").textContent = booking.step === 4 ? "Confirmar agendamento ✓" : "Continuar";
  $("#prevBtn").style.visibility = booking.step > 1 ? "visible" : "hidden";
}

// barra de progresso dos passos
$("#steps").insertAdjacentHTML("beforeend", `<div class="steps-progress"></div>`);

$("#stepServices").addEventListener("click", (e) => {
  const b = e.target.closest("[data-service]");
  if (!b) return;
  booking.service = b.dataset.service;
  booking.time = null;
  if (booking.pro && booking.pro !== "any" && !serviceById(booking.service).pros.includes(booking.pro)) booking.pro = null;
  renderStepServices(); updateButtons();
  setTimeout(() => {
    if (booking.lockedPro) { booking.pro = booking.lockedPro; goToStep(3); }
    else goToStep(2);
  }, 280);
});

$("#stepPros").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pro-pick]");
  if (!b) return;
  booking.pro = b.dataset.proPick;
  booking.time = null;
  renderStepPros(); updateButtons();
  setTimeout(() => goToStep(3), 280);
});

$("#dateStrip").addEventListener("click", (e) => {
  const b = e.target.closest("[data-date]");
  if (!b) return;
  booking.date = b.dataset.date;
  booking.time = null;
  renderDates(); renderSlots(); updateButtons();
});
$("#datePrev").addEventListener("click", () => { dateOffset -= visibleDayCount(); renderDates(); });
$("#dateNext").addEventListener("click", () => { dateOffset += visibleDayCount(); renderDates(); });

$("#slots").addEventListener("click", (e) => {
  const b = e.target.closest("[data-time]");
  if (!b || b.disabled) return;
  booking.time = b.dataset.time;
  $$(".slot").forEach((s) => s.classList.toggle("selected", s === b));
  updateButtons();
});

$("#prevBtn").addEventListener("click", () => {
  let target = booking.step - 1;
  if (target === 2 && booking.lockedPro) target = 1;
  goToStep(Math.max(1, target));
});

$("#nextBtn").addEventListener("click", () => {
  if (booking.step < 4) {
    let target = booking.step + 1;
    if (target === 2 && booking.lockedPro) { booking.pro = booking.lockedPro; target = 3; }
    return goToStep(target);
  }
  confirmBooking();
});

// máscara de telefone
$("#clientPhone").addEventListener("input", (e) => {
  let v = e.target.value.replace(/\D/g, "").slice(0, 11);
  if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
  else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
  else if (v.length) v = `(${v}`;
  e.target.value = v;
});

function confirmBooking() {
  const nameEl = $("#clientName"), phoneEl = $("#clientPhone");
  const name = nameEl.value.trim(), phone = phoneEl.value.trim();
  let valid = true;
  [[nameEl, name.length >= 3], [phoneEl, phone.replace(/\D/g, "").length >= 10]].forEach(([el, ok]) => {
    el.parentElement.classList.toggle("error", !ok);
    if (!ok) valid = false;
  });
  if (!valid) return toast("Preencha nome e WhatsApp corretamente 🌱");

  const pro = resolvedPro();
  const svc = serviceById(booking.service);
  if (!pro || isBusy(pro, booking.date, toMin(booking.time), svc.dur)) {
    toast("Ops! Esse horário acabou de ser ocupado. Escolha outro.");
    booking.time = null;
    return goToStep(3);
  }

  const appt = {
    id: crypto.randomUUID?.() || String(Date.now()),
    service: booking.service, pro, date: booking.date, time: booking.time,
    name, phone, notes: $("#clientNotes").value.trim(),
  };
  appointments.push(appt);
  saveAppointments(appointments);

  const p = proById(pro);
  $("#modalBody").innerHTML = `
    <p><strong>${escapeHTML(name.split(" ")[0])}</strong>, seu horário está reservado!</p>
    <p style="margin-top:.8rem">${svc.icon} <strong>${svc.name}</strong><br/>
    com <strong>${p.name}</strong><br/>
    ${fmtDate(appt.date)} às <strong>${appt.time}</strong></p>`;
  openModal();

  // reset
  $("#bookingForm").reset();
  Object.assign(booking, { service: null, pro: null, date: null, time: null, lockedPro: null });
  goToStep(1);
  agendaFilter.pro = "all";
  agendaFilter.date = appt.date;
  renderAgenda();
}

// ---------- Modal ----------
function openModal() { $("#modal").classList.add("open"); $("#modal").setAttribute("aria-hidden", "false"); }
function closeModal() { $("#modal").classList.remove("open"); $("#modal").setAttribute("aria-hidden", "true"); }
$("#modalClose").addEventListener("click", () => { closeModal(); $("#agenda").scrollIntoView({ behavior: "smooth" }); });
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

// ---------- Agenda ----------
const agendaFilter = { pro: "all", date: null };

function renderAgenda() {
  // abas por profissional
  const counts = Object.fromEntries(PROS.map((p) => [p.id, 0]));
  const todayISO = toISO(new Date());
  const upcoming = appointments.filter((a) => a.date >= todayISO);
  upcoming.forEach((a) => { if (counts[a.pro] !== undefined) counts[a.pro]++; });

  $("#proTabs").innerHTML = [`<button class="chip ${agendaFilter.pro === "all" ? "active" : ""}" data-tab="all">Todas (${upcoming.length})</button>`]
    .concat(PROS.map((p) => `<button class="chip ${agendaFilter.pro === p.id ? "active" : ""}" data-tab="${p.id}">${p.name.split(" ")[0]} (${counts[p.id]})</button>`)).join("");

  $("#agendaDate").value = agendaFilter.date || "";

  const list = upcoming
    .filter((a) => agendaFilter.pro === "all" || a.pro === agendaFilter.pro)
    .filter((a) => !agendaFilter.date || a.date === agendaFilter.date)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  // estatísticas
  const revenue = list.reduce((sum, a) => sum + serviceById(a.service).price, 0);
  const todayCount = upcoming.filter((a) => a.date === todayISO && (agendaFilter.pro === "all" || a.pro === agendaFilter.pro)).length;
  const busiest = PROS.reduce((best, p) => (counts[p.id] > (counts[best?.id] ?? -1) ? p : best), null);
  $("#agendaStats").innerHTML = `
    <div class="stat"><small>Agendamentos exibidos</small><strong>${list.length}</strong></div>
    <div class="stat"><small>Hoje</small><strong>${todayCount}</strong></div>
    <div class="stat"><small>Faturamento previsto</small><strong>${money(revenue)}</strong></div>
    <div class="stat"><small>Agenda mais cheia</small><strong>${busiest && counts[busiest.id] ? busiest.name.split(" ")[0] : "—"}</strong></div>`;

  if (!list.length) {
    $("#agendaList").innerHTML = `<div class="empty"><span>🪴</span>Nenhum agendamento por aqui ainda.<br/><a href="#agendar" style="color:var(--green-700);font-weight:500">Fazer um agendamento →</a></div>`;
    return;
  }

  $("#agendaList").innerHTML = list.map((a, i) => {
    const p = proById(a.pro), s = serviceById(a.service);
    const end = toTime(toMin(a.time) + s.dur);
    return `
    <article class="appt" style="--pro-color:${p.color}; animation-delay:${i * 50}ms">
      <div class="appt-time"><strong>${a.time}</strong><small>${fmtDate(a.date)}</small></div>
      ${avatarHTML(p, "sm")}
      <div class="appt-info">
        <strong>${escapeHTML(a.name)}</strong>
        <p>${s.icon} ${s.name} · até ${end} · ${money(s.price)}</p>
        <p>com <span class="with">${p.name}</span> · 📱 ${escapeHTML(a.phone)}</p>
        ${a.notes ? `<p>📝 ${escapeHTML(a.notes)}</p>` : ""}
      </div>
      <button class="appt-cancel" data-cancel="${a.id}">Cancelar</button>
    </article>`;
  }).join("");
}

$("#proTabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  agendaFilter.pro = b.dataset.tab;
  renderAgenda();
});
$("#agendaDate").addEventListener("change", (e) => { agendaFilter.date = e.target.value || null; renderAgenda(); });
$("#agendaAll").addEventListener("click", () => { agendaFilter.date = null; renderAgenda(); });
$("#agendaList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-cancel]");
  if (!b) return;
  const a = appointments.find((x) => x.id === b.dataset.cancel);
  if (!a || !confirm(`Cancelar o horário de ${a.name} (${a.time})?`)) return;
  appointments = appointments.filter((x) => x.id !== a.id);
  saveAppointments(appointments);
  b.closest(".appt").animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(40px)" }], { duration: 350, easing: "ease-in" })
    .onfinish = () => { renderAgenda(); if (booking.step === 3) renderSlots(); };
  toast("Agendamento cancelado 🍂");
});

// ---------- Depoimentos ----------
const testimonials = $$(".testimonial");
let tIndex = 0;
$("#dots").innerHTML = testimonials.map((_, i) => `<button aria-label="Depoimento ${i + 1}" class="${i ? "" : "active"}"></button>`).join("");
function showTestimonial(i) {
  tIndex = (i + testimonials.length) % testimonials.length;
  testimonials.forEach((t, k) => t.classList.toggle("active", k === tIndex));
  $$("#dots button").forEach((d, k) => d.classList.toggle("active", k === tIndex));
}
$("#dots").addEventListener("click", (e) => {
  const i = $$("#dots button").indexOf(e.target);
  if (i >= 0) { showTestimonial(i); clearInterval(tTimer); tTimer = setInterval(() => showTestimonial(tIndex + 1), 6000); }
});
let tTimer = setInterval(() => showTestimonial(tIndex + 1), 6000);

// ---------- Init ----------
$("#year").textContent = new Date().getFullYear();
let lastCount = visibleDayCount();
window.addEventListener("resize", () => {
  if (visibleDayCount() !== lastCount) { lastCount = visibleDayCount(); if (booking.step === 3) renderDates(); }
});
renderFilters();
renderServices();
renderTeam();
goToStep(1);
renderAgenda();
