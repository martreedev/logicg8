'use strict';

// Renders each slide of a slides.txt (sections split by "=====" lines) in the
// real LogicG8 editor at 1080x1920 and saves one PNG per slide.
//
//   npx electron scripts/render-slides.js <slides.txt> <outDir> [theme] [fontSize] [weight] [padX] [padY]

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const [slidesPath, outDir, theme = 'amber', fontSize = '33', weight = '600', padX = '35', padY = '105'] =
  process.argv.slice(process.argv.findIndex((a) => a.endsWith('render-slides.js')) + 1);

const WIDTH = 1080;
const HEIGHT = 1920;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.setPath('userData', path.join(process.env.TEMP || process.cwd(), 'logicg8-render-slides'));
app.commandLine.appendSwitch('force-device-scale-factor', '1');

async function run() {
  const raw = (await fs.readFile(slidesPath, 'utf8')).replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const slides = raw.split(/\n=====\n?/).map((s) => s.replace(/\n+$/, ''));
  await fs.mkdir(outDir, { recursive: true });

  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    useContentSize: true,
    show: false,
    frame: false,
    enableLargerThanScreen: true,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, '..', 'src', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      offscreen: true
    }
  });
  win.webContents.setFrameRate(30);
  win.setContentSize(WIDTH, HEIGHT);
  ipcMain.handle('file:take-pending', () => []);

  const indexPath = path.join(__dirname, '..', 'src', 'index.html');
  await win.loadFile(indexPath);
  await win.webContents.executeJavaScript(`
    localStorage.setItem('mardraw.settings.v1', JSON.stringify({
      fontFamily: 'Cascadia Code', fontWeight: '${weight}', fontSize: ${Number(fontSize)},
      lineHeight: 1.65, letterSpacing: 0, theme: '${theme}'
    }));
  `);
  await win.loadFile(indexPath);

  // Only the editor surface: no top bar, tabs or status bar, no caret.
  await win.webContents.insertCSS(`
    .topbar, .tabbar, .statusbar, footer, .caret, .toast { display: none !important; }
    .app { height: ${HEIGHT}px !important; }
    #editor { caret-color: transparent !important; overflow: hidden !important; }
    .highlight-content, #editor { padding: ${padY}px ${padX}px !important; }
    body.spellcheck-squiggles-off .misspelled, .misspelled { text-decoration: none !important; }
  `);

  for (let i = 0; i < slides.length; i += 1) {
    await win.webContents.executeJavaScript(`
      (() => {
        const editor = document.getElementById('editor');
        editor.value = ${JSON.stringify(slides[i])};
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        editor.setSelectionRange(0, 0);
        editor.blur();
        editor.scrollTop = 0;
      })();
    `);
    await wait(500);
    const image = await win.webContents.capturePage({ x: 0, y: 0, width: WIDTH, height: HEIGHT });
    const file = path.join(outDir, `${String(i + 1).padStart(2, '0')}.png`);
    await fs.writeFile(file, image.toPNG());
    const size = image.getSize();
    console.log(`${file} ${size.width}x${size.height}`);
  }

  app.quit();
}

app.whenReady().then(run).catch((error) => {
  console.error(error);
  app.exit(1);
});
