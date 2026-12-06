/* Aplica o tema salvo antes da página aparecer (evita "piscar"). Padrão: claro (papel washi). */
(function () {
  var t = null;
  try { t = localStorage.getItem("sendai-theme"); } catch (e) {}
  document.documentElement.setAttribute("data-theme", t === "dark" ? "dark" : "light");
  document.documentElement.classList.remove("no-js");
})();
