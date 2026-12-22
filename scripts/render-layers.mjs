#!/usr/bin/env node
// Render the layers of config/cradio.keymap as one HTML page.
//
// Usage: node scripts/render-layers.mjs [keymap] [out.html]
//
// The key positions use the Ferris Sweep physical layout from ZMK
// (app/dts/layouts/cuddlykeyboards/ferris.dtsi, v0.3.0), in units of 1/100 key.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const keymapPath = process.argv[2] ?? path.join(here, "..", "config", "cradio.keymap");
const outPath = process.argv[3] ?? "/tmp/zmk-layers.html";

const raw = fs.readFileSync(keymapPath, "utf8");
const src = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

// ---------------------------------------------------------------------------
// Geometry: index -> [x, y, rotation, rx, ry]
// ---------------------------------------------------------------------------
const COORDS = [];
{
  const rowX = [0, 100, 200, 300, 400, 700, 800, 900, 1000, 1100];
  const rowY = [
    [95, 32, 0, 28, 42, 42, 28, 0, 32, 95],
    [195, 132, 100, 129, 142, 142, 129, 100, 132, 195],
    [295, 231, 200, 229, 242, 242, 229, 200, 231, 295],
  ];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 10; c++) COORDS.push([rowX[c], rowY[r][c], 0, 0, 0]);
  }
  COORDS.push([330, 355, 15, 430, 455]);
  COORDS.push([430, 355, 30, 430, 455]);
  COORDS.push([670, 355, -30, 770, 455]);
  COORDS.push([770, 355, -15, 770, 455]);
}

// ---------------------------------------------------------------------------
// Parse the keymap
// ---------------------------------------------------------------------------
const defs = {};
for (const m of src.matchAll(/^#define\s+(\w+)\s+(\d+)\s*$/gm)) defs[m[1]] = Number(m[2]);

function findBlock(text, name) {
  const re = new RegExp(`\\b${name}\\s*\\{`);
  const m = re.exec(text);
  if (!m) return "";
  let i = m.index + m[0].length;
  const start = i;
  let depth = 1;
  while (i < text.length && depth > 0) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") depth--;
    i++;
  }
  return text.slice(start, i - 1);
}

function parseBindings(text) {
  return text
    .split("&")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const toks = chunk.split(/\s+/);
      return { name: toks[0], args: toks.slice(1) };
    });
}

const keymapBlock = findBlock(src, "keymap");
const layers = [];
for (const m of keymapBlock.matchAll(/(\w+)\s*\{\s*bindings\s*=\s*<([^>]*)>\s*;\s*\}/g)) {
  layers.push({ node: m[1], bindings: parseBindings(m[2]) });
}

const combosBlock = findBlock(src, "combos");
const combos = [];
for (const m of combosBlock.matchAll(/(\w+)\s*\{([^{}]*)\}/g)) {
  const body = m[2];
  const num = (name) => {
    const x = new RegExp(`${name}\\s*=\\s*<([^>]*)>`).exec(body);
    if (!x) return null;
    return x[1]
      .trim()
      .split(/\s+/)
      .map((t) => (Number.isNaN(Number(t)) ? defs[t] ?? Number.NaN : Number(t)));
  };
  const bind = /bindings\s*=\s*<([^>]*)>/.exec(body);
  const layersProp = num("layers");
  combos.push({
    node: m[1],
    positions: num("key-positions") ?? [],
    binding: parseBindings(`&${bind ? bind[1] : ""}`)[0],
    layers: layersProp ?? null, // null means all layers
    timeout: /timeout-ms\s*=\s*<(\d+)>/.exec(body)?.[1] ?? null,
    idle: /require-prior-idle-ms\s*=\s*<(\d+)>/.exec(body)?.[1] ?? null,
  });
}

