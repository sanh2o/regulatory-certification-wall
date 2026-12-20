import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  indexGates,
  frontierErosion,
  evaluateGatePathScenario,
  summarizeCliffs,
} from '../web/js/model.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/data/cert_wall.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'results');
const GATES_BY_ID = indexGates(DATA.gates);

// Reference benchmark scenario for cross-path comparison
const REF = {
  overlap: 0.25,
  extraDelayMo: 0,
  peakAnnualRevM: 500,
  wacc: 0.1,
  exclusivityYrs: 10,
  grossMargin: 0.7,
};

function csvEsc(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const rows = DATA.gatePaths.map((p) => {
  const sc = evaluateGatePathScenario(p, GATES_BY_ID, REF);
  return {
    fh: sc.path.fh,
    name: sc.path.name,
    industry: sc.path.indShort,
    stages: sc.path.stageCount,
    gates: sc.path.gateCount,
    seq_low_mo: sc.path.seqMo.low.toFixed(1),
    seq_mid_mo: sc.path.seqMo.mid.toFixed(1),
    seq_high_mo: sc.path.seqMo.high.toFixed(1),
    par_low_mo: sc.path.parMo.low.toFixed(1),
    par_mid_mo: sc.path.parMo.mid.toFixed(1),
    par_high_mo: sc.path.parMo.high.toFixed(1),
    saved_mid_mo: sc.path.delaySavedMo.mid.toFixed(1),
    cost_low_k: sc.path.costK.low.toFixed(0),
    cost_mid_k: sc.path.costK.mid.toFixed(0),
    cost_high_k: sc.path.costK.high.toFixed(0),
    official_fee_usd: sc.path.officialFeeUsd.toFixed(0),
    frontier_pace_pct: (sc.path.frontierPace * 100).toFixed(1),
    erosion_seq_mid_pct: (sc.path.erosionSeq.mid * 100).toFixed(2),
    erosion_par_mid_pct: (sc.path.erosionPar.mid * 100).toFixed(2),
    npv_loss_seq_m: sc.npvSeq.npvLostToDelayM.toFixed(2),
    npv_loss_par_m: sc.npvPar.npvLostToDelayM.toFixed(2),
    npv_saved_par_m: sc.parallelNpvSavedM.toFixed(2),
    _sortSeqMo: sc.path.seqMo.mid,
    _sortCostK: sc.path.costK.mid,
  };
}).sort((a, b) => (b._sortSeqMo - a._sortSeqMo) || (b._sortCostK - a._sortCostK) || a.fh.localeCompare(b.fh));

const COLS = [
  'fh', 'name', 'industry', 'stages', 'gates',
  'seq_low_mo', 'seq_mid_mo', 'seq_high_mo',
  'par_low_mo', 'par_mid_mo', 'par_high_mo',
  'saved_mid_mo', 'cost_low_k', 'cost_mid_k', 'cost_high_k',
  'official_fee_usd', 'frontier_pace_pct',
  'erosion_seq_mid_pct', 'erosion_par_mid_pct',
  'npv_loss_seq_m', 'npv_loss_par_m', 'npv_saved_par_m',
];

fs.mkdirSync(OUT_DIR, { recursive: true });
const csvLines = [COLS.join(',')];
for (const r of rows) {
  csvLines.push(COLS.map((c) => csvEsc(r[c])).join(','));
}
fs.writeFileSync(path.join(OUT_DIR, 'results.csv'), csvLines.join('\n') + '\n', 'utf8');

// Summarize patent cliffs and mega-gates
const cliffSum = summarizeCliffs(DATA.cliffs, DATA.cliffTypes, 2026);
const standalone = DATA.meta.standaloneGateIds
  .map((id) => GATES_BY_ID.get(id))
  .filter(Boolean)
  .sort((a, b) => (b.k[1] - a.k[1]) || (b.mo[1] - a.mo[1]));

const longest = rows[0];
const costliest = [...rows].sort((a, b) => b._sortCostK - a._sortCostK)[0];
const highestErosion = [...rows].sort((a, b) => Number(b.erosion_seq_mid_pct) - Number(a.erosion_seq_mid_pct))[0];

const md = [
  '# Results — The Regulatory Certification Wall & Frontier Erosion Clock',
  '',
  'Deterministic snapshot generated from `web/data/cert_wall.json` via `web/js/model.js`.',
  '',
  '## Dataset Counts',
  `- Certification gates: **${DATA.gates.length}**`,
  `- End-to-end certification paths (\`gatePaths\`): **${DATA.gatePaths.length}**`,
  `- Blockbuster patent cliffs: **${DATA.cliffs.length}** (**$${cliffSum.totalSalesBn.toFixed(2)}B/yr** total reference sales)`,
  `- Regulated/frontier industries: **${DATA.industries.length}**`,
  '',
  '## Headline Findings',
  `- **Longest certification path:** \`${longest.fh}\` (${longest.name}) — **${longest.seq_mid_mo} mo** sequential midpoint (${longest.seq_low_mo}–${longest.seq_high_mo} mo range).`,
  `- **Costliest certification path:** \`${costliest.fh}\` (${costliest.name}) — **$${(Number(costliest.cost_mid_k) / 1000).toFixed(2)}M** direct cash burn midpoint ($${(Number(costliest.cost_low_k) / 1000).toFixed(2)}–$${(Number(costliest.cost_high_k) / 1000).toFixed(2)}M).`,
  `- **Fastest frontier erosion on path:** \`${highestErosion.fh}\` (${highestErosion.industry}) — **+${highestErosion.erosion_seq_mid_pct}%** global frontier advance during sequential approval at \`f = ${highestErosion.frontier_pace_pct}%/yr\`.`,
  `- **Standalone mega-gate:** \`g-tc\` (${GATES_BY_ID.get('g-tc').n}) — **60–120 mo** and **$1.0–2.0B** direct certification cost.`,
  '',
  '## Certification Paths (Reference Benchmark: 25% Stage Overlap, $500M Peak Rev, 70% GM, 10% WACC, 10-yr Exclusivity)',
  '',
  '| Path ID | Industry | Seq Mid (mo) | Par Mid (mo) | Direct Cost Mid ($M) | Fee ($) | Frontier `f` | Erosion Seq | NPV Loss Seq ($M) |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|',
  ...rows.map((r) =>
    `| \`${r.fh}\` | ${r.industry} | ${r.seq_mid_mo} | ${r.par_mid_mo} | ${(Number(r.cost_mid_k) / 1000).toFixed(2)} | ${Number(r.official_fee_usd).toLocaleString('en-US')} | ${r.frontier_pace_pct}% | +${r.erosion_seq_mid_pct}% | $${r.npv_loss_seq_m} |`
  ),
  '',
  '## Standalone Reference Gates (Not in `gatePaths`)',
  '',
  '| Gate ID | Name | Body | Months | Direct Cost ($k) | Official Fee ($) |',
  '|---|---|---|---:|---:|---:|',
  ...standalone.map((g) =>
    `| \`${g.id}\` | ${g.n} | ${g.body} | ${g.mo[0]}–${g.mo[1]} | ${g.k[0].toLocaleString('en-US')}–${g.k[1].toLocaleString('en-US')} | ${g.fee == null ? '—' : g.fee.toLocaleString('en-US')} |`
  ),
  '',
  '## 4-Year Approval Queue: Frontier Erosion Matrix',
  '',
  '| Annual Frontier Pace `f` | 2 yr Queue | 4 yr Queue | 6 yr Queue | 8 yr Queue |',
  '|---:|---:|---:|---:|---:|',
  ...[0.01, 0.03, 0.05, 0.08, 0.10, 0.15].map((f) =>
    `| ${(f * 100).toFixed(0)}% | +${(frontierErosion(f, 24) * 100).toFixed(1)}% | +${(frontierErosion(f, 48) * 100).toFixed(1)}% | +${(frontierErosion(f, 72) * 100).toFixed(1)}% | +${(frontierErosion(f, 96) * 100).toFixed(1)}% |`
  ),
  '',
  '## Patent-Cliff Summary by Molecule Type',
  '',
  '| Type | Drugs | Total Sales ($B/yr) | Post-Entry Uptake | Price Share | India Share |',
  '|---|---:|---:|---:|---:|---:|',
  ...Object.values(cliffSum.byType).map((t) =>
    `| ${t.label} | ${t.count} | $${t.salesBn.toFixed(2)} | ${(t.uptake * 100).toFixed(0)}% | ${(t.price * 100).toFixed(0)}% | ${(t.indiaShare * 100).toFixed(0)}% |`
  ),
  '',
  `Top upcoming expiries: ${cliffSum.ranked.slice(0, 5).map((c) => `${c.brand} ($${c.sales}B, US ${c.us})`).join('; ')}.`,
  '',
  'Note: US FDA / EMA / DGCA / CDSCO / notified-body timelines and direct cost ranges carry ManufacturingAtlas confidence grades (B/C).',
  '',
];

fs.writeFileSync(path.join(OUT_DIR, 'RESULTS.md'), md.join('\n'), 'utf8');
console.log(`Wrote ${rows.length} rows to results/results.csv and results/RESULTS.md`);
