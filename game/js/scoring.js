// scoring.js — end scoring, hammer, and the free-guard zone rule.
// Pure ES module, no DOM: the unit tests import it in Node.
import { SHEET, inHouse, inGuardZone, distToButton } from './physics.js';

// Score an end: count the stones of the team whose stones are closest to
// the button, up to the opponent's closest stone. Returns
// { winner: 'you' | 'ai' | null, points, youClosest, aiClosest }.
export function scoreEnd(stones) {
  const inH = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (inH.length === 0) return { winner: null, points: 0, youClosest: null, aiClosest: null };
  const winner = inH[0].team;
  const oppClosest = inH.find((s) => s.team !== winner);
  const oppD = oppClosest ? distToButton(oppClosest) : Infinity;
  const points = inH.filter((s) => s.team === winner && distToButton(s) < oppD).length;
  const youClosest = inH.find((s) => s.team === 'you');
  const aiClosest = inH.find((s) => s.team === 'ai');
  return {
    winner, points,
    youClosest: youClosest ? distToButton(youClosest) : null,
    aiClosest: aiClosest ? distToButton(aiClosest) : null,
  };
}

// Free-guard zone: during the first 4 stones of an end, a guard (a stone
// between the hog line and the tee line, outside the house) may not be
// removed. If a guard moved, restore it and remove the delivered stone.
// `pre` is a snapshot [{ stone, x, y }] taken before the throw;
// `delivered` is the stone just thrown. Returns { violated, restored }.
export function guardZoneCheck(pre, delivered, throwIndex) {
  if (throwIndex > 4) return { violated: false, restored: [] };
  const restored = [];
  for (const snap of pre) {
    if (!inGuardZone(snap)) continue;
    const moved = Math.hypot(snap.stone.x - snap.x, snap.stone.y - snap.y);
    if (moved > 5) {
      snap.stone.x = snap.x;
      snap.stone.y = snap.y;
      snap.stone.vx = 0; snap.stone.vy = 0; snap.stone.moving = false;
      restored.push(snap.stone);
    }
  }
  if (restored.length > 0) {
    // The delivered stone is removed (foul) — mark it out of play.
    delivered.x = -100; delivered.y = -100; delivered.vx = 0; delivered.vy = 0;
    delivered.moving = false; delivered.removed = true;
    return { violated: true, restored };
  }
  return { violated: false, restored: [] };
}

// Hammer for the next end: the team that did NOT score gets it; a blank
// end keeps the hammer where it was.
export function nextHammer(lastWinner, currentHammer) {
  if (!lastWinner) return currentHammer;
  return lastWinner === 'you' ? 'ai' : 'you';
}
