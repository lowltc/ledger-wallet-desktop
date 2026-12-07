// Offscreen renderer: draws a Lottie composition at a given frame into a
// canvas of the shipped pixel size and writes the result as PNG.
// usage: electron scripts/logo-render [outDir]
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const outDir = process.argv[2] || path.join(__dirname, '..', '..', 'reference', 'extract');
const lottieDir = path.join(__dirname, '..', '..', '..', 'reference', 'extract', 'lottie');

const CASES = [
  { file: 'lottie-20.json', frame: 59, out: 'logo-20-f59.png' },
  { file: 'lottie-21.json', frame: 61, out: 'logo-21-f61.png' },
  { file: 'lottie-22.json', frame: 59, out: 'logo-22-f59.png' },
  { file: 'lottie-23.json', frame: 61, out: 'logo-23-f61.png' },
];

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({
      width: 600,
      height: 400,
      show: false,
      webPreferences: { offscreen: true, nodeIntegration: true, contextIsolation: false },
    });
    await win.loadURL('data:text/html,<body></body>');

  for (const item of CASES) {
    const data = JSON.parse(fs.readFileSync(path.join(lottieDir, item.file), 'utf8'));
    const result = await win.webContents.executeJavaScript(`
      (async () => {
        const lottie = require(${JSON.stringify(require.resolve('lottie-web'))});
        document.body.innerHTML = '<div id="host"></div>';
        const anim = lottie.loadAnimation({
          container: document.getElementById('host'),
          renderer: 'canvas',
          loop: false,
          autoplay: false,
          animationData: ${JSON.stringify(data)},
          rendererSettings: { clearCanvas: true, preserveAspectRatio: 'xMidYMid meet' },
        });
        await new Promise((r) => anim.addEventListener('DOMLoaded', r));
        anim.goToAndStop(${item.frame}, true);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const src = document.querySelector('#host canvas');
        const out = document.createElement('canvas');
        out.width = 100;
        out.height = 35;
        const ctx = out.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, 100, 35);
        ctx.drawImage(src, 0, 0, 100, 35);
        return out.toDataURL('image/png');
      })()
    `);
    const png = Buffer.from(result.split(',')[1], 'base64');
    fs.writeFileSync(path.join(outDir, item.out), png);
    console.log(`${item.file} frame ${item.frame} -> ${item.out} (${png.length} bytes)`);
  }
  } catch (err) {
    console.error('RENDER FAILED', (err && err.stack) || err);
  }
  app.quit();
});
