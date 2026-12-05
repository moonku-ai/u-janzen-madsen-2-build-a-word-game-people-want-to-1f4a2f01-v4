// main.ts — Wordkitchen's hand-in program (Node 22, standard library only).
//
// What it does: takes this repository's game/ and screenshots/ folders and
// lays them out in the output directory the grader reads, then writes the
// dossier.json the judge reads, using the vendored make.fun dossier library.
//
// Run it locally the way the grader runs it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Inside the grader the output directory is /output and the repository is
// read-only. It writes nothing anywhere else.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The repository root is the folder holding this file.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function fail(message: string): never {
  console.error('wordkitchen hand-in: ' + message);
  process.exit(1);
}

const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
if (!existsSync(gameDir)) fail('no game/ folder beside main.ts — nothing to hand in.');
if (!existsSync(shotsDir)) fail('no screenshots/ folder beside main.ts — the judge needs 3 or 4 screenshots.');

mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

// The gate's caps for this bounty (reference/gate.json): the text cap shapes
// the dossier bytes; the rest refuse an entry the gate would refuse anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (err instanceof DossierError) {
    // buildDossier stops at its first refusal; name it plainly so a local run
    // shows what to fix before submitting.
    const limit = (err as { limit?: string }).limit;
    fail(
      'dossier refused' +
        (limit ? ' (cap: ' + limit + ')' : '') +
        ': ' + err.message,
    );
  }
  throw err;
}

console.log('wordkitchen hand-in: wrote ' + join(outDir, 'dossier.json'));
