/* =========================================================
   Profissionais, Serviços, Usuários e Configurações
   ========================================================= */

// ---------------- Profissionais ----------------
function renderPros(view) {
  topAction(`<button class="btn">${plusIcon}<span>Nova profissional</span></button>`, () => openPro());
  const m = monthOf(todayISO());
  const items = commissionItems(`${m}-01`, `${m}-31`);
  view.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Profissionais ativas</small><strong>${activePros().length}</strong></div>
      <div class="stat"><small>Atendimentos (mês)</small><strong>${S.appts.filter((a) => a.status === "concluido" && monthOf(a.date) === m).length}</strong></div>
      <div class="stat"><small>Comissões geradas (mês)</small><strong>${money(sum(items, (x) => x.value))}</strong></div>
    </div>
    <div class="toolbar">${searchHTML("pros", "Buscar profissional, função ou telefone…", "[data-row]")}</div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Profissional</th><th>Função</th><th>Telefone</th><th class="num">Comissão serviços</th><th class="num">Comissão produtos</th><th class="num">Comissão (mês)</th><th>Situação</th><th></th></tr></thead>
      <tbody>${S.pros.map((p) => `<tr data-row data-search="${p.active ? "ativa" : "inativa"}">
        <td>${avatarHTML(p)}<b>${esc(p.name)}</b></td>
        <td>${esc(p.role) || '<span class="muted">—</span>'}</td>
        <td class="muted">${esc(p.phone) || "—"}</td>
        <td class="num">${Number(p.commission) || 0}%</td>
        <td class="num">${Number(p.productCommission) || 0}%</td>
        <td class="num">${money(sum(items.filter((x) => x.proId === p.id), (x) => x.value))}</td>
        <td><span class="pill ${p.active ? "pill-green" : "pill-gray"}">${p.active ? "Ativa" : "Inativa"}</span></td>
        <td class="actions"><button class="btn btn-light btn-sm" data-edit="${p.id}">Editar</button></td>
      </tr>`).join("")}</tbody></table></div>
    <p class="muted" style="margin-top:.8rem">Profissionais inativas não aparecem na agenda, mas o histórico é mantido. A comissão de um serviço específico pode ser definida em <a class="link" href="#servicos">Serviços</a>.</p>`;
  $("tbody", view).addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openPro(proById(b.dataset.edit)); });
}

function openPro(p = {}) {
  const editing = !!p.id;
  openForm({
    title: editing ? `Editar ${p.name}` : "Nova profissional",
    values: { photo: p.photo, name: p.name, role: p.role, phone: p.phone, email: p.email, cpf: p.cpf, commission: p.commission ?? 0, productCommission: p.productCommission ?? 0, active: p.active === false ? "0" : "1", pix: p.pix },
    fields: [
      { name: "photo", label: "Foto da profissional", type: "photo", fallback: () => esc(initials(p.name || "?")) },
      { name: "name", label: "Nome", required: true },
      { name: "role", label: "Função", list: () => ["Cabeleireira", "Cabeleireiro", "Colorista", "Manicure", "Esteticista", "Maquiadora", "Designer de sobrancelhas", "Barbeiro", "Recepcionista"] },
      { name: "phone", label: "Telefone", type: "tel" },
      { name: "email", label: "E-mail", type: "email" },
      { name: "cpf", label: "CPF" },
      { name: "pix", label: "Chave Pix (para pagar comissão)" },
      { name: "commission", label: "Comissão em serviços (%)", type: "number", min: 0, max: 100, step: "0.5" },
      { name: "productCommission", label: "Comissão em produtos (%)", type: "number", min: 0, max: 100, step: "0.5" },
      { name: "active", label: "Situação", type: "select", options: [{ value: "1", label: "Ativa (aparece na agenda)" }, { value: "0", label: "Inativa" }] },
    ],
    onSave(v) {
      const data = { ...v, commission: Number(v.commission) || 0, productCommission: Number(v.productCommission) || 0, active: v.active === "1" };
      if (editing) Object.assign(proById(p.id), data); else S.pros.push({ id: uid(), ...data });
      persist(); render(); toast("Profissional salva 🌿");
    },
    onDelete: editing ? () => {
      if (S.appts.some((a) => a.proId === p.id) || S.comandas.some((c) => c.items.some((i) => i.proId === p.id))) {
        if (!confirm(`${p.name} tem histórico. Marcar como inativa em vez de excluir?`)) return false;
        proById(p.id).active = false;
      } else {
        if (!confirm(`Excluir ${p.name}?`)) return false;
        S.pros = S.pros.filter((x) => x.id !== p.id);
      }
      persist(); render();
    } : null,
  });
}

// ---------------- Serviços ----------------
function renderServices(view) {
  topAction(`<button class="btn">${plusIcon}<span>Novo serviço</span></button>`, () => openService());
  const cats = [...new Set(S.services.map((s) => s.cat || "Outros"))];
  view.innerHTML = (S.services.length ? `<div class="toolbar">${searchHTML("servicos", "Buscar serviço, categoria ou preço…", "[data-row]")}<span class="muted">${S.services.length} serviços</span></div>` : "") + cats.map((cat, idx) => `
    <div data-search-group>
    <div class="section-title" style="margin-top:${idx ? "1.6rem" : 0}"><h2>${esc(cat)}</h2></div>
    <div class="card table-wrap"><table>
      <thead><tr><th>Serviço</th><th class="num">Duração</th><th class="num">Preço</th><th class="num">Comissão</th><th>Consome do estoque</th><th></th></tr></thead>
      <tbody>${S.services.filter((s) => (s.cat || "Outros") === cat).map((s) => `
        <tr data-row data-search="${esc(s.cat)}"><td>${thumbHTML(s, scissorsIcon)}<b>${esc(s.name)}</b></td><td class="num">${fmtDur(Number(s.dur))}</td><td class="num">${money(s.price)}</td>
        <td class="num">${s.commission !== "" && s.commission !== undefined ? `${s.commission}%` : '<span class="muted">padrão</span>'}</td>
        <td class="muted" style="white-space:normal">${(s.consumes || []).map((u) => { const p = productById(u.productId); return p ? `${num(u.amount)} ${esc(p.measure || "")} ${esc(p.name)}` : ""; }).filter(Boolean).join(", ") || "—"}</td>
        <td class="actions"><button class="btn btn-light btn-sm" data-edit="${s.id}">Editar</button></td></tr>`).join("")}
      </tbody></table></div></div>`).join("") || emptyHTML("✂️", "Nenhum serviço cadastrado.");
  view.addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openService(serviceById(b.dataset.edit)); });
}

function openService(s = {}) {
  const editing = !!s.id;
  const prodOpts = () => S.products.map((p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.measure || "un")})</option>`).join("");
  openForm({
    title: editing ? "Editar serviço" : "Novo serviço",
    wide: true,
    values: { photo: s.photo, name: s.name, cat: s.cat, dur: s.dur || 60, price: s.price ?? "", commission: s.commission ?? "", consumes: s.consumes || [] },
    fields: [
      { name: "photo", label: "Foto do serviço (ex.: um trabalho feito)", type: "photo", round: false, fallback: () => scissorsIcon },
      { name: "name", label: "Nome do serviço", required: true, full: true },
      { name: "cat", label: "Categoria", list: () => [...new Set(S.services.map((x) => x.cat).filter(Boolean))] },
      { name: "dur", label: "Duração", type: "select", options: DUR_OPTS },
      { name: "price", label: "Preço (R$)", type: "number", step: "0.01", min: 0, required: true },
      { name: "commission", label: "Comissão específica (%)", type: "number", min: 0, max: 100, step: "0.5", hint: "Vazio = usa a % da profissional" },
      {
        name: "consumes", label: "Produtos consumidos por atendimento (estoque fracionado)", type: "rows", full: true,
        hint: S.products.length ? "Ex.: 30 ml de shampoo. Baixa automaticamente ao fechar a comanda." : "Cadastre produtos no Estoque para usar este recurso.",
        rowHTML: (r) => `<div class="row-item"><select>${prodOpts().replace(`value="${r.productId}"`, `value="${r.productId}" selected`)}</select>
          <input type="number" min="0" step="0.1" placeholder="Quantidade" value="${r.amount ?? ""}" /><button type="button" class="icon-btn sm" data-delrow>×</button></div>`,
        readRow: (row) => { const productId = $("select", row).value, amount = Number($("input", row).value); return productId && amount > 0 ? { productId, amount } : null; },
      },
    ],
    onSave(v) {
      const data = { photo: v.photo, name: v.name, cat: v.cat || "Outros", dur: Number(v.dur), price: Number(v.price), commission: v.commission === "" ? "" : Number(v.commission), consumes: v.consumes };
      if (editing) Object.assign(serviceById(s.id), data); else S.services.push({ id: uid(), ...data });
      persist(); render(); toast("Serviço salvo 🌿");
    },
    onDelete: editing ? () => {
      if (!confirm(`Excluir o serviço "${s.name}"? O histórico mantém o nome.`)) return false;
      S.services = S.services.filter((x) => x.id !== s.id);
      persist(); render();
    } : null,
  });
}