// Layer index -> DEFINE name (DEFAULT, NUM_MODS, ...)
const layerNames = {};
for (const [name, value] of Object.entries(defs)) {
  if (["DEFAULT", "NUM_MODS", "BT_CTRL", "FACTORIO_LAYER"].includes(name)) layerNames[value] = name;
}
function layerName(tok) {
  const n = Number(tok);
  return Number.isNaN(n) ? tok : layerNames[n] ?? tok;
}

// ---------------------------------------------------------------------------
// Key and behavior labels
// ---------------------------------------------------------------------------
const KEY = {
  N0: "0", N1: "1", N2: "2", N3: "3", N4: "4", N5: "5", N6: "6", N7: "7", N8: "8", N9: "9",
  COMMA: ",", DOT: ".", FSLH: "/", SQT: "'", DQT: '"', SEMI: ";", COLON: ":", LT: "<", GT: ">",
  QMARK: "?", CARET: "^", PLUS: "+", MINUS: "-", EQUAL: "=", UNDER: "_", TILDE: "~", GRAVE: "`",
  AMPS: "&", EXCL: "!", PRCNT: "%", STAR: "*", HASH: "#", DLLR: "$", AT: "@", LPAR: "(",
  RPAR: ")", LBRC: "{", RBRC: "}", LBKT: "[", RBKT: "]", BSLH: "\\", PIPE: "|",
  BSPC: "BSPC", ESC: "ESC", ENTER: "ENTER", SPACE: "SPACE", TAB: "TAB", DEL: "DEL", HOME: "HOME",
  END: "END", PSCRN: "PSCRN", LEFT: "←", DOWN: "↓", UP: "↑", RIGHT: "→",
  LSHIFT: "LSHIFT", RSHIFT: "RSHIFT", LCTRL: "LCTRL", RCTRL: "RCTRL", LALT: "LALT", RALT: "RALT",
  LGUI: "LGUI", RGUI: "RGUI",
};
for (let i = 0; i <= 12; i++) KEY["F" + i] = "F" + i;
for (let i = 0; i <= 9; i++) KEY["KP_N" + i] = "KP " + i;

function keyLabel(code) {
  return KEY[code] ?? code;
}

function describe(b) {
  switch (b.name) {
    case "kp":
      return { tap: keyLabel(b.args[0]) };
    case "trans":
      return { transparent: true };
    case "none":
      return { none: true };
    case "mo":
      return { tap: layerName(b.args[0]), hold: "mo", kind: "layer" };
    case "to":
      return { tap: "→ " + layerName(b.args[0]), kind: "layer" };
    case "lt":
      return { tap: keyLabel(b.args[1]), hold: "hold " + layerName(b.args[0]), kind: "layer" };
    case "hl":
      return { tap: keyLabel(b.args[1]), hold: "hold " + layerName(b.args[0]), kind: "layer" };
    case "hm":
      return { tap: keyLabel(b.args[1]), hold: "hold " + keyLabel(b.args[0]), kind: "holdtap" };
    case "mt":
      return { tap: keyLabel(b.args[1]), hold: "hold " + keyLabel(b.args[0]), kind: "holdtap" };
    case "bt":
      return { tap: "BT " + (b.args[1] ?? b.args[0]), kind: "bt" };
    case "bootloader":
      return { tap: "BOOT", kind: "reset" };
    case "sys_reset":
      return { tap: "RST", kind: "reset" };
    case "key_repeat":
      return { tap: "REP", kind: "macro" };
    case "enie":
      return { tap: "ñ", hold: "SHIFT: Ñ", kind: "macro" };
    case "tabspace":
      return { tap: "SPACE", hold: "hold LSHIFT", note: "ALT: TAB", kind: "macro" };
    case "at_at":
      return { tap: "@@", kind: "macro" };
    case "bapp":
      return { tap: "BATT %", kind: "macro" };
    default:
      return { tap: `${b.name} ${b.args.join(" ")}`.trim(), kind: "other" };
  }
}

