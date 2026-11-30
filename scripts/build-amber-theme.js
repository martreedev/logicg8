#!/usr/bin/env node
'use strict';

// Generates src/theme-amber.css from src/styles.css.
//
// styles.css hard-codes most of its colors, so instead of hand-maintaining a
// second copy of every rule, this script walks the stylesheet, keeps only the
// declarations that contain a color, recolors them with the Amber palette
// (taken from the website's dark theme: warm near-black surfaces, warm greys,
// crimson accent) and scopes them under html[data-theme="amber"].
//
// Only colors change. Fonts, sizes and layout are never touched.
// Re-run after editing styles.css:  npm run theme:amber

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src', 'styles.css');
const OUT = path.join(__dirname, '..', 'src', 'theme-amber.css');
const SCOPE = 'html[data-theme="amber"]';

// ---------------------------------------------------------------------------
// Color math
// ---------------------------------------------------------------------------

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map((v) => Math.round(v * 255));
}

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

// Returns the Amber version of an opaque RGB triple.
function recolor(r, g, b, alpha) {
  // Neutral greys: lift the pure-black floor to the site's #0c0b0b and warm
  // them (red > green > blue), matching #141312 / #a7a19a / #eeebe6.
  if (Math.max(r, g, b) - Math.min(r, g, b) <= 4) {
    const v = (r + g + b) / 3;
    // Translucent white/black overlays only need the warm tint, not the lift.
    if (alpha !== undefined) {
      if (v >= 250) return [255, 248, 240];
      if (v <= 5) return [0, 0, 0];
    }
    const lifted = 12 + v * (243 / 255);
    const k = lifted < 30 ? 1 : lifted < 80 ? 2 : lifted < 140 ? 3 : 4;
    return [clamp(lifted), clamp(lifted - k), clamp(lifted - 2 * k)];
  }

  // The sky-blue accent family → the site's crimson (#f08088 on dark).
  const [h, s, l] = rgbToHsl(r, g, b);
  if (h >= 188 && h <= 206) {
    return hslToRgb(356, Math.min(1, s * 0.83), Math.max(0, l - 0.02));
  }

  // Semantic colors (warnings, success, syntax brackets…) stay as they are.
  return null;
}

const hex2 = (n) => n.toString(16).padStart(2, '0');

function mapColorLiteral(literal) {
  let m = literal.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    const out = recolor(...rgb);
    return out ? `#${out.map(hex2).join('')}` : literal;
  }
  m = literal.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map(Number);
    const a = m[4];
    const out = recolor(r, g, b, a);
    if (!out) return literal;
    return a === undefined ? `rgb(${out.join(', ')})` : `rgba(${out.join(', ')}, ${a})`;
  }
  return literal;
}

const COLOR_RE = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)/g;

// ---------------------------------------------------------------------------
// A small CSS walker: rules, @media/@supports blocks; @keyframes are skipped.
// ---------------------------------------------------------------------------

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseBlocks(css) {
  const items = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open === -1) break;
    const prelude = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    if (prelude.startsWith('@')) {
      items.push({ type: 'at', prelude, children: /^@(media|supports)/.test(prelude) ? parseBlocks(body) : null });
    } else {
      items.push({ type: 'rule', prelude, body });
    }
    i = j;
  }
  return items;
}

function splitDeclarations(body) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ';' && depth === 0) {
      out.push(body.slice(start, i));
      start = i + 1;
    }
  }
  out.push(body.slice(start));
  return out.map((d) => d.trim()).filter(Boolean);
}

function splitSelectors(prelude) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < prelude.length; i++) {
    const c = prelude[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) {
      out.push(prelude.slice(start, i));
      start = i + 1;
    }
  }
  out.push(prelude.slice(start));
  return out.map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
}

function scopeSelector(sel) {
  if (/^:root\b/.test(sel)) return SCOPE + sel.slice(5);
  if (/^html\b/.test(sel)) return SCOPE + sel.slice(4);
  if (/^::/.test(sel)) return `${SCOPE} ${sel}, ${SCOPE}${sel}`;
  return `${SCOPE} ${sel}`;
}

// Color-coded palettes (variable highlights, bracket depths) must stay
// distinguishable from one another, so they keep their original hues.
const KEEP_ORIGINAL = /::highlight\(|\.bracket-depth-/;

function themeRule(rule, indent) {
  if (KEEP_ORIGINAL.test(rule.prelude)) return '';
  const decls = [];
  for (const decl of splitDeclarations(rule.body)) {
    const colon = decl.indexOf(':');
    if (colon === -1) continue;
    const prop = decl.slice(0, colon).trim();
    const value = decl.slice(colon + 1).trim();
    if (!COLOR_RE.test(value)) continue;
    COLOR_RE.lastIndex = 0;
    const mapped = value.replace(COLOR_RE, mapColorLiteral);
    if (mapped !== value) decls.push(`${prop}: ${mapped}`);
  }
  if (!decls.length) return '';
  const selector = splitSelectors(rule.prelude).map(scopeSelector).join(`,\n${indent}`);
  return `${indent}${selector} {\n${decls.map((d) => `${indent}  ${d};`).join('\n')}\n${indent}}\n`;
}

function emit(items, indent = '') {
  let out = '';
  for (const item of items) {
    if (item.type === 'rule') {
      const css = themeRule(item, indent);
      if (css) out += css + '\n';
    } else if (item.children) {
      const inner = emit(item.children, indent + '  ');
      if (inner.trim()) out += `${indent}${item.prelude} {\n${inner.trimEnd()}\n${indent}}\n\n`;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Hand-written extras: the site's background treatment (crimson glow + dot
// grid, faded out radially) and a few values that live outside styles.css.
// ---------------------------------------------------------------------------

const EXTRAS = `/* --- Amber background: crimson glow + dot grid, like the website hero --- */
${SCOPE} .editor-frame,
${SCOPE} .markdown-view,
${SCOPE} .draw-view {
  background:
    radial-gradient(ellipse 75% 50% at 50% 0%, rgba(179, 38, 47, 0.16), transparent 100%),
    radial-gradient(ellipse 95% 50% at 50% 0%, rgba(240, 128, 136, 0.04), transparent 100%),
    var(--bg);
}

${SCOPE} .editor-frame::before {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  height: 50%;
  pointer-events: none;
  background-image: radial-gradient(rgba(255, 248, 240, 0.075) 1px, transparent 1px);
  background-size: 22px 22px;
  -webkit-mask-image: radial-gradient(ellipse 60% 100% at 50% 0%, black 20%, transparent 100%);
  mask-image: radial-gradient(ellipse 60% 100% at 50% 0%, black 20%, transparent 100%);
}

${SCOPE} ::selection {
  background: rgba(179, 38, 47, 0.55);
  color: #ffffff;
}
`;

const css = stripComments(fs.readFileSync(SRC, 'utf8'));
const body = emit(parseBlocks(css));

const header = `/* GENERATED by scripts/build-amber-theme.js from styles.css — do not edit by hand.
   Run \`npm run theme:amber\` after changing styles.css. */\n\n`;

fs.writeFileSync(OUT, header + body + EXTRAS);
console.log(`Wrote ${path.relative(process.cwd(), OUT)}`);
