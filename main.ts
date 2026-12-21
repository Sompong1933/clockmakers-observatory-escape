// THE CLOCKMAKER'S OBSERVATORY — an escape room, entered in make.fun's
// "Make the best escape room game".
//
// The game is the game/ folder beside this file: plain static files
// (index.html plus one ES module, no library, no network request) that a
// desktop browser plays offline. One room in a single frame: a stopped
// clock, a star chart with the clue hidden in plain sight, a desk drawer
// on a keypad, a safe on a rotary dial, a gear train missing its crank,
// an inventory bar, and a door wearing three locks.
//
// This program is the hand-in step the grader runs (Node 22): it copies
// game/ and screenshots/ to /output and writes /output/dossier.json with
// the vendored make.fun library, so the judge sees the screenshots and an
// outline of the source. It is deterministic: same input tree, same bytes.
//
// Run it the way the grader does, with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it with `node serve.ts`, then open http://localhost:8080.
// Screenshots: 1-room (inventory filled), 2-keypad, 3-dial, 4-dawn —
// real renders posed via ?shot=room|keypad|dial|win in game/src/main.js.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: at most 4 screenshots of 256 KiB, game/
// within 993 entries and 48 MiB, no path under game/ longer than 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  if (shots.length < 3) {
    console.error(`main.ts: only ${shots.length} screenshot(s) in screenshots/ — the bounty wants 3 or 4 real renders`);
    process.exitCode = 1;
  } else {
    console.log(`THE CLOCKMAKER'S OBSERVATORY handed in: game/, ${shots.length} screenshots (${shots.join(', ')}) and dossier.json written to`, out);
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written:', err.message);
  process.exitCode = 1;
}