// ---------------- Usuários ----------------
function renderUsers(view) {
  topAction(`<button class="btn">${plusIcon}<span>Novo usuário</span></button>`, () => openUser());
  const users = window.Auth.users();
  const me = currentUser();
  view.innerHTML = `
    <p class="muted" style="margin-bottom:1rem">Cada pessoa entra com o próprio e-mail e senha. O perfil define o que ela pode ver:</p>
    <div class="grid-3" style="margin-bottom:1rem">
      <div class="card card-pad role-card"><b>👑 Administração</b><p class="muted">Acesso total, inclusive financeiro, relatórios e configurações.</p></div>
      <div class="card card-pad role-card"><b>🛎 Recepção</b><p class="muted">Agenda, clientes, comandas, caixa, lembretes, pacotes e estoque.</p></div>
      <div class="card card-pad role-card"><b>✂️ Profissional</b><p class="muted">Só a própria agenda e as próprias comissões.</p></div>
    </div>
    ${users.length > 3 ? `<div class="toolbar">${searchHTML("users", "Buscar usuário…", "[data-row]")}</div>` : ""}
    <div class="card table-wrap"><table>
      <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Profissional vinculada</th><th></th></tr></thead>
      <tbody>${users.map((u) => `<tr data-row data-search="${esc(ROLES[u.role]?.label || "")}">
        <td>${avatarHTML(u)}<b>${esc(u.name || "—")}</b>${u.id === me.id ? ' <span class="pill pill-green">você</span>' : ""}</td>
        <td class="muted">${esc(u.email)}</td>
        <td><span class="pill ${u.role === "admin" ? "pill-green" : u.role === "recepcao" ? "pill-blue" : "pill-amber"}">${ROLES[u.role]?.label || u.role}</span></td>
        <td>${u.proId ? esc(proName(u.proId)) : '<span class="muted">—</span>'}</td>
        <td class="actions"><button class="btn btn-light btn-sm" data-edit="${u.id}">Editar</button></td>
      </tr>`).join("")}</tbody></table></div>`;
  view.addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openUser(users.find((u) => u.id === b.dataset.edit)); });
}

