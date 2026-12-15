/* =========================================================
   Dados na nuvem (Supabase)
   ---------------------------------------------------------
   - Os dados do salão ficam no Supabase e também numa cópia neste
     aparelho (para abrir rápido e funcionar sem internet).
   - Cada alteração é enviada em ~1 segundo. Se outro aparelho salvou
     antes, as duas versões são juntadas item por item (cliente,
     agendamento, comanda…) sem perder o que cada um fez.
   - Outros aparelhos recebem a mudança na hora (tempo real).
   ========================================================= */
const Cloud = (() => {
  const cfg = window.LUMA_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseKey && window.supabase?.createClient) && !DEMO;
  const sb = enabled ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, storageKey: "luma_sb_auth", detectSessionInUrl: true } }) : null;
  const META_KEY = "luma_cloud_meta";

  let salonId = null, version = 0, base = "", member = null, members = [], subscription = null;
  let timer = null, pushing = false, again = false, channel = null, poll = null, status = "ok";

  // ---------- guarda a "base" (última versão igual à da nuvem) no IndexedDB ----------
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open("luma_cloud", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  async function kvGet(k) { try { const d = await idb(); return await new Promise((res) => { const q = d.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); } catch (e) { return undefined; } }
  async function kvSet(k, v) { try { const d = await idb(); d.transaction("kv", "readwrite").objectStore("kv").put(v, k); } catch (e) { /* sem IndexedDB */ } }
  const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (e) { return {}; } };
  const writeMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify({ salonId, userId: member?.id, version, dirty: isDirty() })); } catch (e) { /* ignora */ } };

  // ---------- o que vai para a nuvem (o token do WhatsApp fica só no aparelho) ----------
  function cloudCopy(state) {
    const c = JSON.parse(JSON.stringify(state));
    if (c.settings?.whatsapp) c.settings.whatsapp.token = "";
    delete c.subscription; // a assinatura de verdade vem do servidor
    return c;
  }
  const snapshot = () => JSON.stringify(cloudCopy(S));
  const isDirty = () => !!base && snapshot() !== base;

  // ---------- junta duas versões (base → local e base → nuvem) ----------
  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const byId = (a) => Array.isArray(a) && a.every((x) => isObj(x) && x.id != null);
  function merge3(b, l, r) {
    if (same(l, b)) return r;
    if (same(r, b) || same(l, r)) return l;
    if (byId(l) && byId(r)) {
      const B = new Map((byId(b) ? b : []).map((x) => [x.id, x]));
      const L = new Map(l.map((x) => [x.id, x]));
      const R = new Map(r.map((x) => [x.id, x]));
      const out = [];
      r.forEach((x) => {
        if (L.has(x.id)) out.push(merge3(B.get(x.id), L.get(x.id), x));
        else if (!(B.has(x.id) && same(B.get(x.id), x))) out.push(x); // apagado aqui, mas alterado lá: mantém
      });
      l.forEach((x) => {
        if (R.has(x.id)) return;
        if (!B.has(x.id) || !same(B.get(x.id), x)) out.push(x); // novo aqui (ou alterado aqui e apagado lá)
      });
      return out;
    }
    if (isObj(l) && isObj(r)) {
      const bb = isObj(b) ? b : {};
      const out = {};
      new Set([...Object.keys(r), ...Object.keys(l)]).forEach((k) => {
        const inL = k in l, inR = k in r, inB = k in bb;
        if (inL && inR) out[k] = merge3(bb[k], l[k], r[k]);
        else if (inL) { if (!inB || !same(l[k], bb[k])) out[k] = l[k]; }
        else if (!inB || !same(r[k], bb[k])) out[k] = r[k];
      });
      return out;
    }
    return l;
  }
  function mergeStates(b, l, r) {
    const m = merge3(b, l, r);
    if (m.seq || l.seq || r.seq) m.seq = { ...(m.seq || {}), comanda: Math.max(l.seq?.comanda || 0, r.seq?.comanda || 0) };
    return m;
  }

  // ---------- aplica dados vindos da nuvem ----------
  function apply(data, { silent } = {}) {
    const token = S.settings?.whatsapp?.token;
    const sub = S.subscription;
    S = migrate(JSON.parse(JSON.stringify(data)));
    if (token && S.settings?.whatsapp) S.settings.whatsapp.token = token;
    if (sub) S.subscription = sub;
    lastSaved = JSON.stringify(S);
    UNDO.length = 0; // "desfazer" não volta mudanças feitas em outro aparelho
    try { localStorage.setItem(STORAGE_KEY, lastSaved); } catch (e) { /* ignora */ }
    if (!silent) safeRender();
  }
  // não atrapalha quem está digitando
  let renderLater = false;
  function safeRender() {
    if (document.body.classList.contains("locked")) return;
    updateChrome?.();
    const el = document.activeElement;
    if (el && $("#view")?.contains(el) && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) { renderLater = true; return; }
    render();
  }
  document.addEventListener("focusout", () => { if (renderLater) setTimeout(() => { const el = document.activeElement; if (!el || !$("#view")?.contains(el) || !/INPUT|TEXTAREA|SELECT/.test(el.tagName)) { renderLater = false; render(); } }, 50); });

  // ---------- indicador "Salvo na nuvem" ----------
  function setStatus(s) {
    status = s;
    let el = document.getElementById("syncPill");
    if (!el) {
      el = document.createElement("span");
      el.id = "syncPill"; el.className = "sync-pill";
      document.querySelector(".topbar")?.insertBefore(el, document.getElementById("themeBtn"));
    }
    const t = { ok: ["☁️", "Salvo na nuvem"], saving: ["⏳", "Salvando…"], offline: ["📴", "Sem internet · salvo no aparelho"], error: ["⚠️", "Erro ao salvar · tentando de novo"] }[s];
    el.dataset.s = s; el.title = t[1]; el.innerHTML = `<span aria-hidden="true">${t[0]}</span><small>${t[1]}</small>`;
  }

  // ---------- envio ----------
  function schedule(delay = 1000) {
    if (!salonId) return;
    clearTimeout(timer);
    if (isDirty()) setStatus("saving");
    writeMeta();
    timer = setTimeout(push, delay);
  }
  async function push() {
    if (!salonId) return;
    if (pushing) { again = true; return; }
    const snap = snapshot();
    if (snap === base) { setStatus("ok"); writeMeta(); return; }
    pushing = true;
    setStatus("saving");
    try {
      const { data: v, error } = await sb.rpc("save_salon", { p_id: salonId, p_data: JSON.parse(snap), p_version: version });
      if (error) throw error;
      if (v === -1) await pull(true); // outro aparelho salvou antes: junta e tenta de novo
      else { version = v; base = snap; kvSet("base:" + salonId, base); setStatus(isDirty() ? "saving" : "ok"); }
      writeMeta();
    } catch (e) {
      console.warn("LUMA nuvem:", e);
      setStatus(navigator.onLine === false || /fetch|network|Failed/i.test(e?.message || "") ? "offline" : "error");
      clearTimeout(timer); timer = setTimeout(push, 15000);
    } finally {
      pushing = false;
      if (again || (isDirty() && status === "saving")) { again = false; schedule(300); }
    }
  }
  addEventListener("online", () => schedule(200));
  // envia o que falta antes de fechar a aba
  addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && isDirty()) push(); else if (document.visibilityState === "visible") pull(); });

  // ---------- recebimento ----------
  async function pull(force = false) {
    if (!salonId) return;
    const { data, error } = await sb.from("salons").select("data, version").eq("id", salonId).single();
    if (error || !data) return;
    if (!force && data.version <= version) return;
    const remote = migrate(JSON.parse(JSON.stringify(data.data || {})));
    const remoteStr = JSON.stringify(cloudCopy(remote));
    if (isDirty()) {
      const merged = mergeStates(JSON.parse(base), JSON.parse(snapshot()), JSON.parse(remoteStr));
      version = data.version; base = remoteStr;
      apply(merged);
      schedule(200);
    } else {
      version = data.version; base = remoteStr;
      apply(remote);
      setStatus("ok");
    }
    kvSet("base:" + salonId, base);
    writeMeta();
  }

  function listen() {
    channel?.unsubscribe();
    channel = sb.channel("salon-" + salonId)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "salons", filter: `id=eq.${salonId}` }, (p) => {
        if ((p.new?.version || 0) > version) pull();
      })
      .subscribe();
    clearInterval(poll);
    poll = setInterval(() => { if (document.visibilityState === "visible") pull(); }, 60000); // segurança, se o tempo real cair
  }

  // ---------- início depois do login ----------
  const meaningful = (s) => (s.clients?.length || 0) + (s.appts?.length || 0) + (s.comandas?.length || 0) > 0;
  async function loadMembership() {
    const { data, error } = await sb.rpc("my_salon");
    if (error) throw error;
    return Array.isArray(data) ? data[0] : data;
  }
  async function loadMembers() {
    const { data } = await sb.from("salon_members").select("user_id, role, pro_id, name, email, photo").eq("salon_id", salonId).order("created_at");
    members = (data || []).map((m) => ({ id: m.user_id, role: m.role, proId: m.pro_id, name: m.name, email: m.email, photo: m.photo }));
    return members;
  }

  async function start(user) {
    let m = await loadMembership();
    if (!m) {
      // primeiro login de uma conta nova: cria o salão
      const meta = user.user_metadata || {};
      const { error } = await sb.rpc("create_salon", { p_salon_name: meta.salon_name || "", p_user_name: meta.name || "" });
      if (error) throw error;
      m = await loadMembership();
      if (!m) throw new Error("Não foi possível criar o salão.");
    }
    salonId = m.salon_id;
    member = { id: user.id, email: user.email, name: m.member_name || user.email, role: m.role, proId: m.pro_id || "", photo: m.photo || "" };
    subscription = m.plan ? { plan: m.plan, status: m.sub_status, next_payment_date: m.next_payment_date, paid_until: m.paid_until } : null;
    await loadMembers();

    const { data: row, error } = await sb.from("salons").select("data, version").eq("id", salonId).single();
    if (error) throw error;
    const meta = readMeta();
    const remote = row.data || {};
    const sameSalon = meta.salonId === salonId;
    const savedBase = sameSalon ? await kvGet("base:" + salonId) : undefined;

    if (sameSalon && meta.dirty && savedBase) {
      // havia alterações deste aparelho que não chegaram à nuvem
      version = row.version; base = savedBase;
      const remoteStr = JSON.stringify(cloudCopy(migrate(JSON.parse(JSON.stringify(remote)))));
      const merged = mergeStates(JSON.parse(savedBase), JSON.parse(snapshot()), JSON.parse(remoteStr));
      base = remoteStr;
      apply(merged, { silent: true });
    } else if (!Object.keys(remote).length) {
      // salão novo na nuvem
      version = row.version; base = "{}";
      const local = !meta.salonId && meaningful(S) && member.role === "admin"
        && confirm(`Encontramos dados salvos neste aparelho (${S.clients.length} clientes, ${S.appts.length} agendamentos). Levar esses dados para a nuvem do seu salão?`);
      if (local && (!S.settings.salonName || S.settings.salonName === "Meu Salão") && m.salon_name) {
        S.settings.salonName = m.salon_name; // mantém o nome informado na assinatura
      }
      if (!local) {
        const fresh = defaultState();
        fresh.pros = []; // cada salão cadastra a própria equipe
        fresh.settings.salonName = m.salon_name || "Meu Salão";
        apply(fresh, { silent: true });
      }
    } else {
      version = row.version;
      const r = migrate(JSON.parse(JSON.stringify(remote)));
      base = JSON.stringify(cloudCopy(r));
      apply(r, { silent: true });
    }
    kvSet("base:" + salonId, base);
    writeMeta();
    setStatus(isDirty() ? "saving" : "ok");
    if (isDirty()) schedule(300);
    listen();
    return { member, subscription };
  }

  async function stop() {
    clearTimeout(timer); clearInterval(poll);
    if (isDirty()) await push().catch(() => {});
    channel?.unsubscribe(); channel = null;
    await sb.auth.signOut().catch(() => {});
    salonId = null; member = null; base = ""; members = [];
    document.getElementById("syncPill")?.remove();
  }

  // ---------- assinatura ----------
  function subActive(s = subscription) {
    if (!s) return false;
    if (s.status === "authorized") return true;
    return !!(s.paid_until && new Date(s.paid_until) > new Date());
  }
  async function refreshSubscription() {
    const r = await invoke("assinatura", { action: "verificar" });
    if (r.subscription) subscription = { plan: r.subscription.plan, status: r.subscription.status, next_payment_date: r.subscription.next_payment_date, paid_until: r.subscription.paid_until };
    return subscription;
  }

  // ---------- funções do servidor ----------
  async function invoke(name, body) {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch (e) { /* ignora */ }
      throw new Error(msg || "Erro no servidor");
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  // cada gravação do sistema também vai para a nuvem
  if (enabled) {
    const _persistCloud = persist;
    persist = function () { _persistCloud(); schedule(); };
    const _undo = undoLast;
    undoLast = function () { _undo(); schedule(); };
  }

  return {
    enabled, sb, start, stop, push, pull, schedule, invoke, subActive, refreshSubscription, loadMembers, merge3: mergeStates,
    get member() { return member; }, set member(v) { member = v; },
    get members() { return members; },
    get subscription() { return subscription; },
    get salonId() { return salonId; },
    get status() { return status; },
  };
})();
window.Cloud = Cloud;
