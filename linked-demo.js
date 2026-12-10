"use strict";
/* Linked demo wiring for the = terminal + Alien Data Centers.
 * Math comes only from linked-terminal.js (EqualsTerminal, copied
 * from equals-terminal-800x800/terminal.js). No new constants here
 * except the centers' own: BLOCK_SIZE 10,000,000, 12 centers,
 * STEP 300,000,000 — the same numbers as the centers' advance_state.py.
 * Forward only: a number goes in, the math runs forward, the number
 * changes the pixel, the pixel makes the image.
 */

var BLOCK_SIZE = 10000000;
var STEP = 300000000;
var N_CENTERS = 12;
var SKIP = EqualsTerminal.SKIP; // 978447237120000000000n
var C_BIG = 1528823808000000n;

function makeFallbackState() {
  var centers = [];
  for (var k = 1; k <= N_CENTERS; k++) {
    centers.push({ center: k, block_index: k - 1, position: 0, completed_blocks: 0 });
  }
  return { block_size: BLOCK_SIZE, advance_per_run_per_center: 250000,
    centers: centers, combined_covered: 0, run_count: 0,
    last_advance_utc: null, history: [] };
}

var state = makeFallbackState();
var stateSource = "embedded copy (fetch not run yet)";
var cursor = 0;
var currentCombo = new Float64Array(EqualsTerminal.PIXEL_COUNT);
var activeQs = new Set();
var dirtyRows = new Set();
var prevDigits = [];
var prevSwatch = {};
var lastCombined = 0;

function el(id) { return document.getElementById(id); }
function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function rgbCss(rgb) { return "rgb(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ")"; }
function centerAbs(c) { return c.block_index * BLOCK_SIZE + c.position; }
function combinedCovered() {
  var sum = 0;
  state.centers.forEach(function (c) {
    sum += c.completed_blocks * BLOCK_SIZE + c.position;
  });
  return sum;
}

/* --- Canvas buffer: same chunked drawing as terminal.js --- */
var canvas, ctx, imageData, data;
function writePixel(q, combo) {
  var rgb = EqualsTerminal.comboRgb(combo);
  var o = q * 4;
  data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = 255;
  currentCombo[q] = combo;
  dirtyRows.add(Math.floor(q / EqualsTerminal.W));
}
function flushRows() {
  dirtyRows.forEach(function (y) {
    ctx.putImageData(imageData, 0, 0, 0, y, EqualsTerminal.W, 1);
  });
  dirtyRows.clear();
}
function renderAllChunked() {
  var y = 0, H = EqualsTerminal.H, W = EqualsTerminal.W;
  (function slice() {
    var end = Math.min(H, y + 40);
    for (; y < end; y++) ctx.putImageData(imageData, 0, 0, 0, y, W, 1);
    if (y < H) requestAnimationFrame(slice);
  })();
}
function drawFromM(M) {
  var digits = EqualsTerminal.baseCDigits(M);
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
  return digits;
}
function digitsChanged(a, b) {
  var out = [], len = Math.max(a.length, b.length);
  for (var q = 0; q < len; q++) {
    var av = q < a.length ? a[q] : 0, bv = q < b.length ? b[q] : 0;
    if (av !== bv) out.push({ q: q, before: av, after: bv });
  }
  return out;
}

