// Render the 33 mm module film (src/lib/module-film.js) to an MP4: serves the built site, opens Inside a
// module with ?film in headless Chrome, takes every frame in order and pipes them to ffmpeg.
//
//   npm run build
//   npm run film -- --out C:/Videos/module-33.mp4            (3840 × 2160, 60 fps)
//   npm run film -- --out stills/module.mp4 --stills 5,12,30   (PNGs at those seconds, no video)
//   --vertical renders the tall cut for phones (1080 × 1920, wall of 4 rows by 5).
//   --film league --rows 21 renders the league board film (2, 3 or 21 rows).
//   --scale 1 renders 1920 × 1080, faster. --fast is for previews: JPEG frames and the GPU's encoder (NVENC);
//   without it, frames are PNG and x264 encodes at its slow preset, for the masters. --port uses a preview already running there (e.g. 4402).
//
// Needs Google Chrome and ffmpeg on the PATH.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const out = resolve(arg('out', 'module-33.mp4'));
const scale = Number(arg('scale', '2'));
const stills = arg('stills', '').split(',').filter(Boolean).map(Number);
const port = Number(arg('port', '4417'));
const vertical = process.argv.includes('--vertical'); // 1080 × 1920 for phones (rendered at --scale, then scaled to that)
// --from, --to (seconds): only that stretch, so a film whose frames don't depend on each other (build) can be
// rendered in parts at once and joined.
const from = Number(arg('from', '0')), to = Number(arg('to', 'Infinity'));
const fast = process.argv.includes('--fast');
const shot = (page) => page.screenshot(fast ? { type: 'jpeg', quality: 92 } : { type: 'png' });
const encoder = fast ? ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', '21', '-b:v', '0']
  : ['-c:v', 'libx264', '-preset', 'slow', '-crf', '15'];
// --film league --rows 2|3|21: the league board film (src/lib/league-film.js) instead of the module film.
const film = arg('film', '');
const rows = arg('rows', '');
// --art <file.json>: the printed digit flaps' outlines, served to the league film at film-art/digits.json so
// its digit flaps look as printed; without it, the film draws text and the demo's icons.
const art = arg('art', '');
const url = `http://localhost:${port}/split-flap/guide/module/?film${film ? '=' + film : ''}${rows ? '&rows=' + rows : ''}${vertical ? '&vertical' : ''}${process.argv.includes('--clean') ? '&clean' : ''}${arg('cam', '') ? '&cam=' + arg('cam', '') : ''}`; // --clean: no captions; --cam az,el,lo,hi,zoom,fov: a fixed camera (league film)

// Astro runs one preview per project: use one already serving on --port (left running), or start one and
// stop it, with everything it started, when done. On POSIX it leads its own process group, so the whole
// group is signalled; on Windows taskkill /T takes the tree.
const up = async () => { try { return (await fetch(url)).ok; } catch { return false; } };
const win = process.platform === 'win32';
const server = (await up()) ? null : spawn(win ? `npx astro preview --port ${port}` : 'npx', win ? [] : ['astro', 'preview', '--port', String(port)],
  { cwd: docs, shell: win, detached: !win, stdio: 'ignore' });
const serverExited = server && new Promise((r) => { server.once('exit', r); server.once('error', r); });
async function stop() {
  if (!server || server.exitCode !== null) return;
  if (win) spawn('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ }
  await Promise.race([serverExited, new Promise((r) => setTimeout(r, 5000))]);
}

// The video is encoded to a temporary file beside `out` and renamed over it only once ffmpeg succeeds, so a
// failed run leaves the last good video as it was. Each run has its own, so two runs never share one.
const partial = `${out}.${process.pid}-${randomUUID().slice(0, 8)}.partial`;
let browser, ffmpeg, encoded, done = false;
try {
  for (let i = 0; ; i++) {
    if (await up()) break;
    if (i > 60) throw new Error(`no site at ${url}: run npm run build first`);
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const page = await browser.newPage({ viewport: vertical ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  if (art) await readFile(resolve(art)); // a wrong --art path stops here, not after a long render without it
  await page.route('**/film-art/digits.json', async (route) => {
    try { await route.fulfill({ body: await readFile(resolve(art)), contentType: 'application/json' }); } catch { await route.fulfill({ status: 404 }); }
  });
  await page.goto(url);
  // Bring the viewer near the screen so it mounts (it loads lazily). Plain DOM scrolling: film mode hides the
  // page around the stage, so a visibility-checked scroll could wait on a hidden element.
  await page.evaluate(() => document.querySelector('[data-module-explained][data-size="33"]')?.scrollIntoView());
  await page.waitForFunction(() => window.mxFilm?.ready, null, { timeout: 180_000 });
  const { frames, fps, chapters } = await page.evaluate(() => ({ frames: window.mxFilm.frames, fps: window.mxFilm.fps, chapters: window.mxFilm.chapters }));
  // Chapters (the league film), for the video's description.
  for (const c of chapters || []) console.log(`${Math.floor(c.at / 60)}:${String(Math.floor(c.at % 60)).padStart(2, '0')} ${c.title}`);
  await mkdir(dirname(out), { recursive: true });

  if (stills.length) {
    // Run the frames in order up to each still (the camera eases frame to frame), drawing only the stills.
    const want = new Set(stills.map((s) => Math.round(s * fps)));
    const last = Math.max(...want);
    for (let i = 0; i <= last; i++) {
      await page.evaluate(([n, draw]) => window.mxFilm.frame(n, draw), [i, want.has(i)]);
      if (want.has(i)) {
        const file = out.replace(/\.mp4$/i, '') + `-${(i / fps).toFixed(1)}s.png`;
        await writeFile(file, await page.screenshot({ type: 'png' }));
        console.log(file);
      }
    }
  } else {
    ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', fast ? 'mjpeg' : 'png', '-framerate', String(fps), '-i', '-',
      ...(vertical ? ['-vf', 'scale=1080:1920:flags=lanczos'] : []), ...encoder, '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', '-f', 'mp4', partial],
    { stdio: ['pipe', 'inherit', 'inherit'] });
    // Its completion and errors are handled from the start: a missing ffmpeg or a closed pipe rejects
    // encoded instead of being thrown as unhandled.
    encoded = new Promise((res, rej) => {
      ffmpeg.once('error', rej);
      ffmpeg.once('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited with ${code}`))));
    });
    encoded.catch(() => {});
    ffmpeg.stdin.on('error', () => {}); // seen as encoded failing
    const started = Date.now();
    for (let i = Math.round(from * fps); i < Math.min(frames, Math.round(to * fps)); i++) {
      await page.evaluate((n) => window.mxFilm.frame(n), i);
      if (!ffmpeg.stdin.write(await shot(page))) await Promise.race([once(ffmpeg.stdin, 'drain'), encoded]);
      if (i % fps === 0 || i === frames - 1) {
        const left = ((Date.now() - started) / (i + 1)) * (frames - i - 1) / 1000;
        process.stdout.write(`\rframe ${i + 1} of ${frames}, about ${Math.ceil(left / 60)} min left   `);
      }
    }
    ffmpeg.stdin.end();
    await encoded;
    await rename(partial, out);
    done = true;
    console.log(`\n${out}`);
  }
} finally {
  // On any failure part way, stop the encoder too, so nothing is left waiting for more frames.
  if (ffmpeg && ffmpeg.exitCode === null && !ffmpeg.killed) { ffmpeg.stdin.destroy(); ffmpeg.kill(); await encoded?.catch(() => {}); }
  if (ffmpeg && !done) await rm(partial, { force: true });
  await browser?.close();
  await stop();
}
