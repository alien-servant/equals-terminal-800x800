/* Equals terminal math and controls.
 *
 * Forward only: a number goes in, the math runs forward, the number
 * changes the pixel, the pixel makes the image. Nothing here runs
 * backwards and nothing decodes a picture back into a number.
 *
 * Screen: 800 x 800 = 640,000 pixels (2016-phone look: full 24-bit
 * color, clean flat shading, no glow, no HDR finishes).
 *
 * Per-pixel combinations, reused from binaryx-2000/pixel_sweep.py and
 * detail_table.py (same 450-entry detail table, same mixed-radix order):
 *   rgb cycles fastest (0..16,777,215), then detail d0, d1, d2 (0..449).
 *   C = 16,777,216 x 450 x 450 x 450 = 1,528,823,808,000,000.
 * The rendered pixel color is the equal average of the decoded 24-bit
 * color and the three detail-entry colors. That is the whole render:
 * flat, no glow, no extra effects.
 *
 * Skip math (Phase B start, as in binaryx-2000/phase_b.py):
 *   single-pixel sweep total = 640,000 pixels x C
 *     = 978,447,237,120,000,000,000  (978447237120000000000).
 * The counter starts there, skipping every pixel working by itself.
 * From that number up, M = N - SKIP is read in base C with 640,000
 * digits; digit q is pixel q's combination index. C^640,000 has
 * 9717989 digits, so counting through every full-screen
 * combination cannot finish. The counter keeps rising; any named
 * number can be drawn on demand.
 */
"use strict";