// ---------------------------------------------------------------------------
// Which keys reach a layer, and which combos apply to it
// ---------------------------------------------------------------------------
function enteredBy(layerIndex) {
  const out = [];
  layers.forEach((layer, li) => {
    layer.bindings.forEach((b) => {
      const d = describe(b);
      const target =
        b.name === "to" || b.name === "mo" ? layerName(b.args[0])
        : b.name === "lt" || b.name === "hl" ? layerName(b.args[0])
        : null;
      if (target === layerNames[layerIndex]) {
        if (b.name === "to") out.push(`${d.tap} in ${layerNames[li]}`);
        else out.push(`hold ${d.tap} in ${layerNames[li]}`);
      }
    });
  });
  return out;
}

function combosFor(layerIndex) {
  return combos.filter((c) => c.layers === null || c.layers.includes(layerIndex));
}

// ---------------------------------------------------------------------------
// SVG for one layer
// ---------------------------------------------------------------------------
const FILL = {
  base: "#ffffff",
  layer: "#dbeafe",
  holdtap: "#eef2ff",
  bt: "#f3e8ff",
  reset: "#fee2e2",
  macro: "#ccfbf1",
  trans: "#f8fafc",
  none: "#e2e8f0",
  other: "#fef3c7",
};
const STROKE = {
  base: "#94a3b8",
  layer: "#3b82f6",
  holdtap: "#6366f1",
  bt: "#a855f7",
  reset: "#ef4444",
  macro: "#14b8a6",
  trans: "#cbd5e1",
  none: "#94a3b8",
  other: "#d97706",
};

function escapeXml(s) {
  return String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
}

function fontSize(label) {
  const n = [...label].length;
  if (n <= 1) return 36;
  if (n === 2) return 32;
  if (n === 3) return 27;
  if (n === 4) return 22;
  if (n === 5) return 19;
  if (n === 6) return 17;
  if (n <= 9) return 14;
  if (n <= 12) return 12;
  if (n <= 15) return 10;
  return 8;
}

function holdFontSize(label) {
  const n = [...label].length;
  return Math.max(8, Math.min(15, Math.round(80 / (0.68 * n))));
}

function renderLayerSvg(bindings) {
  const parts = [];
  bindings.forEach((b, i) => {
    const [x, y, rot, rx, ry] = COORDS[i];
    const d = describe(b);
    const kind = d.transparent ? "trans" : d.none ? "none" : d.kind ?? "base";
    const fill = FILL[kind] ?? FILL.base;
    const stroke = STROKE[kind] ?? STROKE.base;
    const dash = d.transparent ? ' stroke-dasharray="10 8"' : "";
    const tap = d.transparent ? "▽" : d.none ? "—" : d.tap;
    const tapFill = d.transparent ? "#94a3b8" : d.none ? "#94a3b8" : "#0f172a";
    const transform = rot ? ` transform="rotate(${rot} ${rx} ${ry})"` : "";
    const g = [];
    g.push(`<g${transform}>`);
    g.push(
      `<rect x="${x + 3}" y="${y + 3}" width="94" height="94" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="3"${dash}/>`
    );
    if (d.hold) {
      g.push(
        `<text x="${x + 50}" y="${y + 30}" text-anchor="middle" font-size="${holdFontSize(d.hold)}" font-weight="600" fill="${stroke}">${escapeXml(d.hold)}</text>`
      );
    }
    g.push(
      `<text x="${x + 50}" y="${y + (d.hold ? 66 : 62)}" text-anchor="middle" font-size="${fontSize(tap)}" font-weight="650" fill="${tapFill}">${escapeXml(tap)}</text>`
    );
    if (d.note) {
      g.push(
        `<text x="${x + 50}" y="${y + 84}" text-anchor="middle" font-size="13" fill="#64748b">${escapeXml(d.note)}</text>`
      );
    }
    g.push("</g>");
    parts.push(g.join(""));
  });
  return `<svg viewBox="-10 -10 1220 500" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="keyboard layer">${parts.join("")}</svg>`;
}

