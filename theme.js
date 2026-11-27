/* Переключатель светлой и тёмной темы. Выбор запоминается в телефоне. */
(function () {
  "use strict";
  var KEY = "bambuk_theme";
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function apply(t) {
    document.documentElement.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", t === "dark" ? "#0E0D0C" : "#FFFFFF");
  }
  var cur = get() === "dark" ? "dark" : "light";
  apply(cur);
  window.Theme = {
    current: function () { return cur; },
    toggle: function () {
      cur = cur === "dark" ? "light" : "dark"; apply(cur);
      try { localStorage.setItem(KEY, cur); } catch (e) {}
      return cur;
    }
  };
})();
