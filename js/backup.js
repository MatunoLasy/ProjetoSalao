/* =========================================================
   Backup automático
   1) Cópias automáticas no próprio aparelho (IndexedDB):
      a cada 30 min de uso + 1 por dia, guardadas por 30 dias
   2) Pasta do computador (Chrome/Edge): grava o arquivo
      sozinho a cada alteração e 1 por dia
   3) Sem pasta: lembrete semanal para baixar uma cópia
   ========================================================= */
const BK = { db: null, dir: null, dirOk: false, timer: null, every: 30 * 60 * 1000 };
const canPickFolder = () => typeof window.showDirectoryPicker === "function";

function bkDB() {
  if (BK.db) return Promise.resolve(BK.db);
  return new Promise((res, rej) => {
    const r = indexedDB.open("luma-backup", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("snaps", { keyPath: "id" }); r.result.createObjectStore("kv"); };
    r.onsuccess = () => res((BK.db = r.result));
    r.onerror = () => rej(r.error);
  });
}
async function bkTx(store, mode, fn) {
  const db = await bkDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(store, mode);
    const out = fn(tx.objectStore(store));
    tx.oncomplete = () => res(out?.result ?? out);
    tx.onerror = () => rej(tx.error);
  });
}
const kvGet = (k) => bkTx("kv", "readonly", (s) => s.get(k));
const kvSet = (k, v) => bkTx("kv", "readwrite", (s) => s.put(v, k));
const listSnaps = () => bkTx("snaps", "readonly", (s) => s.getAll());

function backupJSON() {
  const copy = JSON.parse(JSON.stringify(S));
  if (copy.settings?.whatsapp) copy.settings.whatsapp.token = ""; // o token não vai para arquivos
  return JSON.stringify({ app: "LUMA", version: 1, savedAt: new Date().toISOString(), data: copy });
}
function parseBackup(text) {
  const j = JSON.parse(text);
  const data = j && j.app === "LUMA" && j.data ? j.data : j; // aceita o formato novo e o antigo
  if (!data || !Array.isArray(data.pros) || !Array.isArray(data.appts)) throw new Error("formato");
  return data;
}

// ---------------- 1) Cópias automáticas no aparelho ----------------
async function snapshotNow(reason = "automático") {
  if (DEMO) return false; // a demonstração nunca entra no backup
  try {
    const data = JSON.stringify(S);
    await bkTx("snaps", "readwrite", (s) => s.put({ id: Date.now(), date: todayISO(), reason, size: data.length, data }));
    await pruneSnaps();
    await kvSet("lastSnap", Date.now());
    return true;
  } catch (e) { return false; }
}
async function pruneSnaps() {
  const all = (await listSnaps()).sort((a, b) => b.id - a.id);
  const keep = new Set();
  const dayCut = Date.now() - 864e5;
  all.filter((s) => s.id >= dayCut).slice(0, 12).forEach((s) => keep.add(s.id));      // últimas 24h: até 12 cópias
  const perDay = {};
  all.forEach((s) => { if (!perDay[s.date]) perDay[s.date] = s.id; });                  // a mais recente de cada dia
  Object.entries(perDay).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 30).forEach(([, id]) => keep.add(id));
  const drop = all.filter((s) => !keep.has(s.id) || s.reason === "antes de restaurar" && s.id < Date.now() - 7 * 864e5);
  if (drop.length) await bkTx("snaps", "readwrite", (s) => drop.forEach((d) => s.delete(d.id)));
}
async function maybeSnapshot() {
  if (DEMO) return;
  const last = (await kvGet("lastSnap").catch(() => 0)) || 0;
  const lastDay = last ? toISO(new Date(last)) : "";
  if (Date.now() - last >= BK.every || lastDay !== todayISO()) await snapshotNow();
}

