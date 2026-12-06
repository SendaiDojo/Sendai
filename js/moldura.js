/* =========================================================
   Dojo Sendai — Moldura Sendai
   Coloca uma moldura do dojo na foto do visitante.
   Tudo acontece no navegador: a foto não é enviada a nenhum servidor.
   ========================================================= */
(function () {
  "use strict";

  var root = document.getElementById("moldura");
  if (!root) return;

  var canvas = document.getElementById("moldura-canvas");
  var ctx = canvas.getContext("2d");
  // formato Story/Status (9:16)
  var W = 1080, H = 1920;
  canvas.width = W; canvas.height = H;

  var fileInput = document.getElementById("moldura-file");
  var cameraInput = document.getElementById("moldura-camera");
  var zoomInput = document.getElementById("moldura-zoom");
  var resetBtn = document.getElementById("moldura-reset");
  var saveBtn = document.getElementById("moldura-baixar");
  var shareBtn = document.getElementById("moldura-compartilhar");
  var statusEl = document.getElementById("moldura-status");
  var radios = root.querySelectorAll('input[name="moldura"]');

  var C = { washi: "#f2ece2", washi2: "#e9e1d3", paper: "#faf7f1", sumi: "#141210", sumi2: "#2a2622", ink: "#5b544c", red: "#b8161d", red2: "#d1252c" };
  var SERIF = '"Shippori Mincho", "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
  var SANS = '"Zen Kaku Gothic New", "Hiragino Sans", "Segoe UI", system-ui, sans-serif';
  var BRUSH = '"Yuji Syuku", "Shippori Mincho", "Yu Mincho", serif';
  var ZMIN = 1, ZMAX = 4;
  var FILE_NAME = "dojo-sendai-moldura.png";
  var SHARE_TEXT = "Treino no Dojo Sendai 🥋";

  var state = { frame: "enso", src: null, zoom: 1, x: 0, y: 0 };
  var blob = null, blobTimer = 0, rafId = 0;

  /* ---------- utilitários ---------- */
  function seeded(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function say(msg) { statusEl.textContent = msg || ""; }

  // texto com espaçamento entre letras (compatível com qualquer navegador)
  function spaced(text, x, y, sp, align) {
    var chars = Array.from(text), w = 0, i;
    for (i = 0; i < chars.length; i++) w += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? sp : 0);
    var cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    var old = ctx.textAlign; ctx.textAlign = "left";
    for (i = 0; i < chars.length; i++) { ctx.fillText(chars[i], cx, y); cx += ctx.measureText(chars[i]).width + sp; }
    ctx.textAlign = old;
    return w;
  }
  function spacedWidth(text, sp) {
    var chars = Array.from(text), w = 0;
    for (var i = 0; i < chars.length; i++) w += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? sp : 0);
    return w;
  }

  // textura de papel washi (fibras e pontos), gerada uma vez
  var paperTile = (function () {
    var c = document.createElement("canvas"); c.width = c.height = 220;
    var g = c.getContext("2d"), r = seeded(11);
    for (var i = 0; i < 3200; i++) {
      g.fillStyle = "rgba(70,52,34," + (0.03 + r() * 0.09).toFixed(3) + ")";
      g.fillRect(r() * 220, r() * 220, 1 + r() * 1.4, 1 + r() * 1.4);
    }
    g.lineCap = "round";
    for (var j = 0; j < 46; j++) {
      var x = r() * 220, y = r() * 220, a = r() * Math.PI, l = 6 + r() * 18;
      g.strokeStyle = "rgba(90,70,48," + (0.05 + r() * 0.08).toFixed(3) + ")"; g.lineWidth = 0.6 + r() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    return c;
  })();
  function paperPattern() { return ctx.createPattern(paperTile, "repeat"); }
  function paper(fill) {
    ctx.fillStyle = fill; ctx.fill("evenodd");
    ctx.fillStyle = paperPattern(); ctx.fill("evenodd");
  }

  // ondas seigaiha dentro da área atual de recorte
  function waves(x0, y0, w, h, r, bg, stroke) {
    ctx.lineWidth = Math.max(1.5, r * 0.06); ctx.strokeStyle = stroke;
    var row = 0;
    for (var y = y0; y < y0 + h + r; y += r / 2, row++) {
      for (var x = x0 - (row % 2 ? r : 0); x < x0 + w + 2 * r; x += 2 * r) {
        ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.closePath(); ctx.fillStyle = bg; ctx.fill();
        for (var k = 1; k >= 0.34; k -= 0.33) { ctx.beginPath(); ctx.arc(x, y, r * k, Math.PI, 0); ctx.stroke(); }
      }
    }
  }

  /* ---------- urso mascote (images/urso-jiujitsu.jpg) ---------- */
  // Aberto direto do arquivo (file://), o navegador bloqueia exportar um canvas com imagens locais.
  // Nesse caso o medalhão usa o kanji 熊 (urso) desenhado, para o download continuar funcionando.
  var bear = null, bearBlocked = location.protocol === "file:";
  if (!bearBlocked) {
    var b = new Image();
    b.onload = function () { bear = b; refreshFrames(); };
    b.src = "images/urso-jiujitsu.jpg";
  }

  /* ---------- foto ---------- */
  function coverScale() { return Math.max(W / state.src.width, H / state.src.height); }
  function clampPos() {
    if (!state.src) { state.x = state.y = 0; return; }
    var s = coverScale() * state.zoom;
    var mx = Math.max(0, (state.src.width * s - W) / 2), my = Math.max(0, (state.src.height * s - H) / 2);
    state.x = clamp(state.x, -mx, mx); state.y = clamp(state.y, -my, my);
  }
  function setZoom(z) {
    z = clamp(z, ZMIN, ZMAX);
    var k = z / state.zoom;
    state.x *= k; state.y *= k; state.zoom = z;
    clampPos(); zoomInput.value = z.toFixed(2); schedule();
  }
  function pan(dx, dy) { state.x += dx; state.y += dy; clampPos(); schedule(); }

  function drawPhoto() {
    if (!state.src) { placeholder(); return; }
    var s = coverScale() * state.zoom, dw = state.src.width * s, dh = state.src.height * s;
    ctx.drawImage(state.src, (W - dw) / 2 + state.x, (H - dh) / 2 + state.y, dw, dh);
  }
  function placeholder() {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, C.sumi2); g.addColorStop(1, C.sumi);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 0.5;
    waves(0, 0, W, H, 60, "rgba(0,0,0,0)", "rgba(242,236,226,.06)");
    ctx.restore();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(242,236,226,.85)"; ctx.font = "700 56px " + SERIF;
    ctx.fillText("Envie sua foto", W / 2, H / 2 - 8);
    ctx.fillStyle = "rgba(242,236,226,.55)"; ctx.font = "500 34px " + SANS;
    ctx.fillText("da galeria ou da câmera", W / 2, H / 2 + 50);
  }

  // Story/Status: as barras do Instagram e do WhatsApp cobrem ~250px em cima e embaixo.
  // Kanji, selo, urso e textos ficam sempre entre SAFE_TOP e SAFE_BOTTOM.
  var SAFE_TOP = 250, SAFE_BOTTOM = H - 250;

  /* ---------- moldura 1: ensō ---------- */
  function frameEnso() {
    var cx = W / 2, cy = 880, R = 460;
    // papel fora do círculo
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(cx + R, cy); ctx.arc(cx, cy, R, 0, Math.PI * 2, true);
    paper(C.washi);

    // pincelada do ensō: grossa no início, afinando até o fim, com fios de pincel seco
    var rnd = seeded(7), start = -0.2 * Math.PI, sweep = 1.84 * Math.PI, n = 260, i, t, a0, a1, w, rr;
    ctx.save();
    ctx.lineCap = "round"; ctx.strokeStyle = C.sumi;
    for (i = 0; i < n; i++) {
      t = i / n;
      a0 = start + sweep * t; a1 = start + sweep * Math.min(1, (i + 1.8) / n);
      w = 8 + 46 * Math.min(1, t * 10) * Math.pow(1 - t, 0.55);
      rr = R + 5 * Math.sin(t * 9) + 3 * Math.sin(t * 23);
      ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1); ctx.stroke();
    }
    ctx.lineCap = "butt";
    for (var f = 0; f < 9; f++) {
      var off = (rnd() - 0.5) * 34, from = 0.62 + rnd() * 0.12, to = 0.96 + rnd() * 0.05;
      ctx.globalAlpha = 0.35 + rnd() * 0.4; ctx.lineWidth = 1.5 + rnd() * 2.5;
      for (t = from; t < to; t += 0.012 + rnd() * 0.02) {
        if (rnd() < 0.28) continue;
        a0 = start + sweep * t; a1 = a0 + sweep * (0.006 + rnd() * 0.014);
        ctx.beginPath(); ctx.arc(cx, cy, R + off * (1 - t) * 2 + 5 * Math.sin(t * 9), a0, a1); ctx.stroke();
      }
    }
    ctx.restore();

    // sol vermelho, na abertura do ensō
    var sa = -0.31 * Math.PI;
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(cx + Math.cos(sa) * 600, cy + Math.sin(sa) * 600, 84, 0, Math.PI * 2); ctx.fill();

    // 仙台 na vertical, à esquerda, abaixo do círculo
    ctx.fillStyle = C.sumi; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.font = "400 120px " + BRUSH;
    ctx.fillText("仙", 140, 1515); ctx.fillText("台", 140, SAFE_BOTTOM - 20);
    // assinatura, à direita
    ctx.font = "800 64px " + SERIF;
    spaced("DOJO SENDAI", W - 90, 1560, 8, "right");
    ctx.fillStyle = C.red; ctx.fillRect(W - 90 - 120, 1590, 120, 5);
    ctx.fillStyle = C.ink; ctx.font = "700 22px " + SANS;
    spaced("JIU-JITSU · MUAY THAI · DEFESA PESSOAL", W - 90, 1638, 4, "right");
  }

  /* ---------- moldura 2: faixa vermelha + hanko ---------- */
  function frameFaixa() {
    var top = 1400, pad = 64;
    // filete interno
    ctx.strokeStyle = "rgba(250,247,241,.85)"; ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, W - 56, top - 28 - 14);

    // faixa (vai até o fim da imagem; os textos ficam acima da área do campo de resposta)
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, W, H - top); ctx.clip();
    ctx.fillStyle = C.red; ctx.fillRect(0, top, W, H - top);
    waves(0, top, W, H - top, 46, C.red, "rgba(255,255,255,.10)");
    ctx.fillStyle = "rgba(20,18,16,.22)"; ctx.fillRect(0, top, W, 6);
    ctx.restore();

    // "DOJO SENDAI · Crescer juntos" em duas linhas, ajustado à largura
    var size = 96, sp;
    do { sp = size * 0.12; ctx.font = "800 " + size + "px " + SERIF; if (spacedWidth("DOJO SENDAI", sp) <= W - pad * 2) break; size -= 2; } while (size > 40);
    ctx.fillStyle = "#fff";
    spaced("DOJO SENDAI", pad, 1570, sp, "left");
    ctx.fillStyle = "rgba(255,255,255,.88)"; ctx.font = "500 46px " + SERIF; ctx.textAlign = "left";
    ctx.fillText("·  Crescer juntos", pad + 4, 1640);

    // selo hanko 道場, atravessando a borda da faixa
    var hk = 170, hx = W - pad - hk / 2, hy = top - 4;
    ctx.save();
    ctx.translate(hx, hy); ctx.rotate(-0.06);
    ctx.fillStyle = C.paper; roundRect(-hk / 2 - 8, -hk / 2 - 8, hk + 16, hk + 16, 10); ctx.fill();
    ctx.fillStyle = C.red2; roundRect(-hk / 2, -hk / 2, hk, hk, 6); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 5; roundRect(-hk / 2 + 13, -hk / 2 + 13, hk - 26, hk - 26, 3); ctx.stroke();
    // desgaste do carimbo
    var r = seeded(3); ctx.fillStyle = "rgba(250,247,241,.18)";
    for (var i = 0; i < 80; i++) ctx.fillRect(-hk / 2 + r() * hk, -hk / 2 + r() * hk, 1 + r() * 3, 1 + r() * 3);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "800 60px " + SERIF;
    ctx.fillText("道", 0, -6); ctx.fillText("場", 0, 56);
    ctx.restore();
  }

  /* ---------- moldura 3: papel washi + ondas + urso ---------- */
  function frameWashi() {
    var B = 72, T = 330, BOT = 1520; // janela da foto: B..W-B na largura, T..BOT na altura
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(B, T, W - 2 * B, BOT - T);
    ctx.clip("evenodd");
    ctx.fillStyle = C.washi; ctx.fillRect(0, 0, W, H);
    waves(0, 0, W, H, 34, C.washi, "rgba(20,18,16,.11)");
    ctx.fillStyle = paperPattern(); ctx.fillRect(0, 0, W, H);
    ctx.restore();

    ctx.strokeStyle = C.red; ctx.lineWidth = 2; ctx.strokeRect(B - 16, T - 16, W - 2 * B + 32, BOT - T + 32);
    ctx.strokeStyle = C.sumi; ctx.lineWidth = 4; ctx.strokeRect(B, T, W - 2 * B, BOT - T);

    // plaquinhas de texto sobre as ondas
    function plate(text, size, font, sp, x, y, align) {
      ctx.font = font; var w = spacedWidth(text, sp), px = align === "center" ? x - w / 2 : x;
      ctx.fillStyle = C.washi; ctx.fillRect(px - 20, y - size * 0.98, w + 40, size * 1.3);
      ctx.fillStyle = C.sumi; spaced(text, px, y, sp, "left");
    }
    plate("仙台道場", 52, "700 52px " + SERIF, 20, W / 2, 302, "center");
    plate("DOJO SENDAI", 50, "800 50px " + SERIF, 7, B, 1598, "left");
    plate("JIU-JITSU · MUAY THAI · DEFESA PESSOAL", 22, "700 22px " + SANS, 4, B, 1645, "left");

    // medalhão do urso, no canto inferior direito da foto
    var mr = 128, mx = W - B - 100, my = BOT - 10;
    ctx.save();
    ctx.shadowColor = "rgba(20,18,16,.35)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = C.paper; ctx.beginPath(); ctx.arc(mx, my, mr + 12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.red; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(mx, my, mr + 2, 0, Math.PI * 2); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(mx, my, mr - 2, 0, Math.PI * 2); ctx.clip();
    if (bear) {
      // recorte da cabeça e do kimono (imagem 352x705)
      ctx.drawImage(bear, 70, 0, 216, 216, mx - mr, my - mr, mr * 2, mr * 2);
    } else {
      ctx.fillStyle = C.sumi; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(mx + 52, my - 54, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.washi; ctx.textAlign = "center"; ctx.font = "400 120px " + BRUSH;
      ctx.fillText("熊", mx, my + 42);
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* ---------- render ---------- */
  var frames = { enso: frameEnso, faixa: frameFaixa, washi: frameWashi };
  // cada moldura é desenhada uma vez numa camada transparente e reaproveitada
  var cache = {};
  function overlay(name) {
    if (cache[name]) return cache[name];
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var main = ctx; ctx = c.getContext("2d");
    try { ctx.textBaseline = "alphabetic"; frames[name](); } finally { ctx = main; }
    return (cache[name] = c);
  }
  function refreshFrames() { cache = {}; schedule(); }
  function draw() {
    rafId = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.textBaseline = "alphabetic";
    ctx.clearRect(0, 0, W, H);
    drawPhoto();
    ctx.drawImage(overlay(state.frame), 0, 0);
    queueBlob();
  }
  function schedule() { if (!rafId) rafId = requestAnimationFrame(draw); }

  // gera o PNG com antecedência: o compartilhamento precisa acontecer logo após o toque
  function queueBlob() {
    blob = null; clearTimeout(blobTimer);
    if (!state.src) return;
    blobTimer = setTimeout(function () { makeBlob(function (b) { blob = b; }); }, 350);
  }
  function makeBlob(cb) {
    try { canvas.toBlob(function (b) { cb(b); }, "image/png"); }
    catch (e) {
      // canvas bloqueado (imagem local): troca o urso pelo desenho e tenta de novo
      if (bear) { bear = null; bearBlocked = true; cache = {}; draw(); try { canvas.toBlob(cb, "image/png"); return; } catch (e2) {} }
      cb(null);
    }
  }

  /* ---------- carregar foto ---------- */
  function loadFile(file) {
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) { say("Esse arquivo não é uma imagem."); return; }
    say("Carregando a foto…");
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      // reduz fotos muito grandes para arrastar sem travar
      var max = 2400, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      state.src = c; state.zoom = 1; state.x = state.y = 0; zoomInput.value = "1";
      [zoomInput, resetBtn, saveBtn, shareBtn].forEach(function (el) { el.disabled = false; });
      canvas.classList.add("has-photo");
      say("Foto carregada. Arraste para enquadrar e use o zoom.");
      schedule();
    };
    img.onerror = function () { URL.revokeObjectURL(url); say("Não foi possível abrir essa imagem. Tente outra foto (JPG ou PNG)."); };
    img.src = url;
  }
  fileInput.addEventListener("change", function () { loadFile(this.files && this.files[0]); this.value = ""; });
  if (cameraInput) cameraInput.addEventListener("change", function () { loadFile(this.files && this.files[0]); this.value = ""; });

  /* ---------- moldura escolhida ---------- */
  Array.prototype.forEach.call(radios, function (r) {
    r.addEventListener("change", function () { if (r.checked) { state.frame = r.value; schedule(); } });
  });

  /* ---------- arrastar e zoom ---------- */
  var pointers = {};
  function ratio() { return W / canvas.getBoundingClientRect().width; }
  function list() { return Object.keys(pointers).map(function (k) { return pointers[k]; }); }

  canvas.addEventListener("pointerdown", function (e) {
    if (!state.src) return;
    canvas.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = pointers[e.pointerId]; if (!p) return;
    var all = list(), k = ratio();
    if (all.length === 1) {
      pan((e.clientX - p.x) * k, (e.clientY - p.y) * k);
    } else if (all.length === 2) {
      var o = all[0] === p ? all[1] : all[0];
      var d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (d0 > 0) setZoom(state.zoom * d1 / d0);
      pan((e.clientX - p.x) * k / 2, (e.clientY - p.y) * k / 2);
    }
    p.x = e.clientX; p.y = e.clientY;
  });
  function release(e) {
    delete pointers[e.pointerId];
    if (!list().length) canvas.classList.remove("is-dragging");
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", function (e) {
    if (!state.src) return;
    e.preventDefault();
    setZoom(state.zoom * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  canvas.addEventListener("keydown", function (e) {
    if (!state.src) return;
    var step = e.shiftKey ? 60 : 20, used = true;
    switch (e.key) {
      case "ArrowLeft": pan(-step, 0); break;
      case "ArrowRight": pan(step, 0); break;
      case "ArrowUp": pan(0, -step); break;
      case "ArrowDown": pan(0, step); break;
      case "+": case "=": setZoom(state.zoom * 1.1); break;
      case "-": case "_": setZoom(state.zoom / 1.1); break;
      default: used = false;
    }
    if (used) e.preventDefault();
  });
  zoomInput.addEventListener("input", function () { setZoom(parseFloat(this.value)); });
  resetBtn.addEventListener("click", function () { state.zoom = 1; state.x = state.y = 0; zoomInput.value = "1"; schedule(); });

  /* ---------- baixar e compartilhar ---------- */
  function download(b) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = FILE_NAME;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  saveBtn.addEventListener("click", function () {
    if (rafId) draw();
    makeBlob(function (b) {
      if (!b) { say("Não foi possível gerar a imagem neste navegador."); return; }
      download(b); say("Foto salva como " + FILE_NAME + ".");
    });
  });

  var canShareFiles = (function () {
    try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.png", { type: "image/png" })] })); }
    catch (e) { return false; }
  })();
  if (!canShareFiles) shareBtn.hidden = true;

  function share(b) {
    var file = new File([b], FILE_NAME, { type: "image/png" });
    navigator.share({ files: [file], text: SHARE_TEXT, title: "Dojo Sendai" })
      .then(function () { say("Foto compartilhada. Oss!"); })
      .catch(function (err) {
        if (err && err.name === "AbortError") return;
        if (err && err.name === "NotAllowedError") { say("Toque em Compartilhar de novo."); return; }
        say("Não deu para compartilhar. Use o botão Baixar foto.");
      });
  }
  shareBtn.addEventListener("click", function () {
    if (blob && !rafId) { share(blob); return; }
    if (rafId) draw();
    clearTimeout(blobTimer);
    makeBlob(function (b) { if (b) { blob = b; share(b); } else say("Não foi possível gerar a imagem."); });
  });

  /* ---------- início ---------- */
  draw();
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load("400 92px \"Yuji Syuku\"", "仙台熊"),
      document.fonts.load("800 54px \"Shippori Mincho\"", "道場仙台DOJO SENDAI"),
      document.fonts.load("500 30px \"Shippori Mincho\"", "Crescer juntos"),
      document.fonts.load("700 24px \"Zen Kaku Gothic New\"", "DOJO SENDAI Envie sua foto")
    ]).then(refreshFrames, refreshFrames);
  }
})();
