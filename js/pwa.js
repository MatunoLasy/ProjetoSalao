/* =========================================================
   App instalável (PWA) + modo escuro
   ========================================================= */
(() => {
  // ---------- Modo escuro (guardado neste aparelho) ----------
  const btn = document.getElementById("themeBtn");
  const apply = (t) => {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0a171c" : "#0b6d91");
  };
  btn?.addEventListener("click", () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    apply(t);
    try { localStorage.setItem("luma_theme", t); } catch (e) { /* sem armazenamento: vale só agora */ }
  });

  // ---------- Service worker (só em https ou localhost) ----------
  const canSW = "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1");
  if (canSW) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));

  // ---------- Instalar ----------
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferred = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; showButton(); });
  addEventListener("appinstalled", () => { deferred = null; document.getElementById("installBtn")?.remove(); toast?.("LUMA instalado! 📲 Abra pelo ícone na tela inicial."); });

  function showButton() {
    if (standalone || document.getElementById("installBtn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "installBtn"; b.className = "install-btn";
    b.innerHTML = `<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 7v7M9 11l3 3 3-3M10 18h4"/></svg><span>Instalar app</span>`;
    b.addEventListener("click", installNow);
    document.querySelector(".topbar")?.insertBefore(b, document.getElementById("globalSearchBtn"));
  }

  window.installNow = async function installNow() {
    if (standalone) return toast("O LUMA já está instalado neste aparelho ✓");
    if (deferred) {
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      if (outcome === "accepted") document.getElementById("installBtn")?.remove();
      return;
    }
    const https = location.protocol === "https:";
    openForm({
      title: "Instalar o LUMA 📲",
      fields: [{ type: "html", html: `<div class="install-help">
        ${!https ? `<div class="info-box warn">Para instalar, abra o LUMA pelo endereço publicado (começa com <b>https://</b>), por exemplo pelo GitHub Pages. Abrindo o arquivo direto do computador, o navegador não permite instalar.</div>` : ""}
        <h4>📱 iPhone / iPad (Safari)</h4>
        <ol><li>Toque em <b>Compartilhar</b> <span aria-hidden="true">⬆️</span> na barra do Safari.</li><li>Escolha <b>Adicionar à Tela de Início</b>.</li><li>Toque em <b>Adicionar</b>. O ícone do LUMA aparece junto dos outros apps.</li></ol>
        <h4>🤖 Android (Chrome)</h4>
        <ol><li>Toque no menu <b>⋮</b> no canto de cima.</li><li>Escolha <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</li></ol>
        <h4>💻 Computador (Chrome ou Edge)</h4>
        <ol><li>Clique no ícone de instalar <b>⊕</b> no fim da barra de endereço.</li><li>Confirme em <b>Instalar</b>. O LUMA abre em janela própria.</li></ol>
        <p class="muted">Depois de instalado, o sistema abre mesmo sem internet. Os dados continuam guardados neste aparelho, como antes.</p>
      </div>` }],
      cancelLabel: "Fechar",
    });
  };

  // iPhone não avisa quando dá para instalar: mostra o botão com as instruções
  if (isIOS && !standalone) document.addEventListener("luma:ready", showButton, { once: true });
})();
