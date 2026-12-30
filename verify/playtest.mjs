// playtest.mjs — headless Chrome CDP play-test for Grumpy Granite.
// Loads game/index.html from file:// (the sandbox browser blocks
// http://127.0.0.1 navigation), plays a real throw via mouse, asserts no
// console errors, state advances, and takes the 4 dossier screenshots from
// the game's own demo states (real renders of the game's own code).
// Run from the repo root:  node verify/playtest.mjs  (exit 0 = all pass)
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME_URL = 'file://' + join(ROOT, 'game', 'index.html');
const SHOTS = join(ROOT, 'screenshots');
const CHROME = '/opt/meta-chromium/chrome';
const POLICY = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_SHA = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} — ${detail}`); }
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) {
        for (const h of this.handlers) h(m);
      }
    };
  }
  send(method, params = {}) {
    return new Promise((res, rej) => {
      const id = ++this.id;
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(fn) { this.handlers.push(fn); }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  }
  async mouse(type, x, y, button = 'left') {
    await this.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 });
  }
  async shot(name, quality = 85) {
    // Clip exactly to the canvas element (1280x900) so the screenshot has
    // no page chrome or scrollbars.
    const rect = await this.eval(`(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);
    const r = await this.send('Page.captureScreenshot', {
      format: 'jpeg', quality,
      clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 },
    });
    const buf = Buffer.from(r.data, 'base64');
    const path = join(SHOTS, name);
    writeFileSync(path, buf);
    return buf.length;
  }
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--allow-file-access-from-files',
  `--hatch-webgl-allowed-domains-file=${POLICY}`,
  `--hatch-webgl-allowed-domains-sha256=${POLICY_SHA}`,
  '--remote-debugging-port=9222', '--window-size=1300,960', 'about:blank',
], { stdio: 'pipe' });

const errors = [];
const failedReqs = [];
let wsUrl = null;
for (let i = 0; i < 30 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
    const page = list.find((t) => t.type === 'page');
    if (page) wsUrl = page.webSocketDebuggerUrl;
  } catch { /* not up yet */ }
  if (!wsUrl) await sleep(500);
}
if (!wsUrl) { console.error('Chrome did not start'); process.exit(1); }

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('websocket connect timeout')), 10000);
  ws.onopen = () => { clearTimeout(t); resolve(); };
  ws.onerror = () => { clearTimeout(t); reject(new Error('websocket error')); };
});
const cdp = new CDP(ws);
cdp.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + JSON.stringify(m.params.args).slice(0, 300));
  if (m.method === 'Network.loadingFailed') failedReqs.push(m.params.errorText);
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) failedReqs.push(m.params.response.status + ' ' + m.params.url);
});
await cdp.send('Runtime.enable');
await cdp.send('Page.enable');
await cdp.send('Network.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 940, deviceScaleFactor: 1, mobile: false });

const BASE = GAME_URL;
try {
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(2000);
  const hasGrumpy = await cdp.eval(`typeof window.__grumpy === 'object'`);
  check('game boots and exposes __grumpy', hasGrumpy === true);
  const st0 = await cdp.eval(`window.__grumpy.status()`);
  check('title screen at boot', st0.screen === 'title', `screen=${st0.screen}`);

  // Click to start (title -> aim; AI has the hammer in end 1, so it throws first).
  const rect = await cdp.eval(`(() => { const r = document.getElementById('game').getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, h: r.height }; })()`);
  const px = (cx, cy) => ({ x: rect.left + (cx / 1280) * rect.w, y: rect.top + (cy / 900) * rect.h });
  const c = px(640, 450);
  await cdp.mouse('mousePressed', c.x, c.y);
  await cdp.mouse('mouseReleased', c.x, c.y);
  await sleep(500);
  const st1 = await cdp.eval(`window.__grumpy.status()`);
  check('click starts the game (title -> aim)', st1.screen === 'aim', `screen=${st1.screen}`);

  // Wait until it is the player's turn (AI throws first, ~9s max).
  let st = st1;
  for (let i = 0; i < 40 && !(st.screen === 'aim' && st.turn === 'you'); i++) {
    await sleep(500);
    st = await cdp.eval(`window.__grumpy.status()`);
  }
  check('player turn arrives after the AI throw', st.screen === 'aim' && st.turn === 'you', JSON.stringify(st));

  // Drag to throw: from the hack (640,840) up to (630,210) — a draw.
  const from = px(640, 840), to = px(630, 210);
  await cdp.mouse('mousePressed', from.x, from.y);
  for (let i = 1; i <= 8; i++) {
    await cdp.mouse('mouseMoved', from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
    await sleep(40);
  }
  await cdp.mouse('mouseReleased', to.x, to.y);
  await sleep(500);
  const st2 = await cdp.eval(`window.__grumpy.status()`);
  check('drag throws the stone (aim -> sliding)', st2.screen === 'sliding', `screen=${st2.screen}`);
  // Wait for the stone to stop and the throw to resolve (up to 12s).
  let st3 = st2;
  for (let i = 0; i < 48 && st3.throwIndex < 2; i++) {
    await sleep(500);
    st3 = await cdp.eval(`window.__grumpy.status()`);
  }
  check('throw resolves and the end advances', st3.throwIndex >= 2 && st3.stones >= 2, JSON.stringify(st3));

  check('no console errors or exceptions during play', errors.length === 0, errors.slice(0, 2).join(' | '));
  check('no failed network requests', failedReqs.length === 0, failedReqs.slice(0, 2).join(' | '));

  // Screenshots from the demo states (real renders of the game's own code).
  if (!existsSync(SHOTS)) mkdirSync(SHOTS, { recursive: true });
  const demos = [['cover', '01-cover.jpg'], ['takeout', '02-takeout.jpg'], ['sweep', '03-sweep.jpg'], ['final', '04-final.jpg']];
  for (const [demo, name] of demos) {
    await cdp.send('Page.navigate', { url: `${BASE}?demo=${demo}` });
    await sleep(1800);
    let size = await cdp.shot(name, 85);
    if (size > 262144) size = await cdp.shot(name, 70);
    if (size > 262144) size = await cdp.shot(name, 55);
    check(`screenshot ${name} <=256 KiB`, size <= 262144, `${size} bytes`);
  }
} finally {
  chrome.kill();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