// ---------------- 2) Pasta do computador ----------------
async function folderStatus() {
  if (!canPickFolder()) return "unsupported";
  BK.dir = BK.dir || (await kvGet("dir").catch(() => null));
  if (!BK.dir) return "none";
  const p = await BK.dir.queryPermission({ mode: "readwrite" }).catch(() => "denied");
  BK.dirOk = p === "granted";
  return p === "granted" ? "ok" : "paused";
}
async function chooseFolder() {
  try {
    const dir = await window.showDirectoryPicker({ id: "luma-backup", mode: "readwrite" });
    BK.dir = dir; BK.dirOk = true;
    if (!(await writeFolder(true))) throw new Error("gravar");
    await kvSet("dir", dir).catch(() => toast("A pasta funciona, mas o navegador não vai lembrar dela ao reabrir", { noUndo: true }));
    toast(`📁 Backup automático ativado na pasta “${dir.name}”`, { noUndo: true });
    refreshBackupBox();
  } catch (e) { if (e.name !== "AbortError") toast("Não foi possível usar essa pasta", { noUndo: true }); }
}
async function resumeFolder() {
  if (!BK.dir) return;
  const p = await BK.dir.requestPermission({ mode: "readwrite" }).catch(() => "denied");
  BK.dirOk = p === "granted";
  if (BK.dirOk) { await writeFolder(true); toast("📁 Backup na pasta reativado", { noUndo: true }); }
  refreshBackupBox();
}
async function stopFolder() {
  BK.dir = null; BK.dirOk = false;
  await bkTx("kv", "readwrite", (s) => s.delete("dir"));
  toast("Backup na pasta desligado", { noUndo: true });
  refreshBackupBox();
}
async function writeFile(name, text) {
  const fh = await BK.dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}
async function writeFolder(force) {
  if (DEMO) return false;
  if (!BK.dir || !BK.dirOk) return false;
  try {
    const text = backupJSON();
    await writeFile("LUMA-backup-mais-recente.json", text);
    const day = todayISO();
    if (force || (await kvGet("lastDaily")) !== day) { await writeFile(`LUMA-backup-${day}.json`, text); await kvSet("lastDaily", day); }
    await kvSet("lastFolder", Date.now());
    return true;
  } catch (e) {
    BK.dirOk = false;
    return false;
  }
}

// ---------------- gatilhos ----------------
const _persistBk = persist;
persist = function () {
  _persistBk();
  clearTimeout(BK.timer);
  BK.timer = setTimeout(() => { maybeSnapshot(); writeFolder(false); }, 8000); // espera a pessoa parar de mexer
};

async function backupOnReady() {
  if (DEMO) return;
  await maybeSnapshot().catch(() => {});
  const st = await folderStatus().catch(() => "none");
  if (st === "ok") writeFolder(false);
  if (!isAdmin()) return;
  if (st === "paused") {
    toast("📁 O backup automático na pasta está pausado", { action: "Reativar", onAction: resumeFolder, duration: 12000 });
  } else if (st !== "ok") {
    const last = (await kvGet("lastDownload").catch(() => 0)) || 0;
    if (Date.now() - last > 7 * 864e5 && (S.appts.length || S.comandas.length)) {
      toast("💾 Que tal guardar uma cópia do backup fora do navegador?", { action: "Baixar agora", onAction: downloadBackup, duration: 12000 });
    }
  }
}
addEventListener("luma:ready", () => setTimeout(backupOnReady, 1500));
// fechando ou escondendo a aba: tenta gravar na hora
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { clearTimeout(BK.timer); writeFolder(false); } });
// garante uma cópia por intervalo mesmo com o sistema parado aberto
setInterval(() => { if (!document.body.classList.contains("locked")) maybeSnapshot(); }, 10 * 60 * 1000);