var W = 800;
var H = 800;
var PIXEL_COUNT = W * H; // 640,000
var RGB_COUNT = 16777216;
var DETAIL_COUNT = 450;
var C_NUM = 1528823808000000; // 16,777,216 x 450^3, fits in a safe integer
var C_BIG = 1528823808000000n;
var SKIP_BIG = 978447237120000000000n;
var STEP_PER_RUN = 300000000; // 1,000,000/sec x 300 sec, same as Alien Data Centers

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  var p = 2 * l - q;
  function f(t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
function rgbHex(r, g, b) {
  function h(c) {
    var s = Math.round(clamp(c, 0, 255)).toString(16);
    return s.length < 2 ? "0" + s : s;
  }
  return "#" + h(r) + h(g) + h(b);
}

var FINISHES = ["metallic", "rough", "broken glass", "matte", "glossy",
  "brushed", "cracked", "frosted", "polished", "rusted",
  "woven", "crystalline", "smoky", "iridescent", "sandy",
  "velvet", "chrome", "copper", "stone", "wood",
  "marble", "neon", "ember", "ice", "pearl",
  "obsidian", "silk", "leather", "ceramic", "glassy"];
var HUENAMES = ["crimson", "red", "orange", "amber", "yellow",
  "chartreuse", "green", "teal", "cyan", "azure",
  "blue", "violet", "magenta", "rose", "pink"];
var NEW_FINISHES = ["mud", "dirt", "honed", "leathered", "flamed",
  "satin", "patinated", "blackened", "hammered", "sandblasted",
  "mossy", "charred", "granite", "terracotta", "fluted"];
var NEW_HUENAMES = ["umber", "ochre", "sienna", "taupe", "sepia",
  "slate", "charcoal", "ivory", "coral", "lavender",
  "turquoise", "maroon", "olive", "peach", "indigo"];

function buildDetail() {
  var detail = [];
  for (var di = 0; di < 450; di++) {
    var hue = (di * 137.508) % 360;
    var rgb = hslToRgb(hue, (52 + (di % 5) * 10) / 100, (30 + (di % 7) * 6) / 100);
    var fin = di < 300 ? FINISHES[di % 30] : NEW_FINISHES[(di - 300) % 15];
    var hueName = di < 300 ? HUENAMES[Math.floor(hue / 24) % 15] : NEW_HUENAMES[Math.floor(hue / 24) % 15];
    detail.push({
      i: di,
      name: String(di + 1).padStart(3, "0") + " \u00b7 " + fin + " " + hueName,
      hex: rgbHex(rgb[0], rgb[1], rgb[2]),
      finish: fin,
      hue: Math.round(hue)
    });
  }
  detail[0].hex = "#000000";
  detail[0].name = "001 \u00b7 metallic black";
  detail[1].hex = "#ffffff";
  detail[1].name = "002 \u00b7 rough white";
  return detail;
}
var DETAIL = buildDetail();

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

/* Mixed-radix decode, same order as pixel_sweep.decode_combo. */
function decodeCombo(c) {
  var t = c;
  var rgb = t % RGB_COUNT; t = Math.floor(t / RGB_COUNT);
  var d0 = t % DETAIL_COUNT; t = Math.floor(t / DETAIL_COUNT);
  var d1 = t % DETAIL_COUNT; t = Math.floor(t / DETAIL_COUNT);
  var d2 = t % DETAIL_COUNT;
  return { rgb: rgb, d0: d0, d1: d1, d2: d2 };
}

function comboRgb(c) {
  var d = decodeCombo(c);
  var base = [(d.rgb >> 16) & 255, (d.rgb >> 8) & 255, d.rgb & 255];
  var a = hexToRgb(DETAIL[d.d0].hex);
  var b = hexToRgb(DETAIL[d.d1].hex);
  var e = hexToRgb(DETAIL[d.d2].hex);
  return [
    Math.round((base[0] + a[0] + b[0] + e[0]) / 4),
    Math.round((base[1] + a[1] + b[1] + e[1]) / 4),
    Math.round((base[2] + a[2] + b[2] + e[2]) / 4)
  ];
}

function comboInfo(c) {
  var d = decodeCombo(c);
  return {
    combo: c, rgb: d.rgb,
    rgbHex: rgbHex((d.rgb >> 16) & 255, (d.rgb >> 8) & 255, d.rgb & 255),
    detail: [DETAIL[d.d0].name, DETAIL[d.d1].name, DETAIL[d.d2].name],
    rendered: comboRgb(c)
  };
}

/* Base-C digits of M, lowest pixel first. Stops when quotient is 0,
 * so it never builds all 640,000 digits. */
function baseCDigits(M) {
  var out = [];
  var m = M;
  while (m > 0n) {
    out.push(Number(m % C_BIG));
    m = m / C_BIG;
  }
  return out;
}

/* Tone reader, following the = language rule already in the alienX
 * phone: tone letters a-z are frequency levels (a=1 ... z=26).
 * Code between two tones is jumped over and never run; it is held.
 * Z destroys the held code spans between the tones.
 * Text before the first tone runs. Text after the last tone with no
 * following tone stays held. */
function toneReader(line) {
  var tones = [], executed = [], held = [], skipped = [], destroyed = 0;
  var buf = "", seenTone = false, prevTone = null;
  function flushText() {
    if (buf === "") return;
    if (!seenTone) executed.push(buf);
    else held.push(buf);
    buf = "";
  }
  for (var i = 0; i < line.length; i++) {
    var ch = line[i];
    if (ch >= "a" && ch <= "z") {
      flushText();
      var level = ch.charCodeAt(0) - 96;
      if (prevTone !== null) {
        // Code held between prevTone and this tone is skipped.
        skipped = skipped.concat(held);
        held = [];
      }
      tones.push({ tone: ch, level: level });
      prevTone = ch;
      seenTone = true;
      if (ch === "z") {
        destroyed += held.length;
        held = [];
        destroyed += skipped.length;
        skipped = [];
      }
    } else {
      buf += ch;
    }
  }
  flushText();
  return { tones: tones, executed: executed, held: held, skipped: skipped, destroyed: destroyed };
}

/* Parse one = line. Returns a plain object the page (or a test) acts on. */
function parseEqualsLine(raw) {
  var line = String(raw || "").trim();
  var core = line.charAt(0) === "=" ? line.slice(1) : line;
  var low = core.toLowerCase();

  if (/^call(=.*)?$/.test(low)) {
    var host = "";
    var m = /^call=(.+)$/.exec(low);
    if (m) host = m[1];
    return { kind: "call", host: host };
  }
  if (/^(01)+$/.test(core)) {
    return { kind: "repetitions", repetitions: core.length / 2 };
  }
  var mp = /^pixel\s+(\d+)$/.exec(low);
  if (mp) return { kind: "pixel", pixel: parseInt(mp[1], 10) };
  var mc = /^color\s+(\d+)$/.exec(low);
  if (mc) return { kind: "color", color: parseInt(mc[1], 10) };
  var mt = /^(?:texture|tex)\s+(\d+)$/.exec(low);
  if (mt) return { kind: "texture", texture: parseInt(mt[1], 10) };
  var ms = /^set\s+(\d+)\s+(\d+)\s+(\d+)$/.exec(low);
  if (ms) return { kind: "set", pixel: parseInt(ms[1], 10), color: parseInt(ms[2], 10), texture: parseInt(ms[3], 10) };
  var mr = /^run\s+(\d+)$/.exec(low);
  if (mr) return { kind: "run", count: parseInt(mr[1], 10) };
  if (low === "clear") return { kind: "clear" };
  if (/[a-z]/.test(low)) {
    var tr = toneReader(low);
    return { kind: "tones", tones: tr.tones, executed: tr.executed, held: tr.held, skipped: tr.skipped, destroyed: tr.destroyed };
  }
  return { kind: "unknown", input: line };
}

/* Combination index for r repetitions of "01" on one pixel:
 * repetition 1 -> combo 0, repetition 2 -> combo 1, and so on.
 * The current tone level shifts the color part by (level-1)*1024,
 * wrapped inside the 24-bit color space. */
function repetitionsCombo(repetitions, toneLevel) {
  var base = repetitions - 1;
  var color = (base % RGB_COUNT + (toneLevel - 1) * 1024) % RGB_COUNT;
  var detailPart = Math.floor(base / RGB_COUNT) * RGB_COUNT;
  return detailPart + color;
}

var EqualsTerminal = {
  W: W, H: H, PIXEL_COUNT: PIXEL_COUNT, RGB_COUNT: RGB_COUNT,
  DETAIL_COUNT: DETAIL_COUNT, C: C_NUM, SKIP: SKIP_BIG,
  STEP_PER_RUN: STEP_PER_RUN, DETAIL: DETAIL,
  decodeCombo: decodeCombo, comboRgb: comboRgb, comboInfo: comboInfo,
  baseCDigits: baseCDigits, toneReader: toneReader,
  parseEqualsLine: parseEqualsLine, repetitionsCombo: repetitionsCombo
};
if (typeof module !== "undefined" && module.exports) module.exports = EqualsTerminal;

/* ---- Browser page wiring (only runs where document exists) ---- */
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var canvas = document.getElementById("screen");
    var ctx = canvas.getContext("2d");
    var viewCanvas = document.getElementById("viewport");
    var viewCtx = viewCanvas.getContext("2d");
    var imageData = ctx.createImageData(W, H);
    var data = imageData.data;
    var currentCombo = new Float64Array(PIXEL_COUNT); // all 0 at start
    var activeQs = new Set();
    var dirtyRows = new Set();
    var cursor = 0;
    var toneLevel = 1;
    var toneLetter = "a";
    var heldCode = [];
    var displayCount = SKIP_BIG;
    var ticking = true;
    var lastSync = null;

    function writePixel(q, combo) {
      var rgb = comboRgb(combo);
      var o = q * 4;
      data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
      currentCombo[q] = combo;
      dirtyRows.add(Math.floor(q / W));
    }
    function flushRows() {
      dirtyRows.forEach(function (y) {
        ctx.putImageData(imageData, 0, 0, 0, y, W, 1);
      });
      dirtyRows.clear();
    }
    /* Draw the whole buffer in slices so the page stays usable. */
    function renderAllChunked() {
      var y = 0;
      (function slice() {
        var end = Math.min(H, y + 40);
        for (; y < end; y++) ctx.putImageData(imageData, 0, 0, 0, y, W, 1);
        if (y < H) requestAnimationFrame(slice);
      })();
    }
    /* Set pixels from the shared count: only nonzero base-C digits
     * change anything; every other pixel stays in state 0. */
    function drawFromCount(count) {
      var M = count - SKIP_BIG;
      if (M < 0n) M = 0n;
      var digits = baseCDigits(M);
      var nextActive = new Set();
      for (var q = 0; q < digits.length; q++) {
        nextActive.add(q);
        if (currentCombo[q] !== digits[q]) writePixel(q, digits[q]);
      }
      activeQs.forEach(function (q) {
        if (!nextActive.has(q) && currentCombo[q] !== 0) writePixel(q, 0);
      });
      activeQs = nextActive;
      flushRows();
    }
    function updateYen() {
      document.getElementById("yenLine").textContent =
        "\u00a501 = 01 \u00d7 " + displayCount.toString();
      document.getElementById("countLine").textContent =
        "Count: " + displayCount.toString() +
        " \u00b7 pixels above the skip: " + (displayCount - SKIP_BIG).toString() +
        (lastSync ? " \u00b7 last shared sync: " + lastSync : " \u00b7 last shared sync: not loaded yet");
    }
    function log(msg) {
      var el = document.getElementById("log");
      el.textContent += msg + "\n";
      el.scrollTop = el.scrollHeight;
    }
    function showPixel(q) {
      var info = comboInfo(currentCombo[q]);
      document.getElementById("pixelInfo").textContent =
        "Pixel " + q + " (x=" + (q % W) + ", y=" + Math.floor(q / W) + ") \u00b7 cursor here \u00b7 combo " +
        info.combo + " \u00b7 color " + info.rgbHex + " \u00b7 detail: " + info.detail.join(" + ") +
        " \u00b7 shown RGB(" + info.rendered.join(", ") + ")";
    }
    function setCursor(q) {
      cursor = Math.max(0, Math.min(PIXEL_COUNT - 1, q));
      showPixel(cursor);
    }
    function applyRepetitions(r) {
      var combo = repetitionsCombo(r, toneLevel);
      writePixel(cursor, combo);
      flushRows();
      var info = comboInfo(combo);
      log("=01 x " + r + " -> pixel " + cursor + " combo " + combo +
        " color " + info.rgbHex + " detail: " + info.detail.join(" + ") +
        " (tone " + toneLetter.toUpperCase() + " level " + toneLevel + ")");
      showPixel(cursor);
    }
    function applyParsed(p, raw) {
      if (p.kind === "repetitions") { applyRepetitions(p.repetitions); return; }
      if (p.kind === "pixel") { setCursor(p.pixel); log("Cursor moved to pixel " + cursor + "."); return; }
      if (p.kind === "color") {
        if (p.color < 0 || p.color >= RGB_COUNT) { log("Color must be 0 to 16777215."); return; }
        var cur = decodeCombo(currentCombo[cursor]);
        var combo = cur.d2 * DETAIL_COUNT * DETAIL_COUNT * RGB_COUNT +
          cur.d1 * DETAIL_COUNT * RGB_COUNT + cur.d0 * RGB_COUNT + p.color;
        writePixel(cursor, combo); flushRows(); showPixel(cursor);
        log("Pixel " + cursor + " color set to " + p.color + ".");
        return;
      }
      if (p.kind === "texture") {
        if (p.texture < 0 || p.texture >= DETAIL_COUNT) { log("Texture must be 0 to 449."); return; }
        var cur2 = decodeCombo(currentCombo[cursor]);
        var combo2 = cur2.d2 * DETAIL_COUNT * DETAIL_COUNT * RGB_COUNT +
          cur2.d1 * DETAIL_COUNT * RGB_COUNT + p.texture * RGB_COUNT + cur2.rgb;
        writePixel(cursor, combo2); flushRows(); showPixel(cursor);
        log("Pixel " + cursor + " first detail set to " + p.texture + " (" + DETAIL[p.texture].name + ").");
        return;
      }
      if (p.kind === "set") {
        if (p.pixel >= PIXEL_COUNT || p.color >= RGB_COUNT || p.texture >= DETAIL_COUNT) {
          log("Out of range: pixel 0-799999, color 0-16777215, texture 0-449."); return;
        }
        var combo3 = p.texture * DETAIL_COUNT * DETAIL_COUNT * RGB_COUNT + p.color;
        writePixel(p.pixel, combo3); flushRows(); setCursor(p.pixel);
        log("Pixel " + p.pixel + " set to color " + p.color + ", texture " + p.texture + ".");
        return;
      }
      if (p.kind === "run") {
        var n = Math.min(p.count, 10000);
        for (var i = 0; i < n; i++) {
          var c = repetitionsCombo(i + 1, toneLevel);
          writePixel(cursor + i, c);
        }
        flushRows();
        log("=run " + n + ": " + n + " pixels set one after another from pixel " + cursor + ".");
        setCursor(cursor + n - 1);
        return;
      }
      if (p.kind === "clear") {
        for (var q = 0; q < PIXEL_COUNT; q++) { currentCombo[q] = 0; }
        for (var o = 0; o < data.length; o += 4) { data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 255; }
        activeQs = new Set();
        renderAllChunked();
        setCursor(0);
        log("Screen cleared: every pixel back to combo 0.");
        return;
      }
      if (p.kind === "tones") {
        heldCode = heldCode.concat(p.held);
        if (p.destroyed) log("Z destroyed " + p.destroyed + " held code span(s).");
        if (p.skipped.length) log("Skipped between tones (not run): " + JSON.stringify(p.skipped));
        p.tones.forEach(function (tn) { setTone(tn.tone, true); });
        var runText = p.executed.join("");
        if (/^(01)+$/.test(runText)) {
          applyRepetitions(runText.length / 2);
        } else if (runText) {
          log("Ran before the tones: " + JSON.stringify(runText));
        }
        return;
      }
      if (p.kind === "call") { sendCall(p.host || null); return; }
      log("Unknown = line: " + raw);
    }
    function setTone(letter, quiet) {
      toneLetter = letter;
      toneLevel = letter.charCodeAt(0) - 96;
      document.querySelectorAll(".tones button").forEach(function (b) {
        b.classList.toggle("active", b.dataset.tone === letter);
      });
      document.getElementById("toneLine").textContent =
        "Tone " + letter.toUpperCase() + " \u00b7 level " + toneLevel +
        " \u00b7 held code spans: " + heldCode.length;
      if (letter === "z") {
        var n = heldCode.length;
        heldCode = [];
        if (!quiet && n) log("Z destroyed " + n + " held code span(s).");
      }
      if (!quiet) log("Tone " + letter.toUpperCase() + " level " + toneLevel + ". Next = code is shifted by this tone.");
    }

    /* =call: one real browser POST carrying the = packet as data.
     * A web page cannot send UDP, cannot transmit radio, and cannot
     * make calls or texts without a carrier or host phone app.
     * The real result (or the real failure) is shown plainly. */
    function sendCall(hostFromLine) {
      var hostInput = document.getElementById("ipField");
      var host = (hostFromLine || hostInput.value || "").trim();
      var result = document.getElementById("callResult");
      if (!host) { result.textContent = "=call needs an IP or host in the box first."; return; }
      var url = /^https?:\/\//i.test(host) ? host : "http://" + host;
      result.textContent = "=call sending one POST to " + url + " ...";
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packet: "=call", yen: displayCount.toString(),
          tone: toneLetter, toneLevel: toneLevel, cursor: cursor
        })
      }).then(function (resp) {
        result.textContent = "=call got HTTP " + resp.status + " from " + url +
          ". That is the real answer from that address; no radio was used.";
        log("=call -> " + url + " HTTP " + resp.status);
      }).catch(function (err) {
        result.textContent = "=call failed to " + url + ": " + err.message +
          ". Nothing was sent by radio. The address did not answer the web request.";
        log("=call failed -> " + url + ": " + err.message);
      });
    }

    document.getElementById("runEq").addEventListener("click", function () {
      var raw = document.getElementById("eqInput").value;
      log("> " + raw);
      applyParsed(parseEqualsLine(raw), raw);
    });
    document.getElementById("eqInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") document.getElementById("runEq").click();
    });
    document.querySelectorAll(".tones button").forEach(function (b) {
      b.addEventListener("click", function () { setTone(b.dataset.tone, false); });
    });
    document.getElementById("callBtn").addEventListener("click", function () { sendCall(null); });
    document.getElementById("saveIpBtn").addEventListener("click", function () {
      var v = document.getElementById("ipField").value.trim();
      try { localStorage.setItem("equals-terminal-ip", v); } catch (e) {}
      document.getElementById("callResult").textContent = "IP saved on this device only: " + v;
    });
    document.getElementById("pauseBtn").addEventListener("click", function () {
      ticking = !ticking;
      document.getElementById("pauseBtn").textContent = ticking ? "Pause \u00a501 tick" : "Resume \u00a501 tick";
    });
    document.getElementById("stepBtn").addEventListener("click", function () {
      displayCount += 1000000n; drawFromCount(displayCount); updateYen();
    });
    document.getElementById("drawBtn").addEventListener("click", function () {
      var v = document.getElementById("drawInput").value.trim();
      try {
        var n = BigInt(v);
        if (n < SKIP_BIG) { log("Draw number must be at or above the skip number."); return; }
        displayCount = n; drawFromCount(displayCount); updateYen();
        log("Drew number " + n.toString() + " on the screen.");
      } catch (e) { log("That is not a whole number."); }
    });
    document.getElementById("viewportBtn").addEventListener("click", function () {
      var vx = Math.max(0, Math.min(W - 100, parseInt(document.getElementById("vx").value || "0", 10) || 0));
      var vy = Math.max(0, Math.min(H - 80, parseInt(document.getElementById("vy").value || "0", 10) || 0));
      flushRows();
      viewCtx.imageSmoothingEnabled = false;
      viewCtx.drawImage(canvas, vx, vy, 100, 80, 0, 0, 400, 320);
      log("Viewport: x " + vx + " to " + (vx + 100) + ", y " + vy + " to " + (vy + 80) + ", shown 4x.");
    });
    canvas.addEventListener("click", function (e) {
      var r = canvas.getBoundingClientRect();
      var x = Math.floor((e.clientX - r.left) / r.width * W);
      var y = Math.floor((e.clientY - r.top) / r.height * H);
      setCursor(y * W + x);
      log("Clicked pixel " + cursor + " (x=" + x + ", y=" + y + "). Cursor moved there.");
    });

    /* Start: fill black (combo 0 everywhere), draw in slices. */
    for (var o = 0; o < data.length; o += 4) { data[o + 3] = 255; }
    renderAllChunked();
    setCursor(0);
    setTone("a", true);
    try {
      var saved = localStorage.getItem("equals-terminal-ip");
      if (saved) document.getElementById("ipField").value = saved;
    } catch (e) {}

    /* Shared sync: state.json is the count the workflow advances.
     * The page tick below is a browser display tick from that sync,
     * not a measured machine speed. */
    fetch("state.json").then(function (r) { return r.json(); }).then(function (s) {
      var n = BigInt(s.count);
      if (n > displayCount) displayCount = n;
      lastSync = s.last_advance_utc || "unknown";
      updateYen(); drawFromCount(displayCount);
    }).catch(function () { updateYen(); });

    setInterval(function () {
      if (!ticking) return;
      displayCount += 100000n; // 1,000,000 per second, in 100 ms steps
      drawFromCount(displayCount);
      updateYen();
    }, 100);
    updateYen();
  });
}
