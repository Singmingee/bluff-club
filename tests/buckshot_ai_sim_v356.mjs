// BUCKSHOT ROULETTE v3.5.6 — 4-tier dealer AI simulation (node wrapper around the browser-shared core)
//   node tests/buckshot_ai_sim_v356.mjs [games=1000] [seed=20261227] [out=json]
import { runSimulation } from './buckshot_ai_sim_core.js';
import fs from 'node:fs';
const GAMES = Number(process.argv[2] || 1000);
const SEED = Number(process.argv[3] || 20261227);
const OUT = process.argv[4] || '';
const out = runSimulation(GAMES, SEED);
console.log(JSON.stringify(out, null, 2));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