// ---------------------------------------------------------------------------
// HTML page
// ---------------------------------------------------------------------------
function comboText(c, layerIndex) {
  const base = layers[0];
  const layer = layers[layerIndex];
  const keys = c.positions.map((p) => {
    const baseLabel = describe(base.bindings[p]).tap ?? String(p);
    const cur = describe(layer.bindings[p]);
    return cur.tap ?? baseLabel;
  });
  const d = describe(c.binding);
  const action = d.hold ? `${d.tap} (hold ${d.hold.replace(/^hold /, "")})` : d.tap;
  const timeout = c.timeout ? ` · ${c.timeout} ms` : "";
  const idle = c.idle ? ` · idle ${c.idle} ms` : "";
  return `<span class="chip"><b>${keys.map(escapeXml).join(" + ")}</b> → ${escapeXml(action)}${timeout}${idle}</span>`;
}

const sections = layers.map((layer, li) => {
  const name = layerNames[li] ?? layer.node;
  const entered = enteredBy(li);
  const cs = combosFor(li);
  const allLayerCombos = cs.filter((c) => c.layers === null);
  const ownCombos = cs.filter((c) => c.layers !== null);
  const chipList = (list) => list.map((c) => comboText(c, li)).join(" ");
  return `
  <section class="layer">
    <h2><span class="idx">${li}</span> ${escapeXml(name)} <code>${escapeXml(layer.node)}</code></h2>
    <p class="sub">${entered.length ? "Entered by: " + escapeXml(entered.join(", ")) : "Start layer"}</p>
    ${renderLayerSvg(layer.bindings)}
    ${ownCombos.length ? `<h3>Combos on this layer</h3><div class="chips">${chipList(ownCombos)}</div>` : ""}
    ${allLayerCombos.length ? `<h3>Combos on all layers</h3><div class="chips">${chipList(allLayerCombos)}</div>` : ""}
  </section>`;
}).join("\n");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Cradio keymap layers</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px; background: #f1f5f9; color: #0f172a;
         font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  h1 { font-size: 26px; margin: 0 0 4px; }
  .meta { color: #64748b; margin: 0 0 22px; font-size: 14px; }
  .layer { background: #fff; border: 1px solid #e2e8f0; border-radius: 18px;
           padding: 18px 22px 22px; margin-bottom: 24px; }
  h2 { font-size: 20px; margin: 0; display: flex; align-items: center; gap: 10px; }
  h2 code { font-size: 13px; font-weight: 500; color: #64748b; background: #f1f5f9;
            padding: 2px 7px; border-radius: 7px; }
  .idx { display: inline-grid; place-items: center; min-width: 28px; height: 28px;
         border-radius: 999px; background: #0f172a; color: #fff; font-size: 14px; font-weight: 700; }
  .sub { color: #475569; font-size: 13px; margin: 6px 0 10px; }
  svg { display: block; width: 100%; height: auto; }
  h3 { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: #64748b;
       margin: 12px 0 8px; font-weight: 700; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { border: 1px solid #cbd5e1; border-radius: 999px; padding: 5px 11px;
          font-size: 13px; color: #334155; background: #f8fafc; white-space: nowrap; }
  .chip b { color: #0f172a; }
  @media print { body { background: #fff; padding: 12px; } .layer { break-inside: avoid; } }
</style>
</head>
<body>
<h1>Cradio (Ferris Sweep) keymap layers</h1>
<p class="meta">Generated by <code>scripts/render-layers.mjs</code> from <code>config/cradio.keymap</code>. Blue: layer key. Indigo: hold-tap. Purple: Bluetooth. Red: reset. Teal: macro or morph. Dashed: transparent. Grey: none. A combo chip shows its <code>timeout-ms</code> and its <code>require-prior-idle-ms</code> idle value.</p>
${sections}
</body>
</html>`;

fs.writeFileSync(outPath, html);
console.log(`wrote ${outPath} (${layers.length} layers, ${combos.length} combos)`);
