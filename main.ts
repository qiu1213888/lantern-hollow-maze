// Lantern Hollow — make.fun hand-in program (Node 22+, standard library only).
//
// The game itself is the static site under game/ (index.html plus ES modules,
// no build step, no network). This program hands it in: it copies game/ and
// screenshots/ from beside this file into the output directory (/output in
// the grader, or MAKEFUN_OUTPUT_DIR locally), reads every copied file back
// and compares it byte for byte with the source, then writes dossier.json
// with the vendored make.fun library so the judge can read the entry.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts --port 8901   then open the printed URL.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, mirrored so a local run refuses exactly what the
// grader would refuse instead of handing in a doomed entry.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

interface CopiedFile {
  from: string;
  to: string;
  bytes: number;
}

// Walk a directory tree in sorted order (deterministic output), copying
// each regular file and refusing links or special files outright.
function copyTree(sourceDir: string, targetDir: string, copied: CopiedFile[]): void {
  mkdirSync(targetDir, { recursive: true });
  const entries = readdirSync(sourceDir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(sourceDir, entry.name);
    const to = join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copyTree(from, to, copied);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      copied.push({ from, to, bytes: statSync(from).size });
    } else {
      throw new Error(`refusing to hand in a non-regular file: ${relative(repoRoot, from)}`);
    }
  }
}

// Read every copied file back and demand identical bytes; a truncated or
// corrupted copy must fail here, loudly, not in front of the judge.
function verifyCopies(copied: CopiedFile[]): void {
  for (const file of copied) {
    const source = readFileSync(file.from);
    const landed = readFileSync(file.to);
    if (source.length !== landed.length || !source.equals(landed)) {
      throw new Error(`copy verification failed for ${relative(repoRoot, file.from)}`);
    }
  }
}

function handIn(): void {
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    throw new Error('game/index.html is missing — nothing to hand in');
  }

  mkdirSync(outputDir, { recursive: true });
  const copied: CopiedFile[] = [];
  copyTree(gameDir, join(outputDir, 'game'), copied);
  if (existsSync(shotsDir)) {
    copyTree(shotsDir, join(outputDir, 'screenshots'), copied);
  } else {
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  }
  verifyCopies(copied);

  let dossier: string;
  try {
    dossier = buildDossier(outputDir, caps);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused: ${err.message}`);
      console.error('main.ts: check screenshot count/size and game/ file caps, then re-run locally.');
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  const gameFiles = copied.filter((f) => f.from.startsWith(gameDir));
  const shotFiles = copied.filter((f) => f.from.startsWith(shotsDir));
  const sum = (files: CopiedFile[]) => files.reduce((total, f) => total + f.bytes, 0);
  console.log(
    `Lantern Hollow handed in: ${gameFiles.length} game files (${sum(gameFiles)} bytes), ` +
      `${shotFiles.length} screenshots (${sum(shotFiles)} bytes), ` +
      `dossier.json ${Buffer.byteLength(dossier)} bytes, copies verified byte for byte.`,
  );
}

handIn();