/* --- Centers table + swatches --- */
function renderCenters(changedList) {
  var html = "";
  state.centers.forEach(function (c) {
    var abs = centerAbs(c);
    var start = c.block_index * BLOCK_SIZE, end = start + BLOCK_SIZE - 1;
    var sw = EqualsTerminal.comboRgb(abs % 1528823808000000);
    var swCss = rgbCss(sw);
    var changed = changedList && changedList.indexOf(c.center) !== -1;
    html += "<tr" + (changed ? " class=\"changed-row\"" : "") + "><td>Center " + c.center + "</td>" +
      "<td>#" + fmt(c.block_index) + "</td><td>" + fmt(start) + " – " + fmt(end) + "</td>" +
      "<td>" + fmt(c.position) + " / " + fmt(BLOCK_SIZE) + "</td>" +
      "<td>" + c.completed_blocks + "</td>" +
      "<td>" + fmt(abs) + "</td>" +
      "<td><span class=\"swatch\" style=\"background:" + swCss + "\" title=\"combo " + fmt(abs) + "\"></span> " +
      rgbCss(sw) + "</td></tr>";
  });
  el("centerRows").innerHTML = html;
  var combined = combinedCovered();
  var N = SKIP + BigInt(combined);
  el("combinedLine").textContent = "Combined covered: " + fmt(combined) +
    "  ·  Terminal number N = SKIP + combined = " + N.toString() +
    "  ·  ¥01 = 01 × " + N.toString();
  el("syncLine").textContent = "Centers state source: " + stateSource +
    "  ·  last shared advance: " + (state.last_advance_utc || "never") +
    "  ·  run count in file: " + (state.run_count || 0);
  return combined;
}
function swatchChangedCenters() {
  var changed = [];
  state.centers.forEach(function (c) {
    var abs = centerAbs(c);
    var css = rgbCss(EqualsTerminal.comboRgb(abs % 1528823808000000));
    if (prevSwatch[c.center] !== undefined && prevSwatch[c.center] !== css) changed.push(c.center);
    prevSwatch[c.center] = css;
  });
  return changed;
}
function log(msg) {
  var l = el("log");
  l.textContent += msg + "\n";
  l.scrollTop = l.scrollHeight;
}
function showPixel(q) {
  var info = EqualsTerminal.comboInfo(currentCombo[q]);
  el("pixelInfo").textContent = "Pixel " + q + " (x=" + (q % EqualsTerminal.W) +
    ", y=" + Math.floor(q / EqualsTerminal.W) + ") · combo " + info.combo +
    " · color " + info.rgbHex + " · detail: " + info.detail.join(" + ") +
    " · shown RGB(" + info.rendered.join(", ") + ")";
}
function setCursor(q) {
  cursor = Math.max(0, Math.min(EqualsTerminal.PIXEL_COUNT - 1, q));
  showPixel(cursor);
}

/* After any step: redraw from the new combined number and prove
 * exactly what changed, in pixels and in center swatches. */
function applyStep(note) {
  var beforeCombined = lastCombined;
  var beforeDigits = prevDigits.slice();
  var combined = renderCenters(null);
  var digits = drawFromM(BigInt(combined));
  var changed = digitsChanged(beforeDigits, digits);
  var swChanged = swatchChangedCenters();
  var line = note + " — combined " + fmt(beforeCombined) + " → " + fmt(combined) +
    " · terminal number " + (SKIP + BigInt(combined)).toString();
  log(line);
  if (changed.length === 0) {
    el("proofLine").textContent = "No pixels changed. " + line;
  } else {
    var shown = changed.slice(0, 20).map(function (d) {
      return "pixel " + d.q + ": combo " + fmt(d.before) + " → " + fmt(d.after);
    }).join("; ");
    el("proofLine").textContent = changed.length + " pixel(s) changed: " + shown +
      (changed.length > 20 ? " … and " + (changed.length - 20) + " more." : "") +
      " · Center swatches changed: " + (swChanged.length ? swChanged.join(", ") : "none") +
      ". Every other center's swatch is unchanged — that center skipped the others.";
  }
  prevDigits = digits;
  lastCombined = combined;
  showPixel(cursor);
}

/* Step one center exactly like the centers' advance_state.py:
 * position += 300,000,000, rolling over blocks of 10,000,000,
 * block_index += 12 on every rollover. */
function advanceCenter(k) {
  var c = state.centers[k - 1];
  c.position += STEP;
  while (c.position >= BLOCK_SIZE) {
    c.position -= BLOCK_SIZE;
    c.completed_blocks += 1;
    c.block_index += 12;
  }
  applyStep("Center " + k + " advanced one workflow step (+300,000,000 inside its own blocks)");
}
/* Finish the current block and jump to the next owned block:
 * the rest of this block counts as covered, position resets to 0,
 * completed_blocks += 1, block_index += 12 (skips 11 blocks). */
