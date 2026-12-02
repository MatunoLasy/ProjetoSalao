/* =========================================================
   Conexão com o WhatsApp
   - Modo "aparelho": abre o WhatsApp com a mensagem pronta (wa.me)
   - Modo "API oficial": envia pela WhatsApp Cloud API (Meta), sem abrir nada
   ========================================================= */

const WA_DEFAULTS = {
  mode: "app", phoneId: "", token: "", version: "v26.0", lang: "pt_BR",
  tplReminder: "", varsReminder: "nome,data,hora,servico,profissional",
  tplBirthday: "", varsBirthday: "nome",
  tplInactive: "", varsInactive: "nome",
  autoReminders: false, lastAuto: "", connectedName: "", connectedNumber: "",
};
function waCfg() {
  S.settings.whatsapp = { ...WA_DEFAULTS, ...(S.settings.whatsapp || {}) };
  return S.settings.whatsapp;
}
const waApiOn = () => { const w = waCfg(); return w.mode === "api" && w.phoneId && w.token; };
function waNumber(phone) { let d = digits(phone); if (d.length === 10 || d.length === 11) d = "55" + d; return d; }

async function waRequest(path, body) {
  const w = waCfg();
  const res = await fetch(`https://graph.facebook.com/${encodeURIComponent(w.version)}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${w.token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Erro ${res.status}`);
  return data;
}

