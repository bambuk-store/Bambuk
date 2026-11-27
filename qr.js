/* Минимальный генератор QR-кодов (байтовый режим, коррекция ошибок Q, версии 1-10). Без внешних библиотек. */
(function (global) {
  "use strict";
  var ECC_PER_BLOCK = [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24];
  var NUM_BLOCKS = [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8];
  var FORMAT_Q = 3;

  function alignPositions(ver) {
    if (ver === 1) return [];
    var n = Math.floor(ver / 7) + 2, size = ver * 4 + 17;
    var step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    var res = [6];
    for (var pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }
  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) { var n = Math.floor(ver / 7) + 2; r -= (25 * n - 10) * n - 55; if (ver >= 7) r -= 36; }
    return r;
  }
  function dataCodewords(ver) {
    return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];
  }
  function gmul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; }
    return z;
  }
  function rsDivisor(deg) {
    var res = []; for (var i = 0; i < deg - 1; i++) res.push(0); res.push(1);
    var root = 1;
    for (i = 0; i < deg; i++) {
      for (var j = 0; j < res.length; j++) { res[j] = gmul(res[j], root); if (j + 1 < res.length) res[j] ^= res[j + 1]; }
      root = gmul(root, 2);
    }
    return res;
  }
  function rsRemainder(data, div) {
    var res = div.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ res.shift(); res.push(0);
      div.forEach(function (c, i) { res[i] ^= gmul(c, f); });
    });
    return res;
  }
  function utf8(str) { return Array.prototype.slice.call(new TextEncoder().encode(str)); }

  function encodeData(bytes) {
    for (var ver = 1; ver <= 10; ver++) {
      var cap = dataCodewords(ver), ccBits = ver < 10 ? 8 : 16;
      var need = 4 + ccBits + bytes.length * 8;
      if (need <= cap * 8) return { ver: ver, bits: buildBits(bytes, ver, cap, ccBits) };
    }
    throw new Error("Слишком длинная ссылка для QR");
  }
  function buildBits(bytes, ver, cap, ccBits) {
    var bits = [];
    function put(v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); }
    put(4, 4); put(bytes.length, ccBits); bytes.forEach(function (b) { put(b, 8); });
    var total = cap * 8;
    put(0, Math.min(4, total - bits.length));
    while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < total; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var out = [];
    for (var i = 0; i < bits.length; i += 8) { var v = 0; for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; out.push(v); }
    return out;
  }
  function addEccAndInterleave(data, ver) {
    var nb = NUM_BLOCKS[ver], eccLen = ECC_PER_BLOCK[ver], raw = Math.floor(rawModules(ver) / 8);
    var shortCount = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen), blocks = [], k = 0;
    for (var i = 0; i < nb; i++) {
      var len = shortLen - eccLen + (i < shortCount ? 0 : 1);
      var dat = data.slice(k, k + len); k += len;
      var ecc = rsRemainder(dat, div);
      if (i < shortCount) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var res = [];
    for (i = 0; i < blocks[0].length; i++)
      for (var j = 0; j < nb; j++)
        if (i !== shortLen - eccLen || j >= shortCount) res.push(blocks[j][i]);
    return res;
  }

  function makeMatrix(ver) {
    var size = ver * 4 + 17, m = [], f = [];
    for (var y = 0; y < size; y++) { m.push(new Array(size).fill(false)); f.push(new Array(size).fill(false)); }
    function set(x, y, v) { m[y][x] = v; f[y][x] = true; }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
    }
    function align(cx, cy) {
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    for (var i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var ap = alignPositions(ver), n = ap.length;
    for (i = 0; i < n; i++) for (var j = 0; j < n; j++)
      if (!((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0))) align(ap[i], ap[j]);
    drawFormat(m, f, size, 0, true);
    if (ver >= 7) drawVersion(m, f, size, ver);
    return { m: m, f: f, size: size };
  }
  function drawFormat(m, f, size, mask, reserveOnly) {
    var data = (FORMAT_Q << 3) | mask, rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var bits = ((data << 10) | rem) ^ 0x5412;
    function bit(i) { return ((bits >>> i) & 1) !== 0; }
    function set(x, y, v) { m[y][x] = v; f[y][x] = true; }
    for (i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  }
  function drawVersion(m, f, size, ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    var bits = (ver << 12) | rem;
    for (i = 0; i < 18; i++) {
      var v = ((bits >>> i) & 1) !== 0, a = size - 11 + (i % 3), b = Math.floor(i / 3);
      m[b][a] = v; f[b][a] = true; m[a][b] = v; f[a][b] = true;
    }
  }
  function placeData(mx, codewords) {
    var size = mx.size, i = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!mx.f[y][x] && i < codewords.length * 8) {
          mx.m[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++;
        }
      }
    }
  }
  function applyMask(mx, mask) {
    var size = mx.size;
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      if (mx.f[y][x]) continue;
      var inv;
      switch (mask) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = x * y % 2 + x * y % 3 === 0; break;
        case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
        default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
      if (inv) mx.m[y][x] = !mx.m[y][x];
    }
  }
  function penalty(m, size) {
    var p = 0, y, x, run, i;
    function line(get) {
      var runC = 1, hist = [];
      for (i = 1; i < size; i++) {
        if (get(i) === get(i - 1)) runC++; else { if (runC >= 5) p += runC - 2; runC = 1; }
      }
      if (runC >= 5) p += runC - 2;
      var s = ""; for (i = 0; i < size; i++) s += get(i) ? "1" : "0";
      var pats = ["10111010000", "00001011101"];
      pats.forEach(function (pt) { var idx = -1; while ((idx = s.indexOf(pt, idx + 1)) !== -1) p += 40; });
    }
    for (y = 0; y < size; y++) (function (yy) { line(function (k) { return m[yy][k]; }); })(y);
    for (x = 0; x < size; x++) (function (xx) { line(function (k) { return m[k][xx]; }); })(x);
    for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) {
      var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
    }
    var dark = 0; for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (m[y][x]) dark++;
    var total = size * size, k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    p += Math.max(0, k) * 10;
    return p;
  }

  function encode(text) {
    var bytes = utf8(text), enc = encodeData(bytes), ver = enc.ver;
    var cw = addEccAndInterleave(enc.bits, ver), best = null;
    for (var mask = 0; mask < 8; mask++) {
      var mx = makeMatrix(ver);
      placeData(mx, cw); applyMask(mx, mask); drawFormat(mx.m, mx.f, mx.size, mask);
      var pen = penalty(mx.m, mx.size);
      if (!best || pen < best.pen) best = { pen: pen, m: mx.m, size: mx.size };
    }
    return { size: best.size, modules: best.m };
  }

  function toCanvas(canvas, text, scale) {
    var q = encode(text), border = 4, px = (q.size + border * 2) * scale;
    canvas.width = px; canvas.height = px;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, px, px); ctx.fillStyle = "#000";
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++)
      if (q.modules[y][x]) ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
  }
  function toSVG(text) {
    var q = encode(text), border = 4, n = q.size + border * 2, d = "";
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++)
      if (q.modules[y][x]) d += "M" + (x + border) + "," + (y + border) + "h1v1h-1z";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + " " + n + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }
  global.QR = { encode: encode, toCanvas: toCanvas, toSVG: toSVG };
  if (typeof module !== "undefined") module.exports = global.QR;
})(typeof window !== "undefined" ? window : globalThis);
