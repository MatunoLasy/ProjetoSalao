/* =========================================================
   Modo demonstração (app.html?demo)
   Cria um salão de exemplo cheio de dados — guardado separado
   dos dados reais (outra chave no navegador, sem backup).
   ========================================================= */
(() => {
  if (!DEMO) return;

  function seedDemo() {
    let seed = 7;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const today = todayISO();

    const st = defaultState();
    st.settings.salonName = "Salão Demonstração";
    st.settings.closedDays = [0];
    st.onboard = { ...st.onboard, dismissed: true };
    st.pros = [
      ["Ana", "Cabeleireira · Colorista", 40], ["Bruna", "Cabeleireira", 40], ["Carla", "Manicure", 50],
      ["Diego", "Barbeiro", 45], ["Elisa", "Esteticista", 40], ["Fernanda", "Maquiadora · Sobrancelhas", 45],
    ].map(([name, role, commission]) => ({ id: uid(), name, role, phone: "", commission, productCommission: 10, active: true }));
    S = st;
    const P = Object.fromEntries(S.pros.map((p) => [p.name, p.id]));
    const svc = (n) => S.services.find((s) => s.name === n);
    const skills = {
      Ana: ["Coloração", "Mechas / Luzes", "Corte feminino", "Escova"], Bruna: ["Corte feminino", "Escova", "Hidratação", "Progressiva"],
      Carla: ["Manicure", "Pedicure", "Pé e mão", "Alongamento de unhas"], Diego: ["Corte masculino", "Corte masculino", "Escova"],
      Elisa: ["Limpeza de pele", "Depilação", "Limpeza de pele"], Fernanda: ["Design de sobrancelha", "Maquiagem", "Design de sobrancelha"],
    };
    // produtos
    [["Shampoo profissional 1L", "Cabelo", 6, 2, 42, 0, 1000, "ml"], ["Máscara de hidratação", "Cabelo", 4, 2, 55, 0, 500, "g"], ["Tinta 7.0", "Cabelo", 1, 3, 22, 0, 60, "g"],
     ["Óleo capilar", "Revenda", 12, 3, 20, 45, 1, "un"], ["Esmalte nude", "Unhas", 18, 5, 6, 15, 1, "un"], ["Removedor", "Unhas", 3, 2, 9, 0, 500, "ml"],
     ["Protetor térmico", "Revenda", 7, 2, 25, 59, 1, "un"], ["Lixa descartável (pct)", "Descartáveis", 9, 3, 12, 0, 1, "un"]]
      .forEach(([name, cat, qty, min, cost, price, content, measure]) => S.products.push({ id: uid(), name, cat, qty, min, cost, price, unit: "un", content, measure }));
    svc("Escova").consumes = [{ productId: S.products[0].id, amount: 30 }];
    svc("Hidratação").consumes = [{ productId: S.products[1].id, amount: 40 }];
    // clientes
    const names = ["Mariana Souza", "Júlia Ramos", "Fernanda Alves", "Paula Mendes", "Renata Lima", "Beatriz Costa", "Larissa Rocha", "Camila Duarte", "Sofia Martins", "Gabriela Nunes",
      "Aline Prado", "Patrícia Gomes", "Vanessa Teles", "Luana Freitas", "Débora Cruz", "Rafael Moura", "Thiago Lopes", "Bianca Reis", "Natália Pires", "Carolina Dias",
      "Helena Barros", "Isabela Farias", "Tatiane Melo", "Priscila Vaz", "Simone Araújo", "Lúcia Campos", "Bruno Sales", "Raquel Pinto", "Amanda Lira", "Cristina Neves"];
    names.forEach((name, i) => S.clients.push({ id: uid(), name, nick: i === 0 ? "Mari" : i === 1 ? "Ju" : "", showNick: i < 2, phone: `(11) 9${String(80000000 + i * 137731).slice(0, 4)}-${String(1000 + i * 271).slice(0, 4)}`,
      birth: `19${70 + (i * 7) % 30}-${String((i % 12) + 1).padStart(2, "0")}-${String((i * 3) % 27 + 1).padStart(2, "0")}`, tags: i % 7 === 0 ? "VIP" : "", credit: 0,
      createdAt: addDays(today, -60 + i), city: "São Paulo", uf: "SP" }));
    // aniversariante de hoje e Kash Back
    S.clients[4].birth = `1990-${today.slice(5)}`;
    S.cashback.pointsPerReal = 1;
    S.clients.slice(0, 12).forEach((c) => { S.cashback.members[c.id] = { joinedAt: addDays(today, -50), at: Date.now() }; });
    S.cashback.rewards = [["Design de sobrancelha", 200], ["Escova", 300], ["Hidratação", 450]].map(([n, points]) => ({ id: uid(), serviceId: svc(n).id, name: n, points, active: true }));
    S.packages.push({ id: uid(), name: "4 Escovas", serviceId: svc("Escova").id, sessions: 4, price: 200, validityDays: 90 });
    S.goals = { salon: 32000, pros: Object.fromEntries(S.pros.map((p) => [p.id, 5000])) };

    // histórico: comandas fechadas nos últimos 45 dias
    const close = typeof _closeComanda === "function" ? _closeComanda : closeComanda; // sem comemorações durante a criação
    const methods = ["Pix", "Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro"];
    for (let d = 45; d >= 1; d--) {
      const date = addDays(today, -d);
      if (S.settings.closedDays.includes(fromISO(date).getDay())) continue;
      const n = 5 + Math.floor(rnd() * 6);
      for (let k = 0; k < n; k++) {
        const pro = pick(S.pros), s = svc(pick(skills[pro.name])), cl = pick(S.clients);
        const time = toTime(9 * 60 + Math.floor(rnd() * 16) * 30);
        const appt = { id: uid(), date, time, dur: s.dur, proId: pro.id, client: cl.name, clientId: cl.id, phone: cl.phone, serviceId: s.id, serviceName: s.name, price: s.price, status: rnd() < 0.06 ? "faltou" : "agendado", createdAt: new Date().toISOString() };
        S.appts.push(appt);
        if (appt.status === "faltou") continue;
        const c = newComanda(cl.id);
        c.date = date; c.openedAt = fromISO(date).getTime() + toMin(time) * 60000;
        c.items.push({ id: uid(), kind: "servico", refId: s.id, name: s.name, proId: pro.id, proId2: "", qty: 1, unitPrice: s.price, discount: 0, apptId: appt.id });
        if (rnd() < 0.25) { const p = S.products[3 + Math.floor(rnd() * 2) * 3]; if (p.price) c.items.push({ id: uid(), kind: "produto", refId: p.id, name: p.name, proId: pro.id, proId2: "", qty: 1, unitPrice: p.price, discount: 0 }); }
        appt.comandaId = c.id;
        const total = comandaTotals(c).total;
        c.payments.push(rnd() < 0.05 ? { method: PAY_FIADO, value: total } : { method: pick(methods), value: total });
        S.products.forEach((p) => { if (p.qty < 2) p.qty += 6; }); // reposição para o exemplo não zerar
        close(c);
        c.closedAt = c.openedAt + s.dur * 60000;
        S.finance.forEach((f) => { if (f.comandaId === c.id) f.createdAt = c.closedAt; }); // não entra no caixa de hoje
      }
    }
    // agenda: hoje e próximos 6 dias
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    for (let d = 0; d <= 6; d++) {
      const date = addDays(today, d);
      if (S.settings.closedDays.includes(fromISO(date).getDay())) continue;
      S.pros.forEach((pro) => {
        let m = 9 * 60 + Math.floor(rnd() * 3) * 30;
        while (m < 18 * 60) {
          if (rnd() < 0.62) {
            const s = svc(pick(skills[pro.name])), cl = pick(S.clients);
            const time = toTime(m);
            const past = d === 0 && m + s.dur <= nowMin;
            const appt = { id: uid(), date, time, dur: s.dur, proId: pro.id, client: cl.name, clientId: cl.id, phone: cl.phone, serviceId: s.id, serviceName: s.name, price: s.price,
              status: d === 0 && !past ? (rnd() < 0.6 ? "confirmado" : "agendado") : d === 1 && rnd() < 0.4 ? "confirmado" : "agendado", createdAt: new Date().toISOString() };
            S.appts.push(appt);
            if (past) {
              const c = newComanda(cl.id);
              c.items.push({ id: uid(), kind: "servico", refId: s.id, name: s.name, proId: pro.id, proId2: "", qty: 1, unitPrice: s.price, discount: 0, apptId: appt.id });
              appt.comandaId = c.id;
              c.payments.push({ method: pick(methods), value: comandaTotals(c).total });
              close(c);
            }
            m += s.dur;
          } else m += 30;
          if (m >= 12 * 60 && m < 13 * 60 && rnd() < 0.5) { S.appts.push({ id: uid(), type: "block", proId: pro.id, date, time: "12:00", dur: 60, reason: "Almoço", status: "agendado", client: "", serviceName: "", price: 0 }); m = 13 * 60; }
        }
      });
    }
    // contas do mês
    const m0 = monthOf(today);
    [["Aluguel", 3500, "Aluguel", 5], ["Água / Luz / Internet", 820, "Água / Luz / Internet", 10], ["Reposição de produtos", 1450, "Produtos", 15]].forEach(([desc, value, cat, day]) => {
      const due = `${m0}-${String(day).padStart(2, "0")}`;
      addFinance({ type: "out", date: due, due, desc, cat, method: "Pix", value, paid: due <= today, paidAt: due <= today ? due : null, createdAt: fromISO(due).getTime() + 10 * 3600000 });
    });
    addFinance({ type: "out", date: addDays(today, 8), due: addDays(today, 8), desc: "Marketing Instagram", cat: "Marketing", method: "Cartão de crédito", value: 300, paid: false });
    // caixa aberto, lista de espera, pacote vendido
    S.cash.push({ id: uid(), openedAt: fromISO(today).getTime() + 8.5 * 3600000, openValue: 150, moves: [], user: "Visitante" });
    S.waitlist.push({ id: uid(), createdAt: new Date().toISOString(), client: "Helena Barros", phone: S.clients[20].phone, serviceId: svc("Coloração").id, proId: P.Ana, date: "", period: "Manhã", notes: "Prefere sábado" });
    S.waitlist.push({ id: uid(), createdAt: new Date().toISOString(), client: "Simone Araújo", phone: S.clients[24].phone, serviceId: svc("Manicure").id, proId: "", date: addDays(today, 1), period: "Tarde", notes: "" });
    S.clientPackages.push({ id: uid(), clientId: S.clients[1].id, packageId: S.packages[0].id, name: "4 Escovas", serviceId: svc("Escova").id, total: 4, used: 1, price: 200, soldAt: addDays(today, -12), expires: addDays(today, 78), comandaId: "" });
    S.demoSeeded = true;
    S.demoAt = Date.now();
  }

  if (!S.demoSeeded) {
    seedDemo();
    persist();
    UNDO.length = 0; // a criação do exemplo não entra no "Desfazer"
  }

  // faixa da demonstração
  const bar = document.createElement("div");
  bar.className = "demo-bar";
  bar.innerHTML = `<span>🧪 <b>Demonstração do LUMA</b> · salão de exemplo com dados fictícios. Fique à vontade para testar tudo!</span>
    <span class="demo-actions"><button type="button" id="demoReset">↺ Recomeçar</button><a href="assinar.html?plano=anual" class="demo-cta">Assinar o LUMA</a><a href="index.html">Voltar ao site</a></span>`;
  document.querySelector(".main").prepend(bar);
  bar.querySelector("#demoReset").addEventListener("click", () => {
    if (!confirm("Recomeçar a demonstração com os dados de exemplo originais?")) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignora */ }
    location.reload();
  });
})();
