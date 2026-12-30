// ai-skip.js — the AI skip ("Granite Gordie") picks a shot by the situation:
// guard early, take out the opponent's closest stone when behind, draw to
// the button when ahead. Aim error shrinks with difficulty.
import { SHEET, drawSpeed } from './physics.js';

export const DIFFICULTIES = {
  club: { name: 'Club', aimErr: 30, weightErr: 0.12 },
  league: { name: 'League', aimErr: 16, weightErr: 0.07 },
  championship: { name: 'Championship', aimErr: 8, weightErr: 0.04 },
};

function gauss(rng) {
  // Box-Muller, mean 0, sd 1.
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function closestInHouse(stones, team) {
  let best = null, bestD = Infinity;
  for (const s of stones) {
    if (s.team !== team) continue;
    const d = Math.hypot(s.x - SHEET.cx, s.y - SHEET.teeY);
    if (d <= SHEET.houseR && d < bestD) { best = s; bestD = d; }
  }
  return best;
}

// Returns { targetX, targetY, weight, rot, call } — the skip's call.
// `state`: { stones, throwIndex, scoreYou, scoreAi, hammer, difficulty, rng }
export function chooseShot(state) {
  const { stones, throwIndex, scoreYou, scoreAi, difficulty, rng } = state;
  const d = DIFFICULTIES[difficulty] || DIFFICULTIES.league;
  const opp = closestInHouse(stones, 'you');
  const mine = closestInHouse(stones, 'ai');
  let targetX, targetY, weight, rot, call;

  if (throwIndex < 4 && !stones.some((s) => s.team === 'ai' && Math.abs(s.x - SHEET.cx) < 130 && s.y > SHEET.teeY && s.y < SHEET.hogY)) {
    // Early end: set a guard in front of the house.
    targetX = SHEET.cx + (rng() < 0.5 ? -70 : 70);
    targetY = SHEET.hogY - 90;
    weight = 0.78;
    rot = targetX < SHEET.cx ? 1 : -1;
    call = 'Guard up, nice and tight!';
  } else if (opp && (!mine || Math.hypot(opp.x - SHEET.cx, opp.y - SHEET.teeY) < Math.hypot(mine.x - SHEET.cx, mine.y - SHEET.teeY))) {
    // Behind in the house: take the opponent's closest stone out.
    targetX = opp.x; targetY = opp.y;
    weight = 1.55;
    rot = opp.x < SHEET.cx ? 1 : -1;
    call = 'Take it OUT. No mercy!';
  } else if (scoreAi > scoreYou && throwIndex >= 12) {
    // Ahead late: draw behind cover.
    targetX = SHEET.cx + (rng() < 0.5 ? -34 : 34);
    targetY = SHEET.teeY + 40;
    weight = 1.0;
    rot = targetX < SHEET.cx ? 1 : -1;
    call = 'Draw behind cover. Easy does it.';
  } else {
    // Default: draw to the button.
    targetX = SHEET.cx + (rng() < 0.5 ? -14 : 14);
    targetY = SHEET.teeY;
    weight = 1.0;
    rot = targetX < SHEET.cx ? 1 : -1;
    call = 'Draw to the button. Trust the ice!';
  }

  // Aim + weight error by difficulty.
  targetX += gauss(rng) * d.aimErr;
  targetY += gauss(rng) * d.aimErr * 0.7;
  weight *= 1 + gauss(rng) * d.weightErr;
  // Speed to reach the target from the hack, scaled by the shot weight.
  const dist = Math.hypot(targetX - SHEET.cx, targetY - SHEET.hackY);
  const speed = drawSpeed(dist) * weight;
  return { targetX, targetY, speed, rot, call };
}