function openUser(u = {}) {
  const editing = !!u.id;
  openForm({
    title: editing ? "Editar usuário" : "Novo usuário",
    values: { photo: u.photo, name: u.name, email: u.email, role: u.role || "recepcao", proId: u.proId || "" },
    fields: [
      { name: "photo", label: "Foto do usuário", type: "photo", fallback: () => esc(initials(u.name || u.email || "?")) },
      { name: "name", label: "Nome", required: true },
      { name: "email", label: "E-mail (login)", type: "email", required: true },
      { name: "role", label: "Perfil", type: "select", options: Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label })) },
      { name: "proId", label: "Profissional vinculada", type: "select", options: () => [{ value: "", label: "—" }, ...S.pros.map((p) => ({ value: p.id, label: p.name }))], hidden: (u.role || "recepcao") !== "profissional", hint: "Ela verá só a própria agenda e comissões" },
      { name: "password", label: editing ? "Nova senha (opcional)" : "Senha", type: "password", required: !editing, hint: "Mínimo 6 caracteres" },
    ],
    onChange(name, v) { if (name === "role") showField("proId", v.role === "profissional"); },
    onSave(v) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { markError("email"); toast("E-mail inválido"); return false; }
      if (v.password && v.password.length < 6) { markError("password"); toast("Senha muito curta"); return false; }
      if (v.role === "profissional" && !v.proId) { markError("proId"); toast("Vincule a profissional"); return false; }
      window.Auth.saveUser({ id: u.id, photo: v.photo, name: v.name, email: v.email, role: v.role, proId: v.role === "profissional" ? v.proId : "", password: v.password })
        .then((err) => { if (err) return toast(err); closeModal(); render(); toast("Usuário salvo 🔒"); });
      return false;
    },
    onDelete: editing ? () => {
      if (u.id === currentUser().id) { toast("Você não pode excluir seu próprio usuário"); return false; }
      if (!confirm(`Excluir o acesso de ${u.name || u.email}?`)) return false;
      Promise.resolve(window.Auth.removeUser(u.id)).then((err) => {
        if (err) return toast(err);
        closeModal(); render(); toast("Acesso removido");
      });
      return false;
    } : null,
  });
}

