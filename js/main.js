/* Dojo Sendai — interações do site */
(function () {
  "use strict";

  /* ===== Contato do dojo =====
     Preencha o número com DDI + DDD (somente dígitos), ex.: "5511999999999".
     Enquanto estiver vazio, os botões de WhatsApp levam para a página de contato. */
  var WHATSAPP = "5511992653184";
  var MSG_PADRAO = "Olá, Dojo Sendai! Gostaria de agendar uma aula experimental.";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function waLink(msg) {
    if (!WHATSAPP) return "contato.html#agendar";
    return "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg || MSG_PADRAO);
  }

  /* Links de WhatsApp */
  document.querySelectorAll("[data-wa]").forEach(function (a) {
    a.href = waLink(a.getAttribute("data-wa") || MSG_PADRAO);
    if (WHATSAPP) { a.target = "_blank"; a.rel = "noopener"; }
  });

  /* Tema claro/escuro */
  document.querySelectorAll(".theme-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("sendai-theme", next); } catch (e) {}
    });
  });

  /* Menu mobile */
  var nav = document.querySelector(".nav");
  var openBtn = document.querySelector(".menu-toggle");
  var closeBtn = document.querySelector(".nav-close");
  function setMenu(open) {
    if (!nav) return;
    nav.classList.toggle("is-open", open);
    if (openBtn) openBtn.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    if (open && closeBtn) closeBtn.focus();
  }
  if (openBtn) openBtn.addEventListener("click", function () { setMenu(true); });
  if (closeBtn) closeBtn.addEventListener("click", function () { setMenu(false); openBtn && openBtn.focus(); });
  if (nav) nav.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && nav && nav.classList.contains("is-open")) setMenu(false); });

  /* Cabeçalho sólido ao rolar (página inicial) */
  var header = document.querySelector(".site-header");
  if (document.body.classList.contains("has-hero") && header) {
    var onScroll = function () { header.classList.toggle("is-solid", window.scrollY > 60); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* Slides do hero */
  var hero = document.querySelector(".hero");
  if (hero) {
    var slides = hero.querySelectorAll(".slide");
    var texts = hero.querySelectorAll(".hero-text .t");
    var dotsWrap = hero.querySelector(".dots");
    var title = hero.querySelector("h1");
    var current = 0, timer = null, DURATION = 6500;
    hero.style.setProperty("--slide-time", DURATION / 1000 + "s");

    slides.forEach(function (_, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Mostrar imagem " + (i + 1) + " de " + slides.length);
      b.appendChild(document.createElement("span"));
      b.addEventListener("click", function () { go(i, true); });
      dotsWrap.appendChild(b);
    });
    var dots = dotsWrap.querySelectorAll("button");

    function go(i, user) {
      current = (i + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle("is-active", k === current); s.setAttribute("aria-hidden", k === current ? "false" : "true"); });
      texts.forEach(function (t, k) { t.classList.toggle("is-active", k === current); });
      dots.forEach(function (d, k) {
        d.classList.remove("is-active");
        if (k === current) { void d.offsetWidth; d.classList.add("is-active"); d.setAttribute("aria-current", "true"); }
        else d.removeAttribute("aria-current");
      });
      var h = slides[current].getAttribute("data-title");
      if (title && h) title.textContent = h;
      if (user) restart();
    }
    function restart() {
      clearInterval(timer);
      if (reduceMotion || hero.classList.contains("is-paused")) return;
      timer = setInterval(function () { go(current + 1); }, DURATION);
    }
    hero.querySelector(".slide-arrow.prev").addEventListener("click", function () { go(current - 1, true); });
    hero.querySelector(".slide-arrow.next").addEventListener("click", function () { go(current + 1, true); });
    hero.addEventListener("mouseenter", function () { hero.classList.add("is-paused"); clearInterval(timer); });
    hero.addEventListener("mouseleave", function () { hero.classList.remove("is-paused"); restart(); });
    hero.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") go(current - 1, true);
      if (e.key === "ArrowRight") go(current + 1, true);
    });
    /* toque: deslizar para os lados */
    var x0 = null;
    hero.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    hero.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) go(current + (dx < 0 ? 1 : -1), true);
      x0 = null;
    });
    go(0);
    restart();
  }

  /* Aparecer ao rolar */
  var els = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
  } else {
    els.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* Formulário de agendamento: monta a mensagem e abre o WhatsApp */
  var form = document.getElementById("form-agendar");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = new FormData(form);
      var msg = "Olá, Dojo Sendai! Meu nome é " + (f.get("nome") || "").trim() +
        ". Quero agendar uma aula experimental de " + f.get("modalidade") +
        " (" + f.get("publico") + "), de preferência no período da " + f.get("periodo") + "." +
        ((f.get("obs") || "").trim() ? " Observação: " + f.get("obs").trim() : "");
      if (!WHATSAPP) {
        var out = document.getElementById("form-aviso");
        out.hidden = false;
        out.textContent = "O número de WhatsApp do dojo ainda será adicionado. Mensagem que será enviada: “" + msg + "”";
        return;
      }
      window.open(waLink(msg), "_blank", "noopener");
    });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
