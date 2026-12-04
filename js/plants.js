/* =========================================================
   Cena de plantas animadas (usada no login e no site)
   ========================================================= */
window.Plants = (() => {
  // =========================================================
  // Cena de plantas
  // =========================================================
  const r = (a, b) => a + Math.random() * (b - a);
  const leafD = (l, w) => `M0 0C${w} ${-l * 0.25} ${w * 0.75} ${-l * 0.78} 0 ${-l}C${-w * 0.75} ${-l * 0.78} ${-w} ${-l * 0.25} 0 0Z`;
  let uidN = 0;

  // Ponto e ângulo numa curva quadrática
  function quad(p0, p1, p2, t) {
    const x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0];
    const y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1];
    const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
    const dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
    return { x, y, a: (Math.atan2(dy, dx) * 180) / Math.PI + 90 };
  }

  function frond({ len = 370, pairs = 14, bend = 40, maxL = 70, w = 14, spread = 58, fill, rib = "rgba(208, 238, 249,.35)" }) {
    const p0 = [100, 400], p1 = [100 - bend * 0.6, 400 - len * 0.55], p2 = [100 + bend, 400 - len];
    let out = `<path d="M${p0}Q${p1} ${p2}" stroke="${rib}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    for (let i = 1; i <= pairs; i++) {
      const t = 0.08 + (i / pairs) * 0.9;
      const pt = quad(p0, p1, p2, t);
      const size = maxL * Math.sin(Math.PI * (0.25 + t * 0.75)) * (1 - t * 0.35);
      [-1, 1].forEach((side) => {
        out += `<path d="${leafD(size, w * (size / maxL) + 2)}" fill="${fill}" transform="translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${(pt.a + side * spread * (1 - t * 0.25)).toFixed(1)})"/>`;
      });
    }
    out += `<path d="${leafD(maxL * 0.45, w * 0.6)}" fill="${fill}" transform="translate(${p2}) rotate(${quad(p0, p1, p2, 1).a.toFixed(1)})"/>`;
    return out;
  }

  function monstera(fill, light) {
    const id = `mm${uidN++}`;
    const L = 175, cx = 100, base = 225;
    let slits = "";
    for (let i = 0; i < 5; i++) {
      const y = base - 30 - i * 27;
      [-1, 1].forEach((s) => {
        slits += `<path d="M${cx + s * 14} ${y} Q${cx + s * 60} ${y - 8} ${cx + s * 130} ${y - 30 + i * 4}" stroke="#000" stroke-width="${5 - i * 0.5}" fill="none"/>`;
      });
      if (i > 0 && i < 4) [-1, 1].forEach((s) => { slits += `<ellipse cx="${cx + s * 30}" cy="${y - 13}" rx="6" ry="3.5" fill="#000" transform="rotate(${s * -20} ${cx + s * 30} ${y - 13})"/>`; });
    }
    const leaf = `M${cx} ${base}C${cx + 95} ${base - 5} ${cx + 112} ${base - L * 0.75} ${cx + 8} ${base - L}C${cx} ${base - L + 12} ${cx} ${base - L + 12} ${cx - 8} ${base - L}C${cx - 112} ${base - L * 0.75} ${cx - 95} ${base - 5} ${cx} ${base}Z`;
    return `<defs><mask id="${id}"><rect x="-50" y="-50" width="300" height="500" fill="#fff"/>${slits}</mask></defs>
      <path d="M100 400Q92 320 ${cx} ${base}" stroke="${light}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="${leaf}" fill="${fill}" mask="url(#${id})"/>
      <path d="M${cx} ${base}Q${cx + 4} ${base - L * 0.5} ${cx} ${base - L + 8}" stroke="${light}" stroke-width="2.5" fill="none" opacity=".7"/>`;
  }

  function bigLeaf(fill, light) {
    let veins = "";
    for (let i = 1; i < 9; i++) {
      const y = 400 - i * 38;
      veins += `<path d="M100 ${y}Q${100 - 28} ${y - 18} ${100 - 44 + i * 2} ${y - 40}M100 ${y}Q${100 + 28} ${y - 18} ${100 + 44 - i * 2} ${y - 40}" stroke="${light}" stroke-width="1.4" fill="none" opacity=".55"/>`;
    }
    return `<path d="${leafD(380, 70)}" fill="${fill}" transform="translate(100 400)"/>${veins}
      <path d="M100 400Q104 200 100 22" stroke="${light}" stroke-width="3" fill="none" opacity=".8"/>`;
  }

  function vine(fill, light, flowers) {
    let pts = [], d = "M100 400";
    for (let i = 1; i <= 12; i++) {
      const y = 400 - i * 31, x = 100 + Math.sin(i * 0.9) * 16;
      pts.push([x, y]); d += ` L${x.toFixed(1)} ${y}`;
    }
    let out = `<path d="${d}" stroke="${light}" stroke-width="2.4" fill="none" stroke-linejoin="round"/>`;
    pts.forEach(([x, y], i) => {
      const side = i % 2 ? 1 : -1;
      const s = 24 - i * 0.9;
      out += `<path d="${leafD(s, s * 0.75)}" fill="${fill}" transform="translate(${x.toFixed(1)} ${y}) rotate(${side * r(50, 75)})"/>`;
      if (flowers && i % 4 === 2) out += flowerSVG(x + side * 14, y - 6, 6, "#f6d6d0");
    });
    return out;
  }

  function grass(fill) {
    let out = "";
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 10, h = r(150, 330), b = r(-55, 55);
      out += `<path d="M${x - 4} 400Q${x + b * 0.4} ${400 - h * 0.5} ${x + b} ${400 - h}Q${x + b * 0.4 + 3} ${400 - h * 0.5} ${x + 4} 400Z" fill="${fill}"/>`;
    }
    return out;
  }

  function flowerSVG(x, y, s, color) {
    let p = "";
    for (let i = 0; i < 5; i++) p += `<ellipse cx="0" cy="${-s}" rx="${s * 0.62}" ry="${s}" fill="${color}" transform="rotate(${i * 72})"/>`;
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="bloom" style="animation-delay:${r(0, 3).toFixed(2)}s">${p}<circle r="${s * 0.45}" fill="#f2c14e"/></g></g>`;
  }

  function flowers(fill, light) {
    const colors = ["#f6d6d0", "#fbe7c6", "#ffffff", "#f3b7b0", "#e8d5f2"];
    let out = "";
    for (let i = 0; i < 7; i++) {
      const tx = 100 + r(-60, 60), ty = 400 - r(140, 330), cx = 100 + (tx - 100) * 0.3;
      out += `<path d="M100 400Q${cx} ${(400 + ty) / 2} ${tx.toFixed(1)} ${ty.toFixed(1)}" stroke="${light}" stroke-width="2.5" fill="none"/>`;
      out += `<path d="${leafD(30, 10)}" fill="${fill}" transform="translate(${((100 + tx) / 2).toFixed(1)} ${((400 + ty) / 2 + 30).toFixed(1)}) rotate(${tx > 100 ? 50 : -50})"/>`;
      out += flowerSVG(tx, ty, r(9, 14), colors[i % colors.length]);
    }
    return out;
  }

  const PALETTE = [
    { fill: "url(#pg0)", light: "#0b6d91" },
    { fill: "url(#pg1)", light: "#70cbea" },
    { fill: "url(#pg2)", light: "#d0eef9" },
  ];

  function plantSVG(type, layer) {
    const { fill, light } = PALETTE[layer];
    switch (type) {
      case "fern": return frond({ fill, rib: light, len: 370, pairs: 15, maxL: 64, w: 13, spread: 62, bend: r(20, 60) });
      case "palm": return frond({ fill, rib: light, len: 380, pairs: 11, maxL: 150, w: 10, spread: 42, bend: r(40, 80) });
      case "monstera": return monstera(fill, light);
      case "leaf": return bigLeaf(fill, light);
      case "vine": return vine(fill, light, layer > 0);
      case "grass": return grass(fill);
      case "flowers": return flowers(fill, light);
    }
    return "";
  }

  // x, y em % da tela (ponto da base da planta); w em vmin; r = rotação; f = espelhada
  const PLANTS = [
    // fundo
    { t: "palm", x: -2, y: 108, w: 62, r: 38, L: 0 }, { t: "palm", x: 102, y: 108, w: 62, r: -38, L: 0, f: 1 },
    { t: "palm", x: -4, y: -6, w: 56, r: 140, L: 0 }, { t: "palm", x: 104, y: -6, w: 56, r: -140, L: 0, f: 1 },
    { t: "fern", x: -5, y: 55, w: 46, r: 72, L: 0 }, { t: "fern", x: 105, y: 48, w: 46, r: -72, L: 0, f: 1 },
    { t: "palm", x: 30, y: -8, w: 40, r: 170, L: 0 }, { t: "palm", x: 72, y: -8, w: 40, r: -170, L: 0, f: 1 },
    { t: "fern", x: 50, y: 112, w: 34, r: 0, L: 0 },
    // meio
    { t: "monstera", x: 7, y: 112, w: 44, r: 22, L: 1 }, { t: "monstera", x: 93, y: 112, w: 42, r: -26, L: 1, f: 1 },
    { t: "fern", x: 16, y: 110, w: 46, r: -6, L: 1 }, { t: "fern", x: 85, y: 110, w: 44, r: 8, L: 1, f: 1 },
    { t: "monstera", x: -5, y: 26, w: 34, r: 112, L: 1 }, { t: "monstera", x: 105, y: 30, w: 34, r: -112, L: 1, f: 1 },
    { t: "vine", x: 18, y: -2, w: 24, r: 180, L: 1 }, { t: "vine", x: 34, y: -2, w: 17, r: 180, L: 1 },
    { t: "vine", x: 64, y: -2, w: 21, r: 180, L: 1 }, { t: "vine", x: 82, y: -2, w: 27, r: 180, L: 1 },
    { t: "flowers", x: 27, y: 107, w: 24, r: 10, L: 1 }, { t: "flowers", x: 73, y: 107, w: 22, r: -12, L: 1, f: 1 },
    // frente
    { t: "leaf", x: 0, y: 106, w: 30, r: 42, L: 2 }, { t: "leaf", x: 100, y: 106, w: 30, r: -42, L: 2, f: 1 },
    { t: "grass", x: 36, y: 105, w: 20, r: 0, L: 2 }, { t: "grass", x: 64, y: 105, w: 20, r: 0, L: 2, f: 1 },
    { t: "fern", x: 1, y: -4, w: 40, r: 132, L: 2 }, { t: "fern", x: 99, y: -4, w: 40, r: -132, L: 2, f: 1 },
    { t: "flowers", x: 3, y: 82, w: 18, r: 62, L: 2 }, { t: "flowers", x: 97, y: 76, w: 18, r: -62, L: 2, f: 1 },
    { t: "vine", x: 50, y: -2, w: 13, r: 180, L: 2 },
  ];
  const AMP = { fern: 3, palm: 2.5, monstera: 2, leaf: 3.5, vine: 6, grass: 4, flowers: 4 };

  function buildScene(scene, parts, opts = {}) {
    if (!scene || scene.childElementCount) return;
    const plants = opts.plants || PLANTS;
    let html = document.getElementById("pg0") ? "" : `<svg width="0" height="0" style="position:absolute"><defs>
      <linearGradient id="pg0" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#04283a"/><stop offset="1" stop-color="#0a5676"/></linearGradient>
      <linearGradient id="pg1" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#074a64"/><stop offset=".6" stop-color="#0e8bb6"/><stop offset="1" stop-color="#12a3d3"/></linearGradient>
      <linearGradient id="pg2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0b6d91"/><stop offset=".55" stop-color="#12a3d3"/><stop offset="1" stop-color="#a5dcf0"/></linearGradient>
    </defs></svg>`;
    [0, 1, 2].forEach((L) => {
      html += `<div class="layer layer-${L}" data-depth="${(L + 1) * 9}">`;
      plants.filter((p) => p.L === L).forEach((p, i) => {
        const ox = (p.x < 50 ? -1 : 1) * r(25, 45), oy = p.y > 50 ? r(25, 45) : -r(25, 45);
        html += `<div class="plant" style="left:${p.x}%;top:${p.y}%;--w:${p.w}vmin;--r:${p.r}deg;--f:${p.f ? -1 : 1};
          --ox:${ox.toFixed(0)}vw;--oy:${oy.toFixed(0)}vh;--orot:${p.x < 50 ? -25 : 25}deg">
          <div class="exit"><div class="sway" style="--dur:${r(5, 9).toFixed(1)}s;--sd:${-r(0, 8).toFixed(1)}s;--amp:${AMP[p.t]}deg">
            <svg viewBox="0 0 200 400" style="--gd:${(0.1 + L * 0.25 + i * 0.07).toFixed(2)}s">${plantSVG(p.t, L)}</svg>
          </div></div></div>`;
      });
      html += `</div>`;
    });
    scene.innerHTML = html;

    // Partículas, folhas caindo e borboletas
    if (!parts) return;
    let ph = "";
    for (let i = 0; i < (opts.motes ?? 28); i++) {
      ph += `<span class="mote" style="left:${r(0, 100)}%;--s:${r(3, 8).toFixed(1)}px;--d:${r(12, 24).toFixed(1)}s;--delay:${-r(0, 24).toFixed(1)}s;--dx:${r(-60, 60).toFixed(0)}px"></span>`;
    }
    const leafColors = ["#12a3d3", "#70cbea", "#0e8bb6", "#a5dcf0"];
    for (let i = 0; i < (opts.drifts ?? 9); i++) {
      ph += `<span class="drift" style="left:${r(5, 95)}%;--s:${r(14, 26).toFixed(0)}px;--d:${r(14, 26).toFixed(1)}s;--delay:${-r(0, 26).toFixed(1)}s;--dx:${r(-120, 120).toFixed(0)}px">
        <svg viewBox="-12 -26 24 28"><path d="${leafD(24, 9)}" fill="${leafColors[i % 4]}"/><path d="M0 0V-22" stroke="rgba(0, 0, 0,.2)" stroke-width="1"/></svg></span>`;
    }
    (opts.butterflies === false ? [] : [["fly1", 26, 0, "#f6d6d0", "#e9a79c"], ["fly2", 32, -12, "#fbe7c6", "#e6b65c"]]).forEach(([path, d, delay, c1, c2]) => {
      ph += `<span class="butterfly" style="--path:${path};--d:${d}s;--delay:${delay}s"><svg viewBox="-17 -15 34 30">
        <g class="wing l"><path d="M0 0C-6-12-16-14-16-6-16 0-8 2 0 0Z" fill="${c1}"/><path d="M0 1C-5 8-12 10-12 5-12 2-6 1 0 1Z" fill="${c2}"/></g>
        <g class="wing r"><path d="M0 0C6-12 16-14 16-6 16 0 8 2 0 0Z" fill="${c1}"/><path d="M0 1C5 8 12 10 12 5 12 2 6 1 0 1Z" fill="${c2}"/></g>
        <path d="M0-6V8" stroke="#3b2f2a" stroke-width="2" stroke-linecap="round"/></svg></span>`;
    });
    parts.innerHTML = ph;
  }

  return { buildScene, PLANTS };
})();
