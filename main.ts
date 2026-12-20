// UNDERCROFT entry (Node 22, standard library only): the game lives in game/ — plain static
// files a desktop browser loads offline (index.html plus its ES modules, no library, no network
// request) — and this program hands it in. It copies game/ and screenshots/ from beside this file
// to /output (MAKEFUN_OUTPUT_DIR stands in for /output outside the grader) and writes
// /output/dossier.json, the summary the judge reads, using the kit's vendored library, unchanged.
//
// Run it locally, then play at http://localhost:8080 (served by serve.ts):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: over any of these, the scorer refuses the entry, so refuse it here first.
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
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = readdirSync(join(out, 'screenshots'));
  const dossierBytes = lstatSync(join(out, 'dossier.json')).size;
  console.log(`dossier.json written (${dossierBytes.toLocaleString('en-US')} bytes): game/ + ${shots.length} screenshot(s) handed in`);
  const textBytes = Buffer.byteLength(dossierTextSummary(out));
  console.log(`dossier text: ${textBytes.toLocaleString('en-US')} bytes of source shown (cap ${caps.text_max_bytes.toLocaleString('en-US')})`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: buildDossier refused the entry: ${err.message}`);
  console.error(localLayoutReport(out, caps));
  process.exitCode = 1;
}

// The dossier's text is the entry's own source; report how much of it the judge will see.
function dossierTextSummary(dir: string): string {
  const dossier = JSON.parse(new TextDecoder().decode(new Uint8Array(readFileSync(join(dir, 'dossier.json')))));
  return String((dossier as { text?: string }).text ?? '');
}

// A short local read of the layout, so a refusal here can be fixed before the scorer ever sees it.
function localLayoutReport(dir: string, caps: DossierCaps): string {
  const lines: string[] = [];
  const treeDir = join(dir, 'game');
  try {
    const entries = readdirSync(treeDir);
    lines.push(`  game/ holds ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} at its root: ${entries.join(', ')}`);
  } catch {
    lines.push('  game/ is missing — index.html must sit at its root');
  }
  try {
    const shots = readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.'));
    for (const name of shots) {
      const bytes = lstatSync(join(dir, 'screenshots', name)).size;
      const over = bytes > (caps.screenshots?.max_bytes ?? Infinity) ? ' OVER THE CAP' : '';
      lines.push(`  screenshots/${name}: ${bytes} bytes${over}`);
    }
    if (shots.length < 3) lines.push(`  screenshots/ holds ${shots.length} images — the entry needs 3 or 4`);
  } catch {
    lines.push('  screenshots/ is missing — hand in 3 or 4 PNG or JPEG renders');
  }
  return lines.join('\n');
}