function nextBlock(k) {
  var c = state.centers[k - 1];
  var rest = BLOCK_SIZE - c.position;
  c.position = 0;
  c.completed_blocks += 1;
  c.block_index += 12;
  applyStep("Center " + k + " finished its block (+" + fmt(rest) + " covered) and jumped +12 to block #" + fmt(c.block_index));
}
function advanceAll() {
  for (var k = 1; k <= N_CENTERS; k++) {
    var c = state.centers[k - 1];
    c.position += STEP;
    while (c.position >= BLOCK_SIZE) {
      c.position -= BLOCK_SIZE;
      c.completed_blocks += 1;
      c.block_index += 12;
    }
  }
  applyStep("All 12 centers advanced one workflow step (+3,600,000,000 combined)");
}
function resetToFile() {
  fetch("https://alien-servant.github.io/binary-number-rotator/alien-data-centers/state.json", { cache: "no-store" }).then(function (r) {
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  }).then(function (s) {
    state = s;
    stateSource = "live centers state.json (alien-servant.github.io/binary-number-rotator/alien-data-centers/state.json)";
    for (var q = 0; q < EqualsTerminal.PIXEL_COUNT; q++) currentCombo[q] = 0;
    for (var o = 0; o < data.length; o += 4) { data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 255; }
    activeQs = new Set(); prevDigits = []; prevSwatch = {}; lastCombined = combinedCovered();
    renderAllChunked();
    applyStep("Reset to the live centers state.json file");
  }).catch(function () {
    fetch("centers-state.json", { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }).then(function (s) {
      state = s;
      stateSource = "centers-state.json (bundled copy of the centers state file — stale, not live)";
      for (var q = 0; q < EqualsTerminal.PIXEL_COUNT; q++) currentCombo[q] = 0;
      for (var o = 0; o < data.length; o += 4) { data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 255; }
      activeQs = new Set(); prevDigits = []; prevSwatch = {}; lastCombined = combinedCovered();
      renderAllChunked();
      applyStep("Reset to the bundled centers-state.json copy (live fetch failed)");
    }).catch(function (err) {
      state = makeFallbackState();
      stateSource = "embedded copy (fetch failed: " + err.message + " — same values as the local file)";
      applyStep("Reset to the embedded copy of the local centers state (fetch failed)");
    });
  });
}

/* = controls, reusing the terminal's own parser and combo math. */
function applyParsed(p, raw) {
  if (p.kind === "repetitions") {
    var combo = EqualsTerminal.repetitionsCombo(p.repetitions, 1);
    writePixel(cursor, combo); flushRows(); showPixel(cursor);
    log("=01 x " + p.repetitions + " -> pixel " + cursor + " combo " + combo + ".");
    return;
  }
  if (p.kind === "pixel") { setCursor(p.pixel); log("Cursor moved to pixel " + cursor + "."); return; }
  if (p.kind === "run") {
    var n = Math.min(p.count, 10000);
    for (var i = 0; i < n; i++) writePixel(cursor + i, EqualsTerminal.repetitionsCombo(i + 1, 1));
    flushRows(); log("=run " + n + ": " + n + " pixels set one after another from pixel " + cursor + ".");
    setCursor(cursor + n - 1); return;
  }
  if (p.kind === "clear") {
    for (var q = 0; q < EqualsTerminal.PIXEL_COUNT; q++) currentCombo[q] = 0;
    for (var o2 = 0; o2 < data.length; o2 += 4) { data[o2] = 0; data[o2 + 1] = 0; data[o2 + 2] = 0; data[o2 + 3] = 255; }
    activeQs = new Set(); renderAllChunked(); setCursor(0);
    log("Screen cleared: every pixel back to combo 0. (The centers state is unchanged.)");
    return;
  }
  if (p.kind === "set") {
    if (p.pixel >= EqualsTerminal.PIXEL_COUNT || p.color >= EqualsTerminal.RGB_COUNT || p.texture >= EqualsTerminal.DETAIL_COUNT) {
      log("Out of range: pixel 0-639999, color 0-16777215, texture 0-449."); return;
    }
    var combo3 = p.texture * 450 * 450 * 16777216 + p.color;
    writePixel(p.pixel, combo3); flushRows(); setCursor(p.pixel);
    log("Pixel " + p.pixel + " set to color " + p.color + ", texture " + p.texture + "."); return;
  }
  if (p.kind === "color" || p.kind === "texture") {
    var cur = EqualsTerminal.decodeCombo(currentCombo[cursor]);
    var combo2;
    if (p.kind === "color") {
      if (p.color >= EqualsTerminal.RGB_COUNT) { log("Color must be 0 to 16777215."); return; }
      combo2 = cur.d2 * 450 * 450 * 16777216 + cur.d1 * 450 * 16777216 + cur.d0 * 16777216 + p.color;
    } else {
      if (p.texture >= EqualsTerminal.DETAIL_COUNT) { log("Texture must be 0 to 449."); return; }
      combo2 = cur.d2 * 450 * 450 * 16777216 + cur.d1 * 450 * 16777216 + p.texture * 16777216 + cur.rgb;
    }
    writePixel(cursor, combo2); flushRows(); showPixel(cursor);
    log("Pixel " + cursor + " updated."); return;
  }
  if (p.kind === "tones") {
    log("Tones: " + JSON.stringify(p.tones) + ". Executed text: " + JSON.stringify(p.executed) +
      ". Held/skipped text never runs (see LINK-SPEC.md). Z destroyed " + p.destroyed + " span(s).");
    var runText = p.executed.join("");
    if (/^(01)+$/.test(runText)) {
      var c2 = EqualsTerminal.repetitionsCombo(runText.length / 2, 1);
      writePixel(cursor, c2); flushRows(); showPixel(cursor);
      log("Ran the text before the tones: =01 x " + (runText.length / 2) + ".");
    }
    return;
  }
  if (p.kind === "call") { log("=call is not in this demo page. It lives on the = terminal page, where it sends one real web POST. Nothing was sent."); return; }
  log("Unknown = line: " + raw);
}