// ---------------- Configurações ----------------
function renderConfig(view) {
  const st = S.settings;
  const me = currentUser();
  const sub = window.Cloud?.enabled ? null : S.subscription;
  view.innerHTML = `
    ${window.Cloud?.enabled && isAdmin() ? cloudSubHTML() : ""}
    ${sub && isAdmin() ? `<div class="card card-pad sub-card">
      <div><small class="muted">Sua assinatura</small><h3>${esc(sub.planName || "")} · ${money(sub.price)}/${esc(sub.cycle || "")}</h3>
        <p class="muted">Desde ${fmtDate(String(sub.startedAt).slice(0, 10))} · próxima cobrança ${fmtDate(String(sub.nextBilling).slice(0, 10))}
        ${sub.payment?.method ? ` · ${{ cartao: `Cartão ${sub.payment.cardType === "debito" ? "de débito" : "de crédito"}${sub.payment.brand ? " " + esc(sub.payment.brand) : ""}${sub.payment.installments > 1 ? ` em ${sub.payment.installments}x` : ""}`, pix: "Pix", boleto: "Boleto" }[sub.payment.method]}` : ""}</p>
        ${sub.noRefund ? `<p class="sub-norefund">⚠️ Plano anual sem reembolso em caso de desistência (aceito em ${fmtDate(String(sub.agreedNoRefundAt || sub.startedAt).slice(0, 10))}).</p>` : ""}</div>
      <span class="pill ${sub.status === "teste" ? "pill-amber" : "pill-green"}">${sub.status === "teste" ? "🧪 Modo de teste" : "Ativa"}</span>
    </div>` : ""}
    <div class="grid-2">
      <div class="card card-pad">
        <h3>Dados do salão</h3>
        <div class="modal-body" style="padding:0">
          <div class="field full"><label>Nome do salão</label><input id="cfName" value="${esc(st.salonName)}" /></div>
          <div class="field full"><label>Tela ao entrar no sistema</label><select id="cfStart"><option value="agenda" ${st.startView !== "hoje" ? "selected" : ""}>Agenda (grade de horários)</option><option value="hoje" ${st.startView === "hoje" ? "selected" : ""}>Hoje (resumo do dia)</option></select></div>
          <div class="field"><label>Abre às</label><input type="time" id="cfOpen" value="${st.open}" step="900" /></div>
          <div class="field"><label>Fecha às</label><input type="time" id="cfClose" value="${st.close}" step="900" /></div>
          <div class="field full"><label>Dias em que o salão fica fechado</label>
            <div class="days-pick">${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d, i) => `<label><input type="checkbox" data-closed="${i}" ${(st.closedDays || []).includes(i) ? "checked" : ""}/><span>${d}</span></label>`).join("")}</div>
            <span class="hint">O encaixe pula esses dias e a agenda mostra um aviso.</span></div>
          <div class="field full"><label>Comemorar comandas a partir de (R$)</label><input type="number" id="cfBig" min="0" step="10" value="${st.bigTicket ?? 300}" /><span class="hint">0 = não comemorar. Metas batidas sempre são comemoradas. 🌸</span></div>
          <div class="field full"><label>Intervalo da grade da agenda</label>
            <select id="cfStep">${[15, 30, 60].map((m) => `<option value="${m}" ${Number(st.step) === m ? "selected" : ""}>${m} minutos</option>`).join("")}</select></div>
        </div>
      </div>


      <div class="card card-pad">
        <h3>Taxas de cartão e comissão</h3>
        <div class="modal-body" style="padding:0">
          <div class="field"><label>Taxa débito (%)</label><input type="number" id="cfFeeD" min="0" step="0.01" value="${st.fees["Cartão de débito"]}" /></div>
          <div class="field"><label>Taxa crédito (%)</label><input type="number" id="cfFeeC" min="0" step="0.01" value="${st.fees["Cartão de crédito"]}" /></div>
          <div class="field full"><label class="check"><input type="checkbox" id="cfAfterFee" ${st.commissionAfterFees ? "checked" : ""}/> Descontar taxa do cartão antes de calcular a comissão</label></div>
        </div>
      </div>

      <div class="card card-pad">
        <h3>Mensagens do WhatsApp</h3>
        <div id="cfWa" style="margin-bottom:.8rem"></div>
        <p class="hint" style="margin-bottom:.6rem">Variáveis: {nome} {data} {hora} {servico} {profissional} {salao}</p>
        <div class="field"><label>Lembrete / confirmação</label><textarea id="cfTplR" rows="3">${esc(st.templates.reminder)}</textarea></div>
        <div class="field" style="margin-top:.6rem"><label>Aniversário</label><textarea id="cfTplB" rows="2">${esc(st.templates.birthday)}</textarea></div>
        <div class="field" style="margin-top:.6rem"><label>Cliente afastada</label><textarea id="cfTplI" rows="2">${esc(st.templates.inactive)}</textarea></div>
      </div>
    </div>
    <button class="btn btn-big" id="cfSave" style="margin-top:1rem;max-width:280px">Salvar configurações</button>

    <div class="grid-2" style="margin-top:1.4rem">
      <div class="card card-pad">
        <h3>Meu acesso</h3>
        <div class="modal-body" style="padding:0">
          <div class="field"><label>Seu nome</label><input id="acName" value="${esc(me.name || "")}" /></div>
          <div class="field"><label>E-mail</label><input type="email" id="acEmail" value="${esc(me.email || "")}" /></div>
          <div class="field"><label>Nova senha</label><input type="password" id="acPass" placeholder="Deixe vazio para manter" autocomplete="new-password" /></div>
          <div class="field"><label>Confirmar nova senha</label><input type="password" id="acPass2" autocomplete="new-password" /></div>
          <div class="field full"><label>Senha atual *</label><input type="password" id="acCurrent" autocomplete="current-password" /></div>
        </div>
        <div style="display:flex;gap:.6rem;margin-top:1rem;flex-wrap:wrap">
          <button class="btn" id="acSave">Salvar acesso</button>
          <button class="btn btn-light" id="acLogout">Sair do sistema</button>
        </div>
      </div>

      <div class="card card-pad">
        <h3>Aparência e app</h3>
        <div class="modal-body" style="padding:0">
          <div class="field full"><label>Tema deste aparelho</label>
            <div class="status-pick" id="cfTheme"><button type="button" data-theme-set="light" class="${document.documentElement.dataset.theme === "dark" ? "" : "active"}">☀️ Claro</button><button type="button" data-theme-set="dark" class="${document.documentElement.dataset.theme === "dark" ? "active" : ""}">🌙 Escuro</button></div>
            <span class="hint">Também dá para trocar pelo botão de lua no topo da tela.</span></div>
          <div class="field full"><label>Instalar como aplicativo</label>
            <button type="button" class="btn btn-light" id="cfInstall" style="align-self:flex-start">📲 Instalar o LUMA neste aparelho</button>
            <span class="hint">Cria um ícone na tela inicial do celular ou do computador. Depois de instalado, abre mesmo sem internet.</span></div>
        </div>
      </div>

      <div class="card card-pad">
        <h3>Backup dos dados</h3>
        <p class="muted" style="margin-bottom:.8rem">O backup é <b>automático</b>. Para ter uma cópia fora do aparelho, escolha uma pasta (de preferência a do Google Drive ou OneDrive).</p>
        <div id="autoBackup" class="auto-backup"><p class="muted">Carregando…</p></div>
        <div style="display:flex;gap:.6rem;flex-wrap:wrap">
          <button class="btn" id="cfExport">⬇ Baixar backup</button>
          <label class="btn btn-light" style="cursor:pointer">⬆ Importar backup<input type="file" id="cfImport" accept="application/json,.json" hidden /></label>
        </div>
        <p class="muted" style="font-size:.78rem;margin-top:.8rem">${S.clients.length} clientes · ${S.appts.length} agendamentos · ${S.comandas.length} comandas · ${S.products.length} produtos · ${S.finance.length} lançamentos</p>
        <div style="border-top:1px solid var(--line);margin-top:1rem;padding-top:1rem">
          <h3 style="color:var(--red)">Zona de perigo</h3>
          <p class="muted" style="margin-bottom:.8rem">Apaga agenda, clientes, comandas, estoque e financeiro. Os usuários continuam.</p>
          <button class="btn btn-danger" id="cfReset">Apagar todos os dados</button>
        </div>
      </div>
    </div>`;

  $("#cfSave").addEventListener("click", () => {
    const open = $("#cfOpen").value, close = $("#cfClose").value;
    if (!open || !close || toMin(close) <= toMin(open)) return toast("O horário de fechamento deve ser depois da abertura");
    Object.assign(st, {
      salonName: $("#cfName").value.trim() || "Meu Salão", startView: $("#cfStart").value, open, close, step: Number($("#cfStep").value),
      closedDays: $$("[data-closed]").filter((c) => c.checked).map((c) => Number(c.dataset.closed)),
      bigTicket: Number($("#cfBig").value) || 0,
      fees: { "Cartão de débito": Number($("#cfFeeD").value) || 0, "Cartão de crédito": Number($("#cfFeeC").value) || 0 },
      commissionAfterFees: $("#cfAfterFee").checked,
      templates: { reminder: $("#cfTplR").value, birthday: $("#cfTplB").value, inactive: $("#cfTplI").value },
    });
    persist(); toast("Configurações salvas 🌿");
  });
  $("#cfTheme").addEventListener("click", (e) => {
    const b = e.target.closest("[data-theme-set]"); if (!b) return;
    if ((document.documentElement.dataset.theme === "dark") !== (b.dataset.themeSet === "dark")) $("#themeBtn").click();
    $$("#cfTheme button").forEach((x) => x.classList.toggle("active", x === b));
  });
  $("#cfInstall").addEventListener("click", () => window.installNow?.());
  $("#cfWa").innerHTML = waStatusHTML();
  $("#cfWa").addEventListener("click", (e) => { if (e.target.closest("[data-wa-setup]")) openWhatsappSetup(); });
  $("#acLogout").addEventListener("click", () => window.Auth.logout());
  $("#acSave").addEventListener("click", async () => {
    const email = $("#acEmail").value.trim(), pass = $("#acPass").value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast("Digite um e-mail válido");
    if (pass && pass.length < 6) return toast("A nova senha precisa ter pelo menos 6 caracteres");
    if (pass !== $("#acPass2").value) return toast("As senhas novas não conferem");
    if (!$("#acCurrent").value) return toast("Digite a senha atual para confirmar");
    const err = await window.Auth.changeCredentials({ current: $("#acCurrent").value, email, name: $("#acName").value.trim(), password: pass });
    if (err) return toast(err);
    render(); toast("Acesso atualizado 🔒");
  });
  $("#cfExport").addEventListener("click", downloadBackup);
  $("#cfImport").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = parseBackup(await file.text());
      if (!confirm("Importar este backup vai substituir todos os dados atuais. Continuar?")) return;
      const keepToken = S.settings.whatsapp?.token;
      S = migrate(data);
      if (keepToken && S.settings.whatsapp && !S.settings.whatsapp.token) S.settings.whatsapp.token = keepToken;
      persist(); render(); toast("Backup importado ✅");
    } catch (err) { toast("Arquivo de backup inválido"); }
  });
  $("#cfReset").addEventListener("click", () => {
    if (!confirm("Tem certeza? Isso apaga TODOS os dados do salão.")) return;
    if (prompt("Digite APAGAR para confirmar") !== "APAGAR") return;
    S = defaultState();
    persist(); render(); toast("Dados apagados");
  });
}

