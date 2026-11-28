/* Загрузка товаров: таблица Google (CSV) -> копия в памяти телефона -> тестовые данные. */
(function () {
  "use strict";
  var CFG = window.SITE_CONFIG || {};
  var KEY = "bambuk_products_v1";
  var ORDER = ["id", "name", "cat", "sub", "weight", "shelf", "temp", "desc", "protein", "fat", "carbs", "kcal", "comp", "chips", "allerg", "stor", "cook", "photo", "show"];
  var MAP = { "код": "id", "код товара": "id", "артикул": "id", "название": "name", "наименование": "name", "категория": "cat", "группа": "cat", "подзаголовок": "sub",
    "вес": "weight", "в упаковке": "weight", "срок годности": "shelf", "температура хранения": "temp", "описание": "desc", "белки": "protein",
    "жиры": "fat", "углеводы": "carbs", "ккал": "kcal", "калории": "kcal", "калорийность": "kcal", "состав": "comp", "ингредиенты": "chips", "значки": "chips",
    "аллергены": "allerg", "условия хранения": "stor", "как приготовить": "cook", "фото": "photo", "показывать": "show" };

  function norm(h) { return (h || "").split(",")[0].trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " "); }

  /* Колонки с кыргызским текстом называются как обычные, плюс «(КЫР)»: например «Название (КЫР)». Если перевода нет, на сайте показывается русский текст. */
  var KY_FIELDS = { name: 1, cat: 1, sub: 1, weight: 1, shelf: 1, desc: 1, comp: 1, chips: 1, allerg: 1, stor: 1, cook: 1 };
  function keyFor(h) {
    var n = norm(h);
    if (MAP[n]) return MAP[n];
    var m = /^(.+?)\s*[(\[]\s*(кыр[а-яa-z]*|кг|kgz|kg|ky|kyr[a-z]*)\s*[)\]]$/.exec(n);
    if (m && MAP[m[1]] && KY_FIELDS[MAP[m[1]]]) return MAP[m[1]] + "_ky";
    return null;
  }

  function parseCSV(text) {
    text = text.replace(/^﻿/, "");
    var first = text.split(/\r?\n/)[0] || "";
    var delim = (first.split(";").length > first.split(",").length) ? ";" : ",";
    var rows = [], row = [], cur = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  /* Колонки ищутся по названию. Если название непонятное (опечатка), берётся колонка на том же месте, что в шаблоне. */
  function headerKeys(head) {
    var keys = head.map(keyFor), used = {}, guessed = [];
    keys.forEach(function (k) { if (k) used[k] = 1; });
    head.forEach(function (h, i) {
      if (!keys[i] && norm(h) && ORDER[i] && !used[ORDER[i]]) { keys[i] = ORDER[i]; used[ORDER[i]] = 1; guessed.push(h); }
    });
    return { keys: keys, guessed: guessed, has: used };
  }

  function photoUrl(u) {
    u = (u || "").trim();
    if (!u) return "";
    var m = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u) || /drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([\w-]+)/.exec(u);
    if (m) return "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=w900";
    return /^(https:\/\/|photos\/)/.test(u) ? u : "";
  }

  function analyze(rows) {
    var res = { products: [], issues: [], hidden: 0, guessed: [] };
    function add(level, row, text) { res.issues.push({ level: level, row: row, text: text }); }
    if (!rows.length) { add("error", 0, "Таблица пустая."); return res; }
    var hk = headerKeys(rows[0]);
    res.guessed = hk.guessed;
    hk.guessed.forEach(function (g) { add("warn", 1, "Название колонки «" + g + "» не распознано, оно принято по месту в шаблоне. Лучше вернуть название из шаблона."); });
    if (!hk.has.id) add("error", 1, "Нет колонки «Код»: товары не будут показаны.");
    if (!hk.has.name) add("error", 1, "Нет колонки «Название»: товары не будут показаны.");
    if (!hk.has.id || !hk.has.name) return res;
    var seen = {};
    for (var r = 1; r < rows.length; r++) {
      var p = {}, any = false, n = r + 1;
      hk.keys.forEach(function (k, i) { var v = (rows[r][i] || "").trim(); if (v) any = true; if (k) p[k] = v; });
      if (!any) continue;
      if (!p.id || !p.name) { add("error", n, "Не заполнен " + (!p.id ? "«Код»" : "«Название»") + ": товар не будет показан."); continue; }
      var low = p.id.toLowerCase();
      if (seen[low]) { add("error", n, "Код «" + p.id + "» уже есть в строке " + seen[low] + ": эта строка игнорируется."); continue; }
      seen[low] = n;
      if (/^(нет|no|0|скрыть|-)$/i.test(p.show || "")) { res.hidden++; continue; }
      if (!/^[a-z0-9][a-z0-9_-]*$/i.test(p.id)) add("warn", n, "Код «" + p.id + "» лучше писать латиницей без пробелов (иначе QR получится длиннее).");
      if (p.id.length > 40) add("warn", n, "Код «" + p.id + "» слишком длинный, QR получится плотным.");
      ["protein", "fat", "carbs", "kcal"].forEach(function (k) {
        if (p[k] && !/^\d+([.,]\d+)?$/.test(p[k])) add("warn", n, "«" + p.name + "»: в колонке КБЖУ должно быть число, а там «" + p[k] + "».");
      });
      if (p.photo && !photoUrl(p.photo)) add("warn", n, "«" + p.name + "»: ссылка на фото не подойдёт. Нужна ссылка https:// или ссылка Google Диска.");
      res.products.push(p);
    }
    if (!res.products.length) add("error", 0, "Нет ни одного товара для показа.");
    return res;
  }
  function toProducts(rows) { return analyze(rows).products; }

  function fromCache() { try { var j = localStorage.getItem(KEY); return j ? JSON.parse(j) : null; } catch (e) { return null; } }
  function toCache(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} }
  function fetchText(url, ms) {
    return new Promise(function (res, rej) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; rej(new Error("timeout")); } }, ms);
      fetch(url, { cache: "no-store" }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status); return r.text();
      }).then(function (x) { if (!done) { done = true; clearTimeout(t); res(x); } })
        .catch(function (e) { if (!done) { done = true; clearTimeout(t); rej(e); } });
    });
  }

  /* onData(list, source) вызывается 1-2 раза: source = demo | cache | live | error */
  window.Store = {
    load: function (onData) {
      if (!CFG.SHEET_CSV_URL) { onData((window.FALLBACK_PRODUCTS || []).filter(function (p) { return !/^(нет|no|0|скрыть|-)$/i.test(p.show || ""); }), "static"); return; }
      var cached = fromCache();
      if (cached) onData(cached, "cache");
      fetchText(CFG.SHEET_CSV_URL, 8000).then(function (txt) {
        var list = toProducts(parseCSV(txt));
        if (!list.length) throw new Error("empty");
        toCache(list); onData(list, "live");
      }).catch(function () { if (!cached) onData([], "error"); });
    },
    parseCSV: parseCSV, toProducts: toProducts, analyze: analyze, photoUrl: photoUrl, fetchText: fetchText
  };
})();
