'use strict';

// Re-shoots the README screenshots in docs/screenshots with the real editor,
// the amber theme and a larger font, so they stay readable on GitHub.
//
//   npx electron scripts/capture-screenshots.js [outDir] [only]
//
// Each scene starts from a clean profile, opens its demo notes from a
// "demo notes" folder (created next to the repo, removed afterwards), and is
// driven with real input events where the behavior matters.

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { version: APP_VERSION } = require('../package.json');

const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith('capture-screenshots.js')) + 1);
const OUT_DIR = path.resolve(args[0] || path.join(__dirname, '..', 'docs', 'screenshots'));
const ONLY = args[1] ? new Set(args[1].split(',')) : null;

// CSS size of the window. The width fits the toolbar's eleven symbols
// exactly; the page is rendered at SCALE for crisp text.
const WIDTH = Number(process.env.CAPTURE_WIDTH || 1254);
const HEIGHT = 820;
const SCALE = 2;
const FONT_SIZE = 22;
const DEMO_DIR = path.join(__dirname, '..', 'demo notes');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.setPath('userData', path.join(process.env.TEMP || process.cwd(), 'logicg8-capture-screenshots'));

ipcMain.handle('file:take-pending', () => null);
ipcMain.handle('file:read', (_event, filePath) => fs.readFile(filePath, 'utf8'));

let win;

const js = (code) => win.webContents.executeJavaScript(code);
const frames = () => js('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');

async function reset({ links = [], vars = [] } = {}) {
  const indexPath = path.join(__dirname, '..', 'src', 'index.html');
  await win.webContents.session.clearStorageData({ storages: ['localstorage'] });
  await win.loadFile(indexPath, { query: { version: APP_VERSION } });
  await js(`
    localStorage.setItem('mardraw.settings.v1', JSON.stringify({ fontSize: ${FONT_SIZE}, theme: 'amber' }));
    localStorage.setItem('mardraw.links.v1', ${JSON.stringify(JSON.stringify(links))});
    localStorage.setItem('mardraw.vars.v1', ${JSON.stringify(JSON.stringify(vars))});
  `);
  await win.loadFile(indexPath, { query: { version: APP_VERSION } });
  win.webContents.setZoomFactor(SCALE);
  await wait(400);
  win.webContents.focus();
}

async function demoFile(name, content) {
  const filePath = path.join(DEMO_DIR, name);
  await fs.writeFile(filePath, content, 'utf8');
  return filePath;
}

async function openFile(filePath) {
  win.webContents.send('file:open-path', filePath);
  await wait(500);
}

function key(keyCode, modifiers = [], char = keyCode.length === 1 ? keyCode : null) {
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
  if (char !== null && !modifiers.includes('control')) {
    win.webContents.sendInputEvent({ type: 'char', keyCode: char, modifiers });
  }
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
}

async function type(text) {
  for (const ch of text) {
    if (ch === '\n') {
      key('Return', [], '\r');
    } else {
      key(ch, /[A-Z]/.test(ch) ? ['shift'] : []);
    }
    await wait(15);
  }
}

// x and y are CSS pixels; input events take window coordinates.
function mouse(type, x, y, button = 'left', modifiers = []) {
  win.webContents.sendInputEvent({
    type, x: Math.round(x * SCALE), y: Math.round(y * SCALE), button, clickCount: 1, modifiers
  });
}

async function setEditor(value, caret) {
  await js(`
    (() => {
      const editor = document.getElementById('editor');
      editor.focus();
      editor.value = ${JSON.stringify(value)};
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      const at = ${caret === undefined ? 'editor.value.length' : Number(caret)};
      editor.setSelectionRange(at, at);
      editor.dispatchEvent(new Event('select'));
      editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    })()
  `);
  await wait(300);
}

// Client rect of the first highlight-layer element matching a selector whose
// text is `text`.
function rectOf(selector, text) {
  return js(`
    (() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find((e) => ${text ? `e.textContent.trim() === ${JSON.stringify(text)}` : 'true'});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    })()
  `);
}

async function shoot(name) {
  await frames();
  if (process.env.CAPTURE_DEBUG) {
    console.log('strip', await js(`(() => { const s = document.getElementById('symbolStrip'); return [s.clientWidth, s.scrollWidth, s.firstElementChild?.offsetWidth, s.children.length].join(' '); })()`));
  }
  await wait(150);
  const image = await win.webContents.capturePage();
  const file = path.join(OUT_DIR, `${name}.png`);
  await fs.writeFile(file, image.toPNG());
  const size = image.getSize();
  console.log(`${file} ${size.width}x${size.height}`);
}