function downloadBackup() {
  const blob = new Blob([backupJSON()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `LUMA-backup-${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  kvSet("lastDownload", Date.now());
  toast("Backup baixado ✅", { noUndo: true });
}

// ---------------- tela (Configurações) ----------------
const fmtAgo = (ts) => {
  if (!ts) return "nunca";
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return "agora mesmo";
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return fmtDateTime(ts);
};
const fmtSize = (n) => (n > 1048576 ? `${num(n / 1048576, 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

async function refreshBackupBox() {
  const box = $("#autoBackup");
  if (!box) return;
  const [snaps, st, lastSnap, lastFolder] = await Promise.all([listSnaps().catch(() => []), folderStatus().catch(() => "none"), kvGet("lastSnap").catch(() => 0), kvGet("lastFolder").catch(() => 0)]);
  const list = snaps.sort((a, b) => b.id - a.id);
  box.innerHTML = `
    <div class="bk-row ok"><span class="bk-dot"></span><div><b>Cópias automáticas neste aparelho</b>
      <small>Último: ${fmtAgo(lastSnap)} · ${list.length} cópia(s) guardada(s) · a cada 30 min de uso e 1 por dia (30 dias)</small></div>
      <button class="btn btn-light btn-sm" data-bk-now>Salvar agora</button></div>
    <div class="bk-row ${st === "ok" ? "ok" : st === "paused" ? "warn" : ""}"><span class="bk-dot"></span><div>
      <b>Pasta do computador${st === "ok" || st === "paused" ? ` · “${esc(BK.dir?.name || "")}”` : ""}</b>
      <small>${st === "ok" ? `Ativo · último arquivo ${fmtAgo(lastFolder)}. Dica: escolha a pasta do Google Drive ou OneDrive para ter cópia na nuvem.`
        : st === "paused" ? "Pausado: o navegador pede sua permissão de novo depois que é fechado."
        : st === "unsupported" ? "Este navegador não permite gravar em pastas (use Chrome ou Edge no computador). As cópias automáticas acima continuam funcionando."
        : "Grava o arquivo de backup sozinho a cada alteração. Escolha a pasta do Google Drive/OneDrive para ir para a nuvem."}</small></div>
      ${st === "ok" ? `<button class="btn btn-light btn-sm" data-bk-stop>Desligar</button>` : st === "paused" ? `<button class="btn btn-sm" data-bk-resume>Reativar</button>` : st === "none" ? `<button class="btn btn-sm" data-bk-folder>📁 Escolher pasta</button>` : ""}</div>
    ${list.length ? `<details class="bk-list"><summary>Ver cópias e restaurar (${list.length})</summary>
      ${list.map((s) => `<div class="bk-item"><span>${fmtDateTime(s.id)} <small class="muted">${esc(s.reason)} · ${fmtSize(s.size)}</small></span>
        <span><button class="btn btn-light btn-sm" data-bk-dl="${s.id}">Baixar</button><button class="btn btn-sm" data-bk-restore="${s.id}">Restaurar</button></span></div>`).join("")}
    </details>` : ""}`;
  box.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.bkNow !== undefined) { await snapshotNow("manual"); toast("Cópia salva neste aparelho ✅", { noUndo: true }); refreshBackupBox(); }
    if (b.dataset.bkFolder !== undefined) chooseFolder();
    if (b.dataset.bkResume !== undefined) resumeFolder();
    if (b.dataset.bkStop !== undefined) stopFolder();
    const id = Number(b.dataset.bkRestore || b.dataset.bkDl);
    if (!id) return;
    const snap = (await listSnaps()).find((s) => s.id === id);
    if (!snap) return;
    if (b.dataset.bkDl) {
      const blob = new Blob([JSON.stringify({ app: "LUMA", version: 1, savedAt: new Date(snap.id).toISOString(), data: JSON.parse(snap.data) })], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `LUMA-backup-${toISO(new Date(snap.id))}.json`; a.click();
      return;
    }
    if (!confirm(`Restaurar a cópia de ${fmtDateTime(snap.id)}? Os dados atuais serão substituídos (uma cópia deles é guardada antes).`)) return;
    await snapshotNow("antes de restaurar");
    const keepToken = S.settings.whatsapp?.token;
    S = migrate(JSON.parse(snap.data));
    if (keepToken && S.settings.whatsapp && !S.settings.whatsapp.token) S.settings.whatsapp.token = keepToken;
    persist(); render();
    toast("Cópia restaurada ✅");
  };
}
document.addEventListener("luma:render", () => { if (currentView === "config") refreshBackupBox(); });
