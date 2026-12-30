// stones.js — the grumpy stones: faces, moods, and the complaints they
// mutter in speech bubbles. The humor lives in the screenshots.
export const COMPLAINTS = {
  hit: [
    'Not the takeout again!',
    'HEY! I was comfortable!',
    'Rude. Very rude.',
    'Watch the granite!',
    'I had a GREAT spot!',
  ],
  hogged: [
    "I didn't even get there…",
    'My legs! I mean… my granite!',
    'Hogged?! I was warming up!',
  ],
  out: [
    'I was happy where I was!',
    'Too far! TOO FAR!',
    'This is NOT my house!',
  ],
  guard: [
    'Ha! Rules are rules.',
    'You cannot move me. I am a GUARD.',
  ],
  scored: [
    'I belong here.',
    'Top of the house, obviously.',
    'See? I told you I was good.',
  ],
  sweep: [
    "Sweep harder, I'm heavy!",
    'LEFT! No, RIGHT! Ugh.',
    'Faster! My ice is melting!',
  ],
};

export const SKIP_CALLS = [
  'HARD! HARDER!',
  'Whoa… WHOA!',
  'Sweep, ye stone, SWEEP!',
  'Nice weight! Keep it clean!',
  'Easy… easy… NOW HARD!',
];

export function pick(rng, list) { return list[Math.floor(rng() * list.length)]; }

// Give a stone a speech bubble for `ms` milliseconds of game time.
export function say(stone, text, nowMs, ms = 2600) {
  stone.bubble = { text, until: nowMs + ms };
}

export function clearBubble(stone) { stone.bubble = null; }

// Mood by what just happened; the face is drawn from the mood.
export function setMood(stone, mood) { stone.mood = mood; }
