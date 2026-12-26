import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const STAGE_HTML = path.join(__dirname, 'master-walkthrough-stage.html');
const PUBLIC_STAGE_DIR = path.join(ROOT, 'public', 'master-film');
const AUDIO_WAV = path.join(__dirname, 'master_audio.wav');
const OUT_DIR = path.join(ROOT, 'marketing-videos');
const PREVIEW_DIR = path.join(OUT_DIR, 'previews');
const OUT_MP4 = path.join(OUT_DIR, 'apexium-complete-walkthrough.mp4');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const FFMPEG_PATH = 'C:\\Users\\USER\\AppData\\Local\\Programs\\bin\\ffmpeg.exe';
const PORT = 9345;
const FPS = 30;
const DURATION = 90.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION);

const PREVIEW_STILLS = [
  { t: 3.4, name: 'chapter-0-opener.jpg' },
  { t: 16.6, name: 'chapter-1-onboard-launched.jpg' },
  { t: 26.8, name: 'chapter-2-branding-fees.jpg' },
  { t: 39.6, name: 'chapter-3-admissions-offer.jpg' },
  { t: 55.6, name: 'chapter-4-student-parent-portal.jpg' },
  { t: 64.5, name: 'chapter-5-staff-qr-safeguarding.jpg' },
  { t: 76.5, name: 'chapter-6-bursary-bento.jpg' },
  { t: 86.6, name: 'chapter-7-finale.jpg' },
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForCdp(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((item) => item.type === 'page');
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error('Timed out waiting for Chrome DevTools target.');
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 1;
  const pending = new Map();

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
      else resolve(msg.result);
    }
  });

  function send(method, params = {}) {
    const id = seq++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  return { ready, send, close: () => ws.close() };
}

async function main() {
  // 1. Sync HTML stage to public/master-film/stage.html for live /films page
  fs.mkdirSync(PUBLIC_STAGE_DIR, { recursive: true });
  fs.copyFileSync(STAGE_HTML, path.join(PUBLIC_STAGE_DIR, 'stage.html'));

  // 2. Clean old marketing videos so only the singular master film remains
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const f of fs.readdirSync(OUT_DIR)) {
    const full = path.join(OUT_DIR, f);
    if (f.endsWith('.mp4')) fs.unlinkSync(full);
  }
  fs.rmSync(PREVIEW_DIR, { recursive: true, force: true });
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });

  // 3. Synthesize frame-synced stereo soundtrack + UI foley
  console.log('Synthesizing 90s stereo soundtrack & UI foley...');
  execFileSync('python', [path.join(__dirname, 'synthesize_master_audio.py')], { stdio: 'inherit' });

  // 4. Launch Headless Chrome
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'apexium-cdp-'));
  const url = `${pathToFileURL(STAGE_HTML).href}?capture=1`;
  const chrome = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      '--disable-gpu-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1920,1080',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${userDataDir}`,
      url,
    ],
    { stdio: 'ignore' }
  );

  let ffmpeg;
  let cdp;
  try {
    const wsUrl = await waitForCdp(PORT);
    cdp = createCdpClient(wsUrl);
    await cdp.ready;
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await sleep(600);
    await cdp.send('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });

    // 5. Launch FFmpeg pipe
    ffmpeg = spawn(
      FFMPEG_PATH,
      [
        '-y',
        '-loglevel', 'error',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-r', String(FPS),
        '-i', '-',
        '-i', AUDIO_WAV,
        '-c:v', 'libx264',
        '-preset', 'fast',
        '-crf', '18',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-shortest',
        OUT_MP4,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] }
    );

    const previewFrameMap = new Map(
      PREVIEW_STILLS.map((p) => [Math.round(p.t * FPS), path.join(PREVIEW_DIR, p.name)])
    );

    const tStart = Date.now();
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const t = i / FPS;
      await cdp.send('Runtime.evaluate', { expression: `window.__setTime(${t.toFixed(4)})` });
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
      const buf = Buffer.from(shot.data, 'base64');

      const previewPath = previewFrameMap.get(i);
      if (previewPath) fs.writeFileSync(previewPath, buf);

      if (!ffmpeg.stdin.write(buf)) {
        await new Promise((res) => ffmpeg.stdin.once('drain', res));
      }

      if ((i + 1) % 300 === 0 || i === TOTAL_FRAMES - 1) {
        const elapsed = ((Date.now() - tStart) / 1000).toFixed(1);
        const fpsActual = ((i + 1) / Math.max(0.1, (Date.now() - tStart) / 1000)).toFixed(1);
        console.log(`Captured ${i + 1}/${TOTAL_FRAMES} frames (${elapsed}s elapsed, ${fpsActual} fps)`);
      }
    }

    ffmpeg.stdin.end();
    await new Promise((resolve, reject) => {
      ffmpeg.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
    });

    const mb = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
    console.log(`MASTER FILM COMPLETE: ${OUT_MP4} (${mb} MB)`);
  } finally {
    try { cdp?.close(); } catch {}
    try { chrome.kill('SIGKILL'); } catch {}
    await sleep(400);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    try { if (fs.existsSync(AUDIO_WAV)) fs.unlinkSync(AUDIO_WAV); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
