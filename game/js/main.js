// main.js — Grumpy Granite: game loop, input, state machine, demo staging.
// State machine: title → aim → sliding → (next throw) → endSummary → final.
// Demo mode (?demo=cover|takeout|sweep|final) stages a board state by
// running scripted throws through the REAL physics, then freezes it for a
// screenshot — every screenshot is a real render of the game's own code.
import { SHEET, STOP_SPEED, createStone, drawSpeed, stepStone, collideStones, inHouse, isOutOfBounds, isHogged, distToButton, mulberry32 } from './physics.js';
import { createSweepState, addBrushMark, ageTrail, clearTrail } from './sweeping.js';
import { chooseShot, DIFFICULTIES } from './ai-skip.js';
import { scoreEnd, guardZoneCheck, nextHammer } from './scoring.js';
import { COMPLAINTS, SKIP_CALLS, pick, say, setMood } from './stones.js';
import { createIce, draw } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const ice = createIce();
const params = new URLSearchParams(location.search);

function freshState() {
  return {
    screen: 'title', end: 1, throwIndex: 0, hammer: 'you',
    scoreYou: 0, scoreAi: 0, turn: 'ai',
    stones: [], sweep: createSweepState(),
    aim: { x: SHEET.cx, y: SHEET.teeY, dragging: false, rot: 1, takeout: false },
    skipCall: 'Welcome to the rink!', skipCallUntil: 0,
    log: [], grumbles: [],
    difficulty: 'league',
    endResult: null, finalWinner: null,
    rng: mulberry32(20261230),
    frozenNow: null,
  };
}

const state = freshState();
let aiTimer = 0;
let audioCtx = null;

function beep(freq, dur = 0.08, vol = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.value = vol;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch { /* sound is optional */ }
}

function nowMs() { return state.frozenNow !== null ? state.frozenNow : performance.now(); }

function log(line) {
  state.log.push(line);
  if (state.log.length > 20) state.log.shift();
}
function grumble(line) {
  state.grumbles.push(line);
  if (state.grumbles.length > 20) state.grumbles.shift();
}

// ---- throw flow ----
function startThrow() {
  const team = state.turn;
  const stone = createStone(team, SHEET.cx, SHEET.hackY);
  stone.delivered = true;
  state.stones.push(stone);
  state.current = stone;
  state.screen = 'aim';
  state.aim.dragging = false;
  state.aim.rot = 1;
  clearTrail(state.sweep);
}

function throwStone(vx, vy, rot) {
  const s = state.current;
  s.vx = vx; s.vy = vy; s.rot = rot;
  s.moving = true;
  setMood(s, 'worried');
  state.screen = 'sliding';
  beep(220, 0.06, 0.04);
  log(`${state.turn === 'you' ? 'YOU' : 'GRUMPS'} throws stone ${state.throwIndex + 1}/16`);
}

function playerThrowFromDrag(dx, dy, takeout) {
  const len = Math.hypot(dx, dy);
  if (len < 30) return; // too short: not a throw
  const k = 0.29;
  const speed = Math.min(300, len * k) * (takeout ? 1.55 : 1);
  const nx = dx / len, ny = dy / len;
  throwStone(nx * speed, ny * speed, state.aim.rot);
}

function aiThrow() {
  const shot = chooseShot({
    stones: state.stones, throwIndex: state.throwIndex,
    scoreYou: state.scoreYou, scoreAi: state.scoreAi,
    hammer: state.hammer, difficulty: state.difficulty, rng: state.rng,
  });
  state.skipCall = 'Gordie: ' + shot.call;
  state.skipCallUntil = nowMs() + 3000;
  const s = state.current;
  const dx = shot.targetX - SHEET.cx, dy = shot.targetY - SHEET.hackY;
  const len = Math.hypot(dx, dy) || 1;
  throwStone((dx / len) * shot.speed, (dy / len) * shot.speed, shot.rot);
}

