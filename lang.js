/* Язык сайта: русский или кыргызский. Выбор запоминается в телефоне. */
(function () {
  "use strict";
  var KEY = "bambuk_lang";
  var S = {
    ru: {
      loading: "Загрузка…", lang: "Язык", back: "← Все товары", title: "Полуфабрикаты", search: "Найти товар", all: "Все",
      none: "Ничего не найдено", loadErr: "Не удалось загрузить товары. Проверьте интернет и ", reload: "обновите страницу",
      notFound: "Такого товара нет. ", openCatalog: "Открыть каталог", catalog: "Каталог",
      cook: "Способ приготовления:", comp: "Состав:", store: "Срок годности и условия хранения:",
      shelf: "До {0}.", temp: "Хранить при температуре {0}.",
      nutr: "Пищевая ценность на 100 г", protein: "Белки, г", fat: "Жиры, г", carbs: "Углеводы, г", kcal: "ккал",
      chips: "Состав", allerg: "Аллергены", themeLight: "Включить светлую тему", themeDark: "Включить тёмную тему"
    },
    ky: {
      loading: "Жүктөлүүдө…", lang: "Тил", back: "← Каталог", title: "Жарым фабрикаттар", search: "Товар издөө", all: "Баары",
      none: "Эч нерсе табылган жок", loadErr: "Товарлар жүктөлгөн жок. Интернетти текшериңиз жана ", reload: "баракчаны жаңыртыңыз",
      notFound: "Мындай товар жок. ", openCatalog: "Каталогду ачуу", catalog: "Каталог",
      cook: "Бышыруу ыкмасы:", comp: "Курамы:", store: "Жарактуулук мөөнөтү жана сактоо шарттары:",
      shelf: "Жарактуулук мөөнөтү: {0}.", temp: "Сактоо температурасы: {0}.",
      nutr: "Тамактык баалуулугу, 100 г үчүн", protein: "Белоктор, г", fat: "Майлар, г", carbs: "Углеводдор, г", kcal: "ккал",
      chips: "Курамы", allerg: "Аллергендер", themeLight: "Жарык теманы күйгүзүү", themeDark: "Караңгы теманы күйгүзүү"
    }
  };
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  var cur = get();
  if (cur !== "ru" && cur !== "ky") cur = /^ky/i.test(navigator.language || "") ? "ky" : "ru";
  document.documentElement.lang = cur;
  window.Lang = {
    current: function () { return cur; },
    set: function (l) {
      if (l !== "ru" && l !== "ky") return;
      cur = l; document.documentElement.lang = l;
      try { localStorage.setItem(KEY, l); } catch (e) {}
    },
    /* надпись интерфейса; {0} заменяется на значение a */
    t: function (k, a) { var s = S[cur][k] || S.ru[k] || k; return a === undefined ? s : s.replace("{0}", a); },
    /* поле товара на текущем языке; если перевода нет, берётся русский текст */
    pick: function (p, k) { return (cur === "ky" && p[k + "_ky"]) ? p[k + "_ky"] : (p[k] || ""); }
  };
})();