// kind: reminder | birthday | inactive · vars: { nome, data, hora, servico, profissional, salao }
async function waSendTemplate(phone, kind, vars) {
  const w = waCfg();
  const key = { reminder: "Reminder", birthday: "Birthday", inactive: "Inactive" }[kind];
  const name = w["tpl" + key];
  if (!name) throw new Error("Modelo de mensagem não configurado");
  const order = String(w["vars" + key] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const template = { name, language: { code: w.lang || "pt_BR" } };
  if (order.length) template.components = [{ type: "body", parameters: order.map((k) => ({ type: "text", text: String(vars[k] ?? "") })) }];
  return waRequest(`${encodeURIComponent(w.phoneId)}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to: waNumber(phone), type: "template", template });
}

function apptVars(a) {
  return { nome: String(a.client).split(" ")[0], data: fmtDate(a.date), hora: a.time, servico: a.serviceName, profissional: proName(a.proId), salao: S.settings.salonName };
}

// Lembretes automáticos do dia seguinte (uma vez por dia, quando o sistema é aberto)
async function waAutoReminders(force = false) {
  const w = waCfg();
  if (!waApiOn() || !w.autoReminders || !w.tplReminder) return;
  if (!force && w.lastAuto === todayISO()) return;
  const tomorrow = addDays(todayISO(), 1);
  const list = S.appts.filter((a) => a.date === tomorrow && a.type !== "block" && !a.reminded && a.status !== "faltou" && (a.phone || clientById(a.clientId)?.phone));
  w.lastAuto = todayISO();
  persist();
  if (!list.length) return;
  let ok = 0, fail = 0;
  for (const a of list) {
    try { await waSendTemplate(a.phone || clientById(a.clientId).phone, "reminder", apptVars(a)); a.reminded = Date.now(); a.remindedVia = "api"; ok++; }
    catch (e) { fail++; a.remindError = e.message; }
  }
  persist();
  toast(`💬 Lembretes de amanhã enviados: ${ok}${fail ? ` · ${fail} com erro` : ""}`);
  if (currentView === "lembretes") render();
}
window.addEventListener("luma:ready", () => setTimeout(() => waAutoReminders(), 2500));

// ---------------- Tela de conexão ----------------
function openWhatsappSetup() {
  const w = waCfg();
  openForm({
    title: "Conectar WhatsApp",
    wide: true,
    values: { ...w, autoReminders: w.autoReminders ? "1" : "0" },
    fields: [
      { name: "mode", label: "Como enviar as mensagens", type: "chips", full: true, options: [
        { value: "app", label: "📱 WhatsApp do aparelho (abre com a mensagem pronta)" },
        { value: "api", label: "⚡ API oficial do WhatsApp (envio direto e automático)" }] },
      { type: "html", html: `<div class="wa-guide" data-guide>
        <b>Como conseguir os dados da API oficial (Meta):</b>
        <ol>
          <li>Entre em <b>developers.facebook.com</b>, crie um app do tipo <b>Empresa</b> e adicione o produto <b>WhatsApp</b>.</li>
          <li>Cadastre e verifique o número do salão (ele deixa de funcionar no app comum do WhatsApp).</li>
          <li>Copie o <b>ID do número de telefone</b> e gere um <b>token de acesso permanente</b> (usuário do sistema no Gerenciador de Negócios).</li>
          <li>Em <b>Modelos de mensagem</b>, crie e envie para aprovação um modelo de <b>Utilidade</b> para o lembrete, com variáveis {{1}}, {{2}}… na mesma ordem indicada abaixo.</li>
        </ol>
        <small>A Meta cobra por conversa iniciada pela empresa, conforme a tabela dela.</small></div>` },
      { name: "phoneId", label: "ID do número de telefone", placeholder: "Ex.: 106540352242922" },
      { name: "token", label: "Token de acesso", type: "password", hint: "Fica salvo só neste aparelho e não vai no backup" },
      { name: "version", label: "Versão da API", hint: "Veja a versão atual na documentação da Meta" },
      { name: "lang", label: "Idioma dos modelos", options: ["pt_BR", "pt_PT", "en_US", "es"], type: "select" },
      { name: "tplReminder", label: "Modelo: lembrete de horário", placeholder: "Ex.: lembrete_horario" },
      { name: "varsReminder", label: "Variáveis do lembrete (em ordem)", hint: "Use: nome, data, hora, servico, profissional, salao" },
      { name: "tplBirthday", label: "Modelo: aniversário", placeholder: "Ex.: feliz_aniversario" },
      { name: "varsBirthday", label: "Variáveis do aniversário" },
      { name: "tplInactive", label: "Modelo: cliente afastada", placeholder: "Ex.: sentimos_sua_falta" },
      { name: "varsInactive", label: "Variáveis (cliente afastada)" },
      { name: "autoReminders", label: "Lembretes automáticos", type: "select", full: true, options: [
        { value: "0", label: "Não — eu clico para enviar" },
        { value: "1", label: "Sim — enviar sozinho os lembretes de amanhã ao abrir o sistema (1× por dia)" }] },
    ],
    extraButtons: [{
      label: "Testar conexão", cls: "btn-light",
      onClick: (v) => {
        const w2 = waCfg();
        Object.assign(w2, { phoneId: v.phoneId, token: v.token, version: v.version || "v26.0" });
        toast("Testando conexão…");
        waRequest(`${encodeURIComponent(v.phoneId)}?fields=display_phone_number,verified_name`)
          .then((d) => { w2.connectedName = d.verified_name || ""; w2.connectedNumber = d.display_phone_number || ""; persist(); toast(`✅ Conectado: ${d.verified_name || ""} ${d.display_phone_number || ""}`); })
          .catch((e) => toast(`❌ Não conectou: ${e.message}`));
        return false;
      },
    }],
    onOpen() {
      const sync = (mode) => {
        ["phoneId", "token", "version", "lang", "tplReminder", "varsReminder", "tplBirthday", "varsBirthday", "tplInactive", "varsInactive", "autoReminders"].forEach((n) => showField(n, mode === "api"));
        $("[data-guide]").closest(".field").hidden = mode !== "api";
        const test = $("#modalFooter [data-extra]"); if (test) test.hidden = mode !== "api";
      };
      sync(w.mode);
      modalCfg.onChange = (name, v) => { if (name === "mode") sync(v.mode); };
    },
    onSave(v) {
      if (v.mode === "api" && (!v.phoneId || !v.token)) { markError(!v.phoneId ? "phoneId" : "token"); toast("Informe o ID do número e o token"); return false; }
      Object.assign(waCfg(), { ...v, autoReminders: v.autoReminders === "1", version: v.version || "v26.0" });
      persist(); render();
      toast(v.mode === "api" ? "WhatsApp (API oficial) configurado ⚡" : "Usando o WhatsApp do aparelho 📱");
    },
  });
}

function waStatusHTML() {
  const w = waCfg();
  if (waApiOn()) return `<div class="wa-status on"><span class="wa-dot"></span><div><b>WhatsApp conectado pela API oficial</b>
    <small>${esc(w.connectedName || "")} ${esc(w.connectedNumber || "")} · ${w.autoReminders ? "lembretes de amanhã automáticos ✓" : "envio manual"}</small></div>
    ${isAdmin() ? `<button class="btn btn-light btn-sm" data-wa-setup>Configurar</button>` : ""}</div>`;
  return `<div class="wa-status"><span class="wa-dot"></span><div><b>WhatsApp do aparelho</b>
    <small>Ao clicar em Enviar, o WhatsApp abre com a mensagem pronta. Conecte a API oficial para enviar direto e automático.</small></div>
    ${isAdmin() ? `<button class="btn btn-sm" data-wa-setup>${waIcon} Conectar WhatsApp</button>` : ""}</div>`;
}
