/* Dojo Sendai — Jogos: Caminho das faixas, Reflexo do urso e Fila de Sendai */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rand(min, max) { return min + Math.random() * (max - min); }
  function show(box, name) {
    $all(".g-screen", box).forEach(function (s) { s.classList.toggle("is-active", s.getAttribute("data-screen") === name); });
  }
  function focusBox(box) {
    var r = box.getBoundingClientRect();
    var headerH = (document.querySelector(".site-header") || { offsetHeight: 0 }).offsetHeight;
    if (r.top < headerH || r.top > window.innerHeight * 0.35) box.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* ===================== Abas ===================== */
  var tabs = $all(".game-tab");
  var games = {};
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(t.getAttribute("aria-controls"));
      panel.hidden = !on;
      if (!on) { var g = games[panel.id]; if (g && g.stop) g.stop(); }
    });
    if (focus) tab.focus();
    history.replaceState(null, "", "#" + tab.getAttribute("aria-controls").replace("jogo-", ""));
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });

  /* ===================== 1. Caminho das faixas ===================== */
  (function () {
    var box = $("#quiz");
    if (!box) return;
    var BELTS = [
      { nome: "Faixa branca", cor: "#f4f1ea", barra: "#141210" },
      { nome: "Faixa azul", cor: "#1f4ea3", barra: "#141210" },
      { nome: "Faixa roxa", cor: "#6a2c91", barra: "#141210" },
      { nome: "Faixa marrom", cor: "#6b3f1f", barra: "#141210" },
      { nome: "Faixa preta", cor: "#141210", barra: "#b8161d" }
    ];
    var POOL = [
      { q: "De onde vem o nome do Dojo Sendai?", a: ["Da fila solidária formada em Sendai, no Japão, depois do tsunami de 2011", "De um golpe secreto do Jiu-Jitsu", "Do nome de um campeão de Muay Thai", "De uma montanha da Tailândia"], c: 0, e: "Em 2011, a fila serena de pessoas dividindo comida em Sendai inspirou o nome e os valores do dojo." },
      { q: "Qual é a ordem das faixas adultas no Jiu-Jitsu?", a: ["Branca, azul, roxa, marrom e preta", "Branca, amarela, verde, azul e preta", "Branca, roxa, azul, preta e marrom", "Azul, branca, roxa, marrom e preta"], c: 0, e: "Branca, azul, roxa, marrom e preta. É exatamente o caminho deste quiz." },
      { q: "Por que o Muay Thai é chamado de “arte das oito armas”?", a: ["Usa punhos, cotovelos, joelhos e canelas", "Treina com oito armas brancas", "Cada luta tem oito rounds", "Tem oito faixas de graduação"], c: 0, e: "Dois punhos, dois cotovelos, dois joelhos e duas canelas: oito “armas”." },
      { q: "Em que país nasceu o Muay Thai?", a: ["Tailândia", "Japão", "China", "Brasil"], c: 0, e: "O Muay Thai é a arte marcial nacional da Tailândia." },
      { q: "O que o Jiu-Jitsu valoriza mais que a força?", a: ["Técnica e alavanca", "Velocidade dos chutes", "Altura do lutador", "Peso corporal"], c: 0, e: "A arte suave ensina a vencer com técnica, alavanca e estratégia." },
      { q: "Quem ensinou Jiu-Jitsu a Carlos Gracie no Brasil?", a: ["Mitsuo Maeda", "Bruce Lee", "Jigoro Kano em pessoa", "Hélio Gracie"], c: 0, e: "O japonês Mitsuo Maeda ensinou Carlos Gracie em Belém, no Pará." },
      { q: "No Jiu-Jitsu, o que é o “rola”?", a: ["O treino de luta, com supervisão do professor", "Um tipo de kimono", "O aquecimento com cambalhotas", "A cerimônia de troca de faixa"], c: 0, e: "O rola é o combate de treino, sempre com respeito ao parceiro." },
      { q: "O que fazer ao entrar ou sair do tatame?", a: ["Cumprimentar com uma reverência", "Entrar correndo para aquecer", "Pisar de chinelo para não sujar", "Nada, é só entrar"], c: 0, e: "A reverência mostra respeito ao espaço, ao mestre e aos colegas." },
      { q: "Complete o lema do dojo: “Disciplina no tatame. ______ na vida.”", a: ["Respeito", "Vitória", "Força", "Medalha"], c: 0, e: "Disciplina no tatame. Respeito na vida." },
      { q: "No Jiu-Jitsu, o que é a “guarda”?", a: ["Posição de costas no chão controlando o oponente com as pernas", "O juiz da luta", "A proteção de boca", "O professor auxiliar"], c: 0, e: "Na guarda você controla o oponente com as pernas, mesmo estando por baixo." }
    ];
    var TOTAL = 8;
    var qs, idx, score, beltIdx;
    var countEl = $(".quiz-count", box), qEl = $(".quiz-q", box), optsEl = $(".quiz-options", box),
      fbEl = $(".quiz-feedback", box), nextBtn = $(".quiz-next", box), barEl = $(".quiz-progress span", box),
      beltSvg = $(".belt-wrap .belt", box), beltLabel = $(".belt-label", box);

    function paintBelt(svg, i) {
      svg.style.setProperty("--belt", BELTS[i].cor);
      svg.style.setProperty("--belt-bar", BELTS[i].barra);
    }
    function start() {
      qs = shuffle(POOL).slice(0, TOTAL).map(function (p) {
        var order = shuffle([0, 1, 2, 3]);
        return { q: p.q, e: p.e, a: order.map(function (k) { return p.a[k]; }), c: order.indexOf(p.c) };
      });
      idx = 0; score = 0; beltIdx = 0;
      paintBelt(beltSvg, 0); beltLabel.textContent = BELTS[0].nome;
      show(box, "play"); focusBox(box);
      render();
    }
    function render() {
      var item = qs[idx];
      countEl.textContent = "Pergunta " + (idx + 1) + " de " + TOTAL;
      barEl.style.width = (idx / TOTAL * 100) + "%";
      qEl.textContent = item.q;
      fbEl.textContent = "";
      nextBtn.hidden = true;
      optsEl.innerHTML = "";
      item.a.forEach(function (txt, i) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "quiz-opt";
        b.innerHTML = '<span class="k">' + "ABCD"[i] + "</span><span></span>";
        b.lastChild.textContent = txt;
        b.addEventListener("click", function () { answer(i); });
        optsEl.appendChild(b);
      });
      qEl.focus({ preventScroll: true });
    }
    function answer(i) {
      var item = qs[idx];
      var btns = $all(".quiz-opt", optsEl);
      btns.forEach(function (b, k) { b.disabled = true; if (k === item.c) b.classList.add("is-right"); });
      if (i === item.c) {
        score++;
        var nb = Math.min(BELTS.length - 1, Math.floor(score / 2));
        if (nb > beltIdx) {
          beltIdx = nb;
          paintBelt(beltSvg, beltIdx); beltLabel.textContent = BELTS[beltIdx].nome;
          beltSvg.classList.remove("promo"); void beltSvg.getBoundingClientRect(); beltSvg.classList.add("promo");
          fbEl.innerHTML = "<strong>Acertou! Você subiu para a " + BELTS[beltIdx].nome.toLowerCase() + "!</strong> ";
        } else {
          fbEl.innerHTML = "<strong>Acertou!</strong> ";
        }
      } else {
        btns[i].classList.add("is-wrong");
        fbEl.innerHTML = "<strong>Quase.</strong> ";
      }
      fbEl.appendChild(document.createTextNode(item.e));
      barEl.style.width = ((idx + 1) / TOTAL * 100) + "%";
      nextBtn.textContent = idx + 1 < TOTAL ? "Próxima pergunta" : "Ver minha faixa";
      nextBtn.hidden = false;
      nextBtn.focus({ preventScroll: true });
    }
    nextBtn.addEventListener("click", function () {
      idx++;
      if (idx < TOTAL) render(); else end();
    });
    function end() {
      var titles = ["Faixa branca: o começo de tudo!", "Faixa azul conquistada!", "Faixa roxa conquistada!", "Faixa marrom conquistada!", "Faixa preta! Oss!"];
      var texts = [
        "Você acertou " + score + " de " + TOTAL + ". Todo mestre já foi faixa branca. Que tal começar no tatame?",
        "Você acertou " + score + " de " + TOTAL + ". Bom começo! No dojo a evolução vem com constância.",
        "Você acertou " + score + " de " + TOTAL + ". Você já entende bem o caminho. Falta só o tatame.",
        "Você acertou " + score + " de " + TOTAL + ". Muito conhecimento! Venha transformar isso em prática.",
        "Você acertou " + score + " de " + TOTAL + ". Conhece as artes marciais e os valores do Sendai. Venha treinar com a gente!"
      ];
      $(".r-title", box).textContent = titles[beltIdx];
      $(".r-text", box).textContent = texts[beltIdx];
      paintBelt($(".belt-big", box), beltIdx);
      show(box, "end");
    }
    $all('[data-action="start"]', box).forEach(function (b) { b.addEventListener("click", start); });
    games["jogo-faixas"] = { stop: function () {} };
  })();

  /* ===================== 2. Reflexo do urso ===================== */
  (function () {
    var box = $("#reflexo");
    if (!box) return;
    var ROUNDS = 10, LIFETIME = 1600;
    var arena = $(".arena", box), msg = $(".arena-msg", box);
    var hN = $(".h-n", box), hLast = $(".h-last", box), hMiss = $(".h-miss", box);
    var bestEl = $(".r-best", box);
    var timers = [], n, times, faltas, perdidos, current, shownAt, running = false;

    var MITT = '<svg viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="54" rx="40" ry="42" fill="#b8161d"/><ellipse cx="50" cy="52" rx="28" ry="30" fill="#f2ece2"/><circle cx="50" cy="52" r="13" fill="#b8161d"/><path d="M22 20 q28 -18 56 0" stroke="#141210" stroke-width="6" fill="none" stroke-linecap="round"/></svg>';
    var BAG = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0 v12" stroke="#5b544c" stroke-width="4"/><rect x="28" y="12" width="44" height="84" rx="14" fill="#141210"/><rect x="28" y="30" width="44" height="8" fill="#b8161d"/><rect x="28" y="72" width="44" height="8" fill="#b8161d"/><circle cx="50" cy="55" r="9" fill="#b8161d"/><circle cx="50" cy="55" r="4" fill="#f2ece2"/></svg>';

    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
    function clearAll() { timers.forEach(clearTimeout); timers = []; }
    function showBest() {
      var b = store("sendai-reflexo-best");
      if (b) { bestEl.hidden = false; bestEl.textContent = "Seu recorde de média: " + b + " ms"; }
    }
    function setMsg(t, warn) { msg.textContent = t; msg.classList.toggle("warn", !!warn); }

    function start() {
      clearAll();
      n = 0; times = []; faltas = 0; perdidos = 0; current = null; running = true;
      hN.textContent = "0"; hLast.textContent = "–"; hMiss.textContent = "0";
      $all(".target, .ms-pop", arena).forEach(function (el) { el.remove(); });
      show(box, "play"); focusBox(box);
      setMsg("Prepare-se…");
      later(next, 900);
    }
    function next() {
      if (!running) return;
      if (n >= ROUNDS) return end();
      setMsg("Espere o alvo…");
      later(spawn, rand(700, 2000));
    }
    function spawn() {
      if (!running) return;
      setMsg("");
      var r = arena.getBoundingClientRect();
      var pad = r.width < 500 ? 50 : 64;
      var x = rand(pad, r.width - pad), y = rand(pad, r.height - pad);
      var t = document.createElement("button");
      t.type = "button"; t.className = "target";
      t.setAttribute("aria-label", "Alvo! Toque agora");
      t.innerHTML = Math.random() < .5 ? MITT : BAG;
      t.style.left = x + "px"; t.style.top = y + "px";
      t.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); hit(t, x, y); });
      t.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hit(t, x, y); } });
      arena.appendChild(t);
      current = t;
      shownAt = performance.now();
      t.focus({ preventScroll: true });
      later(function () {
        if (current === t) { current = null; t.remove(); perdidos++; n++; hN.textContent = n; setMsg("Escapou!", true); later(next, 600); }
      }, LIFETIME);
    }
    function hit(t, x, y) {
      if (current !== t) return;
      var ms = Math.round(performance.now() - shownAt);
      current = null; times.push(ms); n++;
      hN.textContent = n; hLast.textContent = ms + " ms";
      t.classList.add("hit");
      var p = document.createElement("span"); p.className = "ms-pop"; p.textContent = ms + " ms";
      p.style.left = x + "px"; p.style.top = y + "px"; arena.appendChild(p);
      later(function () { t.remove(); p.remove(); }, 800);
      if (navigator.vibrate) navigator.vibrate(15);
      later(next, 350);
    }
    arena.addEventListener("pointerdown", function () {
      if (!running || current) return;
      if (n >= ROUNDS) return;
      faltas++; hMiss.textContent = faltas;
      clearAll();
      setMsg("Cedo demais! Espere o alvo.", true);
      later(next, 900);
    });
    function end() {
      running = false; clearAll();
      var avg = times.length ? Math.round(times.reduce(function (a, b) { return a + b; }, 0) / times.length) : 0;
      var best = times.length ? Math.min.apply(null, times) : 0;
      var title, text;
      if (!times.length) { title = "O urso escapou de todos!"; text = "Nenhum alvo acertado desta vez. Respire, foque e tente de novo."; }
      else if (avg < 320) { title = "Reflexo de faixa preta!"; text = "Velocidade impressionante. Imagine isso com técnica de Muay Thai."; }
      else if (avg < 420) { title = "Urso afiado!"; text = "Ótimo tempo de reação. Com treino, fica ainda melhor."; }
      else if (avg < 560) { title = "Bom ritmo!"; text = "Você está no caminho. Reflexo também se treina no tatame."; }
      else { title = "Continue treinando!"; text = "Reflexo se desenvolve com prática. Que tal uma aula experimental?"; }
      if (faltas) text += " Faltas por tocar cedo: " + faltas + ".";
      $(".r-title", box).textContent = title;
      $(".r-text", box).textContent = text;
      $(".s-avg", box).textContent = times.length ? avg + " ms" : "–";
      $(".s-best", box).textContent = times.length ? best + " ms" : "–";
      $(".s-hits", box).textContent = times.length + "/" + ROUNDS;
      if (times.length >= 5) {
        var prev = parseInt(store("sendai-reflexo-best") || "0", 10);
        if (!prev || avg < prev) store("sendai-reflexo-best", String(avg));
      }
      showBest();
      show(box, "end");
    }
    function stop() { if (running) { running = false; clearAll(); show(box, "start"); showBest(); } }
    $all('[data-action="start"]', box).forEach(function (b) { b.addEventListener("click", start); });
    showBest();
    games["jogo-reflexo"] = { stop: stop };
  })();

  /* ===================== 3. Fila de Sendai ===================== */
  (function () {
    var box = $("#fila");
    if (!box) return;
    var ROUNDS = [
      { n: 6, spawn: 1500, serve: 2600 },
      { n: 8, spawn: 1100, serve: 1900 },
      { n: 10, spawn: 800, serve: 1400 }
    ];
    var square = $(".square", box), queue = $(".queue", box), line = $(".line", box), sMsg = $(".square-msg", box);
    var hRound = $(".h-round", box), hServed = $(".h-served", box), hNext = $(".h-next", box), hHearts = $(".hearts", box);
    var timers = [], intervals = [], running, round, ticket, expected, spawned, served, hearts, roundServedTarget;
    var COLORS = ["#141210", "#2a2622", "#3b342d", "#4a4038"];

    function svgPerson(i) {
      var c = COLORS[i % COLORS.length];
      return '<svg viewBox="0 0 40 72" aria-hidden="true"><circle cx="20" cy="10" r="8" fill="currentColor"/>' +
        '<path d="M8 22 q12 -6 24 0 l3 26 h-6 l-1 22 h-6 l-2 -16 l-2 16 h-6 l-1 -22 h-6 z" fill="currentColor"/>' +
        '<rect x="8" y="34" width="24" height="3" fill="' + (i % 3 === 0 ? "#b8161d" : "rgba(255,255,255,.25)") + '"/></svg>';
    }
    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
    function clearAll() { timers.forEach(clearTimeout); intervals.forEach(clearInterval); timers = []; intervals = []; }
    function setMsg(t, warn) { sMsg.textContent = t; sMsg.classList.toggle("warn", !!warn); }
    function paintHud() {
      hRound.textContent = round + 1; hServed.textContent = served; hNext.textContent = expected;
      hHearts.textContent = "♥".repeat(Math.max(0, hearts)) + "♡".repeat(Math.max(0, 3 - hearts));
      hHearts.setAttribute("aria-label", hearts + " de 3 corações");
      $all(".person", square).forEach(function (p) { p.classList.toggle("is-next", +p.dataset.ticket === expected); });
    }

    function start() {
      clearAll();
      $all(".person", square).forEach(function (p) { p.remove(); });
      line.innerHTML = "";
      running = true; round = 0; ticket = 0; expected = 1; served = 0; hearts = 3;
      show(box, "play"); focusBox(box);
      paintHud();
      startRound();
    }
    function startRound() {
      var cfg = ROUNDS[round];
      spawned = 0; roundServedTarget = ticket + cfg.n;
      setMsg(round === 0 ? "As pessoas estão chegando…" : "Rodada " + (round + 1) + ": mais gente chegando!");
      paintHud();
      later(function () {
        setMsg("");
        spawnOne();
        intervals.push(setInterval(spawnOne, cfg.spawn));
        intervals.push(setInterval(serveOne, cfg.serve));
      }, 1300);
    }
    function spawnOne() {
      if (!running) return;
      var cfg = ROUNDS[round];
      if (spawned >= cfg.n) return;
      spawned++; ticket++;
      var r = square.getBoundingClientRect();
      var w = r.width, h = r.height, pos = null;
      var others = $all(".person", square).map(function (p) { return [parseFloat(p.style.left), parseFloat(p.style.top)]; });
      for (var tries = 0; tries < 30 && !pos; tries++) {
        var x = rand(40, w - 40), y = rand(90, h - 55);
        var ok = others.every(function (o) { return Math.abs(o[0] - x) > 58 || Math.abs(o[1] - y) > 70; });
        if (ok || tries === 29) pos = [x, y];
      }
      var p = document.createElement("button");
      p.type = "button"; p.className = "person";
      p.dataset.ticket = ticket;
      p.setAttribute("aria-label", "Pessoa com a senha " + ticket + ". Enviar para o fim da fila");
      p.innerHTML = svgPerson(ticket) + '<span class="ticket">' + ticket + "</span>";
      p.style.left = pos[0] + "px"; p.style.top = pos[1] + "px";
      square.appendChild(p);
      bindDrag(p);
      var me = p;
      later(function () { if (me.isConnected && me.parentNode === square) me.classList.add("impatient"); }, 5000);
      paintHud();
    }
    function serveOne() {
      if (!running) return;
      var first = line.querySelector(".q-person:not(.served)");
      if (!first) return;
      first.classList.add("served");
      var bowl = document.createElement("span"); bowl.className = "bowl"; first.appendChild(bowl);
      served++; paintHud();
      setTimeout(function () { first.remove(); }, reduceMotion ? 0 : 800);
      if (served >= roundServedTarget) {
        clearAll();
        if (round + 1 < ROUNDS.length) { round++; later(startRound, 900); }
        else later(function () { end(true); }, 900);
      }
    }
    function tryEnqueue(p) {
      var t = +p.dataset.ticket;
      if (t === expected) {
        p.remove();
        var q = document.createElement("div");
        q.className = "q-person";
        q.innerHTML = svgPerson(t) + '<span class="ticket">' + t + "</span>";
        line.appendChild(q);
        expected++;
        paintHud();
        if (navigator.vibrate) navigator.vibrate(10);
        return true;
      }
      hearts--;
      queue.classList.remove("shake"); void queue.offsetWidth; queue.classList.add("shake");
      setMsg("Furou a fila! Agora é a vez da senha " + expected + ".", true);
      later(function () { if (running) setMsg(""); }, 1800);
      paintHud();
      if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
      if (hearts <= 0) { clearAll(); later(function () { end(false); }, 600); running = false; }
      return false;
    }
    function bindDrag(p) {
      var sx, sy, st, dragging = false, moved = false, homeL, homeT, id = null;
      p.addEventListener("pointerdown", function (e) {
        if (!running) return;
        e.preventDefault();
        id = e.pointerId; p.setPointerCapture(id);
        sx = e.clientX; sy = e.clientY; st = Date.now(); moved = false; dragging = true;
        homeL = p.style.left; homeT = p.style.top;
      });
      p.addEventListener("pointermove", function (e) {
        if (!dragging || e.pointerId !== id) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 8) {
          moved = true; p.classList.add("dragging");
          p.style.position = "fixed";
        }
        if (moved) {
          p.style.left = e.clientX + "px"; p.style.top = e.clientY + "px";
          queue.classList.toggle("drop-ok", overQueue(e.clientX, e.clientY));
        }
      });
      function finish(e) {
        if (!dragging || e.pointerId !== id) return;
        dragging = false;
        queue.classList.remove("drop-ok");
        var wasMoved = moved, over = overQueue(e.clientX, e.clientY);
        p.classList.remove("dragging");
        p.style.position = ""; p.style.left = homeL; p.style.top = homeT;
        if (!running) return;
        if ((!wasMoved && Date.now() - st < 500) || (wasMoved && over)) tryEnqueue(p);
      }
      p.addEventListener("pointerup", finish);
      p.addEventListener("pointercancel", function (e) { if (dragging) { dragging = false; p.classList.remove("dragging"); p.style.position = ""; p.style.left = homeL; p.style.top = homeT; queue.classList.remove("drop-ok"); } });
      p.addEventListener("click", function (e) { if (e.detail === 0 && running) tryEnqueue(p); }); /* teclado */
    }
    function overQueue(x, y) {
      var r = queue.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top - 20 && y <= r.bottom;
    }
    function end(won) {
      running = false; clearAll();
      $(".r-title", box).textContent = won ? "Fila perfeita!" : "A fila se perdeu…";
      $(".r-text", box).textContent = won
        ? "Você organizou " + served + " pessoas, sem furar a fila, e cada uma recebeu sua porção."
        : "Você ajudou " + served + " " + (served === 1 ? "pessoa" : "pessoas") + " a receber sua porção. Na fila, respeitar a vez de cada um é o que mantém todos juntos.";
      show(box, "end");
    }
    function stop() { if (running) { running = false; clearAll(); show(box, "start"); } }
    $all('[data-action="start"]', box).forEach(function (b) { b.addEventListener("click", start); });
    games["jogo-fila"] = { stop: stop };
  })();

  /* abre a aba indicada no endereço (#faixas, #reflexo, #fila) */
  var h = (location.hash || "").replace("#", "");
  var initial = tabs.filter(function (t) { return t.getAttribute("aria-controls") === "jogo-" + h; })[0];
  if (initial) selectTab(initial);
})();