document.addEventListener("DOMContentLoaded", function () {
  canvas = el("screen");
  ctx = canvas.getContext("2d");
  imageData = ctx.createImageData(EqualsTerminal.W, EqualsTerminal.H);
  data = imageData.data;
  for (var o = 0; o < data.length; o += 4) data[o + 3] = 255;

  /* Center step buttons: one pair per center. */
  var btns = el("centerButtons");
  for (var k = 1; k <= N_CENTERS; k++) {
    (function (kk) {
      var b1 = document.createElement("button");
      b1.type = "button";
      b1.textContent = "Center " + kk + ": next block (+12)";
      b1.addEventListener("click", function () { nextBlock(kk); });
      btns.appendChild(b1);
      var b2 = document.createElement("button");
      b2.type = "button";
      b2.textContent = "Center " + kk + ": one workflow step";
      b2.addEventListener("click", function () { advanceCenter(kk); });
      btns.appendChild(b2);
    })(k);
  }
  el("advanceAllBtn").addEventListener("click", advanceAll);
  el("resetBtn").addEventListener("click", resetToFile);
  el("runEq").addEventListener("click", function () {
    var raw = el("eqInput").value;
    log("> " + raw);
    applyParsed(EqualsTerminal.parseEqualsLine(raw), raw);
  });
  el("eqInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") el("runEq").click();
  });
  el("viewportBtn").addEventListener("click", function () {
    var vx = Math.max(0, Math.min(EqualsTerminal.W - 100, parseInt(el("vx").value || "0", 10) || 0));
    var vy = Math.max(0, Math.min(EqualsTerminal.H - 80, parseInt(el("vy").value || "0", 10) || 0));
    flushRows();
    var viewCtx = el("viewport").getContext("2d");
    viewCtx.imageSmoothingEnabled = false;
    viewCtx.drawImage(canvas, vx, vy, 100, 80, 0, 0, 400, 320);
    log("Viewport: x " + vx + " to " + (vx + 100) + ", y " + vy + " to " + (vy + 80) + ", shown 4x.");
  });
  canvas.addEventListener("click", function (e) {
    var r = canvas.getBoundingClientRect();
    var x = Math.floor((e.clientX - r.left) / r.width * EqualsTerminal.W);
    var y = Math.floor((e.clientY - r.top) / r.height * EqualsTerminal.H);
    setCursor(y * EqualsTerminal.W + x);
    log("Clicked pixel " + cursor + " (x=" + x + ", y=" + y + "). Cursor moved there.");
  });

  renderAllChunked();
  setCursor(0);
  renderCenters(null);
  prevDigits = EqualsTerminal.baseCDigits(BigInt(combinedCovered()));
  lastCombined = combinedCovered();
  swatchChangedCenters();
  /* Load the local centers file for real; the embedded copy above is
   * only the starting picture and the fallback if fetch cannot run. */
  resetToFile();
});