const scenes = {
  async logic() {
    await reset();
    await setEditor('forall x (Man(x) ⇒ Mortal(x))', 6);
    key('Enter', ['shift']);
    await wait(250);
    await shoot('logic');
  },

  async symbols() {
    await reset();
    await setEditor('All men are mortal.\nSocrates is a man.\nTherefore, Socrates is mortal.');
    await wait(500);
    await js(`
      (() => {
        document.getElementById('logicTrigger').click();
        const search = document.getElementById('keywordSearch');
        search.value = 'quant';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        search.blur();
      })()
    `);
    await wait(300);
    await shoot('symbols');
  },

  async markdown() {
    await reset();
    const file = await demoFile('Proof notes.md', [
      '# Proof notes',
      '',
      'A scratchpad for arguments, definitions and the occasional diagram.',
      '',
      '## Modus ponens',
      '',
      '1. If **P**, then **Q**.',
      '2. **P**.',
      '3. Therefore **Q**.',
      '',
      '> A valid argument cannot have true premises and a false conclusion.',
      '',
      '```',
      'P ⇒ Q',
      'P',
      '∴ Q',
      '```',
      '',
      'More on [natural deduction](natural-deduction.md).',
      ''
    ].join('\n'));
    await openFile(file);
    await js(`document.querySelectorAll('.tab').forEach((t) => { if (!t.classList.contains('is-active')) t.querySelector('.tab-close')?.click(); })`);
    await wait(300);
    await shoot('markdown');
  },

  async draw() {
    await reset();
    await js(`document.getElementById('drawTrigger').click()`);
    await wait(400);
    await js(`
      (() => {
        const font = document.getElementById('drawFontSize');
        font.value = '24';
        font.dispatchEvent(new Event('input', { bubbles: true }));
      })()
    `);
    // Two ellipses (a Venn diagram) drawn with the pencil, in paper fractions.
    await js(`
      (async () => {
        const canvas = document.getElementById('drawCanvas');
        const rect = canvas.getBoundingClientRect();
        const fire = (type, x, y, buttons) => canvas.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true,
          button: 0, buttons, clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y
        }));
        const ellipse = (cx, cy, rx, ry) => {
          const steps = 120;
          fire('pointerdown', cx + rx, cy, 1);
          for (let i = 1; i <= steps; i += 1) {
            const a = (i / steps) * Math.PI * 2;
            fire('pointermove', cx + rx * Math.cos(a), cy + ry * Math.sin(a), 1);
          }
          fire('pointerup', cx + rx, cy, 0);
        };
        ellipse(0.441, 0.56, 0.193, 0.215);
        ellipse(0.376, 0.589, 0.066, 0.102);
      })()
    `);
    await wait(200);
    const paper = await rectOf('#drawCanvas');
    await js(`document.getElementById('drawText').click()`);
    await wait(100);
    const tx = paper.x + paper.w * 0.31;
    const ty = paper.y + paper.h * 0.105;
    mouse('mouseDown', tx, ty);
    mouse('mouseUp', tx, ty);
    await wait(250);
    await type('All men are mortal');
    await wait(200);
    await shoot('draw');
  },

  async links() {
    const text = 'A quick reminder about arguments.\n\nOpen the fallacies note to see how modus ponens can go wrong.';
    const source = await demoFile('Arguments.logic', text);
    const target = await demoFile('Fallacies.logic', 'Affirming the consequent:\nIf P then Q. Q. Therefore P.\n');
    await reset({
      links: [{
        id: 'link-demo', source, target, kind: 'range', text: 'modus ponens', start: text.indexOf('modus ponens')
      }]
    });
    await openFile(source);
    await js(`document.querySelectorAll('.tab').forEach((t) => { if (!t.classList.contains('is-active')) t.querySelector('.tab-close')?.click(); })`);
    await js(`(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); })()`);
    await wait(400);
    const link = await js(`
      (() => {
        const el = document.querySelector('#highlightContent [data-link-id]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      })()
    `);
    if (!link) throw new Error('link was not highlighted');
    // The link tooltip shows while Ctrl is held over the link.
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Control', modifiers: ['control'] });
    await wait(50);
    mouse('mouseMove', link.x + link.w * 0.3, link.y + link.h * 0.5, 'left', ['control']);
    await wait(150);
    mouse('mouseMove', link.x + link.w * 0.32, link.y + link.h * 0.55, 'left', ['control']);
    await wait(700);
    await shoot('links');
  },

  async tabs() {
    await reset();
    const files = [
      ['Syllogisms.logic', 'All mammals are animals.\nA whale is a mammal.\nTherefore, a whale is an animal.'],
      ['Quantifiers.logic', '∀ x (Whale(x) ⇒ Mammal(x))\n∃ x Whale(x)'],
      ['Counterexamples.logic', 'All cats are mammals.\nAll dogs are mammals.\nTherefore, all cats are dogs?'],
      ['Scratch.logic', 'P ∧ Q ⇒ P']
    ];
    for (const [name, content] of files) {
      await openFile(await demoFile(name, content));
    }
    await js(`document.querySelectorAll('.tab').forEach((t) => { if (/Untitled/.test(t.textContent)) t.querySelector('.tab-close')?.click(); })`);
    await wait(200);
    await js(`[...document.querySelectorAll('.tab')].find((t) => /Syllogisms/.test(t.textContent)).click()`);
    await wait(300);
    await js(`
      (() => {
        const editor = document.getElementById('editor');
        editor.focus();
        const at = editor.value.indexOf('\\n', editor.value.indexOf('\\n') + 1);
        editor.setSelectionRange(at, at);
        editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
      })()
    `);
    await shoot('tabs');
  },

  async scripts() {
    await reset();
    await js(`document.getElementById('editor').focus()`);
    await type('Water is H');
    key('Down', ['shift']);
    await type('2');
    key('Up', ['shift']);
    await type('O.\nTwo squared is 2');
    key('Up', ['shift']);
    await type('2');
    key('Down', ['shift']);
    await type('.\nTen cubed is 10');
    key('Up', ['shift']);
    await type('3');
    key('Down', ['shift']);
    await type('.');
    // Let the baseline toast fade.
    await wait(1400);
    await shoot('scripts');
  },

  async spellcheck() {
    await reset();
    await setEditor('We recieve the conclusion only if the premisses are true.');
    await wait(800);
    const word = await rectOf('#highlightContent .misspelled', 'recieve');
    if (!word) throw new Error('"recieve" was not flagged');
    const x = word.x + word.w * 0.5;
    const y = word.y + word.h - 3;
    mouse('mouseMove', x, y);
    mouse('mouseDown', x, y, 'right');
    mouse('mouseUp', x, y, 'right');
    await wait(300);
    // The right click moved the caret; put it back at the end of the line.
    await js(`(() => { const e = document.getElementById('editor'); e.setSelectionRange(e.value.length, e.value.length); })()`);
    await wait(300);
    await shoot('spellcheck');
  },

  async formalize() {
    const text = 'P1. If it rains, the ground is wet.\nP2. It rains.\nC. Therefore, the ground is wet.';
    const source = await demoFile('Modus ponens.logic', text);
    const at = (phrase, from = 0) => text.indexOf(phrase, from);
    const vars = [
      { text: 'rains', start: at('rains'), name: 'P' },
      { text: 'the ground is wet', start: at('the ground is wet'), name: 'Q' },
      { text: 'rains', start: at('rains', at('rains') + 1), name: 'P' },
      { text: 'the ground is wet', start: at('the ground is wet', at('the ground is wet') + 1), name: 'Q' }
    ].map((v, i) => ({ id: `var-demo-${i}`, source, negated: false, ...v }));
    await reset({ vars });
    await openFile(source);
    await js(`document.querySelectorAll('.tab').forEach((t) => { if (!t.classList.contains('is-active')) t.querySelector('.tab-close')?.click(); })`);
    await js(`document.getElementById('formalTrigger').click()`);
    await wait(300);
    await js(`
      (() => {
        const editor = document.getElementById('editor');
        editor.focus();
        const at = editor.value.lastIndexOf('Therefore') + 'Therefore, '.length;
        editor.setSelectionRange(at, at);
        editor.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
      })()
    `);
    await wait(400);
    await shoot('formalize');
  }
};

async function run() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(DEMO_DIR, { recursive: true });

  win = new BrowserWindow({
    width: WIDTH * SCALE,
    height: HEIGHT * SCALE,
    useContentSize: true,
    show: false,
    backgroundColor: '#0c0b0a',
    webPreferences: {
      preload: path.join(__dirname, '..', 'src', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      offscreen: true
    }
  });
  win.webContents.setFrameRate(30);
  win.setContentSize(WIDTH * SCALE, HEIGHT * SCALE);
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error') console.error(`[renderer] ${event.message}`);
  });

  try {
    for (const [name, scene] of Object.entries(scenes)) {
      if (!ONLY || ONLY.has(name)) {
        await scene();
      }
    }
  } finally {
    await fs.rm(DEMO_DIR, { recursive: true, force: true });
  }
  app.exit(0);
}

app.whenReady().then(run).catch(async (error) => {
  console.error(error);
  await fs.rm(DEMO_DIR, { recursive: true, force: true }).catch(() => {});
  app.exit(1);
});
