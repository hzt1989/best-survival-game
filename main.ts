// Emberwild's hand-in program (Node 22, standard library only): it copies
// game/ and screenshots/ from beside this file into the output directory and
// writes /output/dossier.json with the vendored make.fun library, so the
// scorer can rebuild the dossier byte for byte and compare.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice and both runs must write the same bytes: copying
// files and building the dossier are deterministic, so they do.

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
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

// A quick pre-flight of the caps buildDossier enforces, so a refusal names
// every broken rule at once instead of stopping at the first.
const problems = preflight(join(out, 'game'), join(out, 'screenshots'));
if (problems.length > 0) {
  console.error(`main.ts: refusing to write a dossier (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}

/** Every cap the scorer would refuse, as plain lines. No symlinks allowed. */
function preflight(gameDir, shotsDir) {
  const found = [];
  let entries = 0;
  let bytes = 0;
  const walk = (dir, rel) => {
    let list;
    try {
      list = readdirSync(dir, { withFileTypes: true });
    } catch {
      found.push(`game/${rel} cannot be read`);
      return;
    }
    for (const e of list) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
        found.push(`game/${path}: path is ${Buffer.byteLength(path)} bytes (max ${caps.game_path_max_bytes})`);
      }
      const full = join(dir, e.name);
      if (e.isSymbolicLink()) {
        found.push(`game/${path} is a symbolic link (game/ holds plain files only)`);
      } else if (e.isDirectory()) {
        walk(full, path);
      } else if (e.isFile()) {
        bytes += lstatSync(full).size;
        if (path === 'index.html' && lstatSync(full).size > 1048576) {
          found.push(`game/index.html is ${lstatSync(full).size} bytes (max 1048576)`);
        }
      } else {
        found.push(`game/${path} is not a plain file or directory`);
      }
    }
  };
  if (!existsSync(gameDir)) found.push('game/ is missing');
  else walk(gameDir, '');
  if (entries > caps.game_max_files) found.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) found.push(`game/ totals ${bytes} bytes (max ${caps.game_max_bytes})`);

  if (!existsSync(shotsDir)) {
    found.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length < 3 || shots.length > 4) found.push(`screenshots/ has ${shots.length} images (need 3 or 4)`);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`screenshots/${name}: bad name`);
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) found.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    }
  }
  return found;
}