function resolveThrow() {
  const s = state.current;
  const pre = state.preSnapshot || [];
  let removed = false;
  // Hog line: a stone that stops before the far hog line is removed.
  if (s && !s.removed && isHogged(s)) {
    s.removed = true; removed = true;
    setMood(s, 'dizzy');
    say(s, pick(state.rng, COMPLAINTS.hogged), nowMs());
    grumble('HOGGED! ' + (s.bubble ? s.bubble.text : ''));
    log('Stone hogged — removed');
  }
  // Out of bounds.
  if (s && !s.removed && isOutOfBounds(s)) {
    s.removed = true; removed = true;
    setMood(s, 'dizzy');
    say(s, pick(state.rng, COMPLAINTS.out), nowMs());
    grumble('OUT! ' + (s.bubble ? s.bubble.text : ''));
    log('Stone out of bounds — removed');
  }
  // Free-guard zone (first 4 stones of the end).
  const fgz = guardZoneCheck(pre, s, state.throwIndex + 1);
  if (fgz.violated) {
    removed = true;
    for (const g of fgz.restored) {
      setMood(g, 'smug');
      say(g, pick(state.rng, COMPLAINTS.guard), nowMs());
    }
    grumble('FOUL — guard restored!');
    log('Free-guard foul — guard restored, shooter removed');
  }
  // Any stone that went out during the slide is removed too.
  for (const st of state.stones) {
    if (st !== s && !st.removed && isOutOfBounds(st)) {
      st.removed = true;
      setMood(st, 'dizzy');
      say(st, pick(state.rng, COMPLAINTS.out), nowMs());
      grumble('OUT! ' + (st.bubble ? st.bubble.text : ''));
    }
  }
  // The delivered stone's mood settles.
  if (s && !s.removed) {
    setMood(s, inHouse(s) ? 'smug' : 'grumpy');
    if (inHouse(s)) say(s, pick(state.rng, COMPLAINTS.scored), nowMs());
  }
  state.throwIndex++;
  state.current = null;
  if (state.throwIndex >= 16) {
    endScoring();
  } else {
    state.turn = state.turn === 'you' ? 'ai' : 'you';
    if (state.turn === 'ai') {
      aiTimer = nowMs() + 900;
    }
    // Snapshot positions for the next throw's free-guard check.
    state.preSnapshot = state.stones.filter((st) => !st.removed).map((st) => {
      const snap = Object.create(Object.getPrototypeOf(st));
      Object.assign(snap, st);
      snap.stone = st;
      return snap;
    });
    startThrow();
  }
}

function endScoring() {
  const r = scoreEnd(state.stones.filter((s) => !s.removed));
  state.endResult = r;
  if (r.winner === 'you') state.scoreYou += r.points;
  else if (r.winner === 'ai') state.scoreAi += r.points;
  if (r.winner) {
    log(`End ${state.end}: ${r.winner === 'you' ? 'YOU' : 'GRUMPS'} +${r.points}`);
    grumble(r.winner === 'you' ? 'The skip is pleased. For once.' : 'The Grumps cackle. Granite always wins.');
  } else {
    log(`End ${state.end}: blank end`);
  }
  beep(r.winner === 'you' ? 660 : 330, 0.15, 0.05);
  state.screen = 'endSummary';
}

function nextEnd() {
  state.hammer = nextHammer(state.endResult ? state.endResult.winner : null, state.hammer);
  state.end++;
  if (state.end > 8) {
    state.screen = 'final';
    // Clear speech bubbles: on the final screen they would overlap the
    // final quote (a stone's bubble can hang over the quote line).
    state.stones.forEach((s) => { s.bubble = null; });
    state.finalWinner = state.scoreYou > state.scoreAi ? 'you' : state.scoreYou < state.scoreAi ? 'ai' : 'draw';
    return;
  }
  state.throwIndex = 0;
  state.stones = [];
  state.endResult = null;
  state.turn = state.hammer === 'you' ? 'ai' : 'you';
  state.preSnapshot = [];
  startThrow();
  if (state.turn === 'ai') aiTimer = nowMs() + 900;
}

// ---- input ----
const keys = {};
let sweepHeld = false;
let dragStart = null;

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
}

canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  if (state.screen === 'title') {
    state.screen = 'aim';
    state.turn = state.hammer === 'you' ? 'ai' : 'you';
    state.preSnapshot = [];
    startThrow();
    if (state.turn === 'ai') aiTimer = nowMs() + 900;
    return;
  }
  if (state.screen === 'endSummary') { nextEnd(); return; }
  if (state.screen === 'final') {
    Object.assign(state, freshState());
    return;
  }
  if (state.screen === 'aim' && state.turn === 'you') {
    dragStart = p;
    state.aim.dragging = true;
    state.aim.takeout = e.shiftKey;
    state.aim.x = p.x; state.aim.y = p.y;
  }
  if (state.screen === 'sliding') sweepHeld = true;
});
canvas.addEventListener('pointermove', (e) => {
  if (!state.aim.dragging) return;
  const p = canvasPos(e);
  state.aim.takeout = e.shiftKey;
  state.aim.x = p.x; state.aim.y = p.y;
});
canvas.addEventListener('pointerup', (e) => {
  if (state.screen === 'sliding') { sweepHeld = false; return; }
  if (state.aim.dragging && state.screen === 'aim' && state.turn === 'you') {
    const p = canvasPos(e);
    const dx = p.x - SHEET.cx, dy = p.y - SHEET.hackY;
    state.aim.dragging = false;
    playerThrowFromDrag(dx, dy, e.shiftKey);
  }
  dragStart = null;
});
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') { sweepHeld = true; e.preventDefault(); }
  if (e.key === 'q' || e.key === 'Q') state.aim.rot = -1;
  if (e.key === 'e' || e.key === 'E') state.aim.rot = 1;
  if (e.key === '1') state.difficulty = 'club';
  if (e.key === '2') state.difficulty = 'league';
  if (e.key === '3') state.difficulty = 'championship';
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') sweepHeld = false;
});

