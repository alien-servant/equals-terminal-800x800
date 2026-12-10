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

/* ---- Browser page wiring (terminal.js) REMOVED in this copy ----
 * This file is the math head of equals-terminal-800x800/terminal.js,
 * copied verbatim above this line. The page wiring that fetched
 * state.json and bound index.html controls is intentionally NOT here:
 * linked-demo.js does the centers-linked wiring instead, using the
 * EqualsTerminal object below. Constants (W, H, C, SKIP) are unchanged.
 */