// ---------------- Assinatura de verdade (Mercado Pago, pela nuvem) ----------------
const SUB_STATUS = { authorized: ["Ativa", "pill-green"], pending: ["Aguardando pagamento", "pill-amber"], paused: ["Pausada", "pill-amber"], cancelled: ["Cancelada", "pill-red"] };
function cloudSubHTML() {
  const s = Cloud.subscription;
  const st = SUB_STATUS[s?.status] || ["Sem assinatura", "pill-gray"];
  const plan = s?.plan === "anual" ? "Plano anual · R$ 1.920/ano" : s?.plan === "mensal" ? "Plano mensal · R$ 199,99/mês" : "Nenhum plano";
  const d = (x) => (x ? fmtDate(String(x).slice(0, 10)) : "—");
  return `<div class="card card-pad sub-card" id="cloudSub">
    <div><small class="muted">Sua assinatura (Mercado Pago)</small><h3>${plan}</h3>
      <p class="muted">${s?.status === "authorized" ? `Próxima cobrança em ${d(s.next_payment_date)}` : s?.paid_until && new Date(s.paid_until) > new Date() ? `Acesso garantido até ${d(s.paid_until)}` : "O pagamento e o cartão ficam no Mercado Pago."}</p>
      ${s?.plan === "anual" ? `<p class="sub-norefund">⚠️ Plano anual sem reembolso em caso de desistência no meio do período.</p>` : ""}
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.7rem">
        <button type="button" class="btn btn-light btn-sm" data-sub="verificar">↻ Verificar pagamento</button>
        ${s?.status === "authorized" ? `<button type="button" class="btn btn-danger btn-sm" data-sub="cancelar">Cancelar assinatura</button>` : ""}
      </div></div>
    <span class="pill ${st[1]}">${st[0]}</span>
  </div>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("#cloudSub [data-sub]");
  if (!b) return;
  if (b.dataset.sub === "cancelar") {
    const anual = Cloud.subscription?.plan === "anual";
    const msg = anual
      ? "Cancelar a assinatura anual?\n\nNão haverá reembolso do valor pago. O acesso continua até o fim do período já pago."
      : "Cancelar a assinatura mensal?\n\nAs próximas cobranças param. O acesso continua até o fim do mês já pago.";
    if (!confirm(msg)) return;
  }
  b.disabled = true;
  try {
    if (b.dataset.sub === "cancelar") await Cloud.invoke("assinatura", { action: "cancelar" }).then(() => Cloud.refreshSubscription());
    else await Cloud.refreshSubscription();
    render();
    toast(b.dataset.sub === "cancelar" ? "Assinatura cancelada" : "Assinatura atualizada", { noUndo: true });
  } catch (err) { toast(err.message, { noUndo: true }); b.disabled = false; }
});

VIEWS.profissionais = { title: "Profissionais", render: renderPros };
VIEWS.servicos = { title: "Serviços", render: renderServices };
VIEWS.usuarios = { title: "Usuários e permissões", render: renderUsers };
VIEWS.config = { title: "Configurações", render: renderConfig };