// ---- simulation ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 60);
  last = now;
  const t = nowMs();
  if (state.screen === 'sliding') {
    const sweeping = sweepHeld;
    state.sweep.active = sweeping;
    let anyMoving = false;
    for (const s of state.stones) {
      if (s.removed || !s.moving) continue;
      if (s === state.current && sweeping) addBrushMark(state.sweep, s.x, s.y + 14);
      if (stepStone(s, dt, s === state.current && sweeping)) anyMoving = true;
    }
    ageTrail(state.sweep, dt);
    const hits = collideStones(state.stones.filter((s) => !s.removed));
    for (const h of hits) {
      if (h.speed > 60) {
        beep(140 + Math.min(200, h.speed), 0.05, 0.04);
        setMood(h.b, 'angry');
        say(h.b, pick(state.rng, COMPLAINTS.hit), t);
        grumble('CRACK! ' + (h.b.bubble ? h.b.bubble.text : ''));
        if (h.a.moving) setMood(h.a, 'worried');
      }
      if (Math.hypot(h.a.vx, h.a.vy) > STOP_SPEED) anyMoving = true;
      if (Math.hypot(h.b.vx, h.b.vy) > STOP_SPEED) anyMoving = true;
    }
    if (!anyMoving) resolveThrow();
  }
  if (state.screen === 'aim' && state.turn === 'ai' && aiTimer && t >= aiTimer) {
    aiTimer = 0;
    aiThrow();
  }
  draw(ctx, state, ice, t);
  requestAnimationFrame(frame);
}

// ---- demo staging: scripted throws through the REAL physics ----
function simulateThrow(st, targetX, targetY, weight, rot, sweep) {
  const stone = createStone(st.turn, SHEET.cx, SHEET.hackY);
  stone.delivered = true;
  st.stones.push(stone);
  const dx = targetX - SHEET.cx, dy = targetY - SHEET.hackY;
  const len = Math.hypot(dx, dy) || 1;
  const speed = drawSpeed(len) * weight;
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.rot = rot;
  stone.moving = true;
  const dt = 1 / 60;
  let steps = 0;
  while (stone.moving && steps < 60 * 40) {
    if (sweep && stone.moving) addBrushMark(st.sweep, stone.x, stone.y + 14);
    stepStone(stone, dt, sweep);
    collideStones(st.stones.filter((s) => !s.removed));
    steps++;
  }
  // Remove hogged / out-of-bounds stones the way the real game does.
  for (const s2 of st.stones) {
    if (!s2.removed && (isHogged(s2) || isOutOfBounds(s2))) s2.removed = true;
  }
  st.throwIndex++;
  st.turn = st.turn === 'you' ? 'ai' : 'you';
}

function runDemo(kind) {
  const st = state;
  st.screen = 'demo';
  st.frozenNow = 1000000;
  const rng = mulberry32(77);
  st.rng = rng;
  st.end = kind === 'final' ? 8 : 3;
  st.scoreYou = kind === 'final' ? 5 : 4;
  st.scoreAi = kind === 'final' ? 4 : 2;
  st.hammer = 'you';
  st.turn = 'you';
  st.difficulty = 'league';
  st.skipCall = 'Gordie: Draw to the button. Trust the ice!';
  st.log = ['YOU throws stone 7/16', 'GRUMPS take-out! "HEY! I was comfortable!"', 'YOU draw — nice weight!', 'GRUMPS guard up, nice and tight!'];
  st.grumbles = ['"Not the takeout again!"', '"Sweep harder, I\'m heavy!"', '"I was happy where I was!"'];
  // Scripted throws (real physics): guards, draws, a takeout, a sweep draw.
  // Weights are speed multipliers on the draw speed to the target, so a
  // weight of 1.0 stops at the target; the swept draw uses 0.74 because
  // sweeping extends the slide (0.55x friction) and must still stop in play.
  const script = [
    { tx: SHEET.cx - 70, ty: SHEET.hogY - 90, w: 1.0, rot: 1, sweep: false, team: 'you' },
    { tx: SHEET.cx + 100, ty: SHEET.hogY - 90, w: 1.0, rot: -1, sweep: false, team: 'ai' },
    { tx: SHEET.cx - 10, ty: SHEET.teeY + 30, w: 1.0, rot: 1, sweep: false, team: 'you' },
    { tx: SHEET.cx + 20, ty: SHEET.teeY - 20, w: 1.0, rot: -1, sweep: false, team: 'ai' },
    { tx: SHEET.cx - 40, ty: SHEET.teeY + 60, w: 0.74, rot: 1, sweep: true, team: 'you' },
    { tx: SHEET.cx + 50, ty: SHEET.teeY + 10, w: 1.0, rot: -1, sweep: false, team: 'ai' },
  ];
  for (const th of script) {
    st.turn = th.team;
    simulateThrow(st, th.tx, th.ty, th.w, th.rot, th.sweep);
  }
  if (kind === 'takeout') {
    // A fresh stone mid-slide toward the closest red stone, target grumbling.
    const target = st.stones.filter((s) => s.team === 'you' && !s.removed)
      .sort((a, b) => distToButton(a) - distToButton(b))[0];
    if (target) { setMood(target, 'angry'); say(target, 'Not the takeout again!', st.frozenNow, 60000); }
    const s = createStone('ai', SHEET.cx + 30, 480);
    s.delivered = true; s.vx = -14; s.vy = -150; s.rot = -1; s.moving = true;
    setMood(s, 'worried');
    st.stones.push(s);
    st.current = s;
    st.skipCall = 'Gordie: Take it OUT. No mercy!';
  } else if (kind === 'sweep') {
    const s = createStone('you', SHEET.cx - 20, 460);
    s.delivered = true; s.vx = 10; s.vy = -140; s.rot = 1; s.moving = true;
    setMood(s, 'worried');
    say(s, "Sweep harder, I'm heavy!", st.frozenNow, 60000);
    st.stones.push(s);
    st.current = s;
    st.sweep.active = true;
    // One straight brush trail from the hack to the sliding stone. The
    // scripted sweep draw already left a trail; clear it first, or the
    // two trails fork into a Y near the stone.
    clearTrail(st.sweep);
    for (let i = 0; i < 60; i++) {
      const t = i / 59;
      addBrushMark(st.sweep, SHEET.cx - 20 * t, SHEET.hackY - (SHEET.hackY - 474) * t);
    }
    st.skipCall = 'Gordie: HARD! HARDER! SWEEP, ye stone!';
  } else {
    // cover / final: a smug stone on the button speaks, trail from the sweep draw stays.
    const best = st.stones.filter((s) => !s.removed)
      .sort((a, b) => distToButton(a) - distToButton(b))[0];
    if (best) { setMood(best, 'smug'); say(best, 'I belong here.', st.frozenNow, 60000); }
    const grumpy = st.stones.find((s) => s.team === 'ai' && !s.removed);
    if (grumpy) { setMood(grumpy, 'grumpy'); say(grumpy, 'I was happy where I was!', st.frozenNow, 60000); }
  }
  if (kind === 'final') {
    st.endResult = { winner: 'you', points: 2 };
    st.screen = 'final';
    // Same rule as the real transition: no bubbles on the final screen,
    // or a stone's bubble hangs over the final quote.
    st.stones.forEach((s) => { s.bubble = null; });
    st.scoreYou = 6; st.scoreAi = 4;
  }
}

// ---- boot ----
if (params.get('demo')) {
  runDemo(params.get('demo'));
} else {
  state.screen = 'title';
}

// Exposed for the headless play-test (CDP): state + helpers, no DOM writes.
window.__grumpy = {
  state,
  status() {
    return {
      screen: state.screen, end: state.end, throwIndex: state.throwIndex,
      turn: state.turn, hammer: state.hammer,
      scoreYou: state.scoreYou, scoreAi: state.scoreAi,
      stones: state.stones.filter((s) => !s.removed).length,
      inHouse: state.stones.filter((s) => !s.removed && inHouse(s)).length,
    };
  },
};

requestAnimationFrame(frame);
