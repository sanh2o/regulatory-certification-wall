import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  cleanZero,
  indexGates,
  frontierErosion,
  pvAnnuity,
  computePathMetrics,
  computeDelayNpvPenalty,
  evaluateGatePathScenario,
  summarizeCliffs,
} from '../web/js/model.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/data/cert_wall.json'), 'utf8'));
const GATES_BY_ID = indexGates(DATA.gates);

function assertNotNegZero(val, label = 'value') {
  assert.ok(!Object.is(val, -0), `${label} must not be -0`);
  assert.ok(Number.isFinite(val), `${label} must be finite, got ${val}`);
}

test('exact loaded source counts match ManufacturingAtlas', () => {
  assert.equal(DATA.gates.length, 26);
  assert.equal(DATA.gatePaths.length, 12);
  assert.equal(DATA.cliffs.length, 21);
  assert.equal(DATA.industries.length, 10);
});

test('all gatePaths reference valid gates and carry finite frontier pace', () => {
  for (const p of DATA.gatePaths) {
    assert.ok(p.stages.length >= 1, `${p.fh} has no stages`);
    for (const st of p.stages) {
      assert.ok(st.length >= 1, `${p.fh} has empty stage`);
      for (const gid of st) {
        assert.ok(GATES_BY_ID.has(gid), `missing gate ${gid} in ${p.fh}`);
      }
    }
    assertNotNegZero(p.frontierPace, `${p.fh}.frontierPace`);
  }
});

test('all industries carry complete ladderSummary stats', () => {
  for (const ind of DATA.industries) {
    const ls = ind.ladderSummary;
    assert.ok(ls.rungCount >= 5, `${ind.id} rungCount`);
    for (const k of ['avgF', 'maxF', 'topGm', 'maxBar', 'maxCapexM', 'maxYrs']) {
      assertNotNegZero(ls[k], `${ind.id}.${k}`);
    }
    assert.ok(ls.maxF >= ls.avgF, `${ind.id} maxF >= avgF`);
  }
});

test('parallel duration <= sequential duration across all paths and overlaps', () => {
  for (const overlap of [0, 0.25, 0.5, 0.8]) {
    for (const p of DATA.gatePaths) {
      const m = computePathMetrics(p, GATES_BY_ID, { overlap });
      assert.ok(m.parMo.low <= m.seqMo.low + 1e-9, `${p.fh} low @ ${overlap}`);
      assert.ok(m.parMo.mid <= m.seqMo.mid + 1e-9, `${p.fh} mid @ ${overlap}`);
      assert.ok(m.parMo.high <= m.seqMo.high + 1e-9, `${p.fh} high @ ${overlap}`);
      assert.ok(m.parMo.low >= m.maxGateMo.low - 1e-9, `${p.fh} low floor @ ${overlap}`);
      assert.ok(m.parMo.mid >= m.maxGateMo.mid - 1e-9, `${p.fh} mid floor @ ${overlap}`);
      assert.ok(m.parMo.high >= m.maxGateMo.high - 1e-9, `${p.fh} high floor @ ${overlap}`);
    }
  }
});

test('multi-gate concurrent stages strictly save months even at overlap 0', () => {
  for (const fh of ['med-consum', 'med-equip']) {
    const p = DATA.gatePaths.find((x) => x.fh === fh);
    const m = computePathMetrics(p, GATES_BY_ID, { overlap: 0 });
    assert.ok(m.parMo.mid < m.seqMo.mid, `${fh} should save months when concurrent gates run together`);
    assert.ok(m.delaySavedMo.mid > 0);
  }
});

test('single-gate paths have identical parallel and sequential duration', () => {
  for (const fh of ['ch-elec', 'in-service']) {
    const p = DATA.gatePaths.find((x) => x.fh === fh);
    for (const overlap of [0, 0.4, 0.8]) {
      const m = computePathMetrics(p, GATES_BY_ID, { overlap });
      assert.equal(m.parMo.low, m.seqMo.low);
      assert.equal(m.parMo.mid, m.seqMo.mid);
      assert.equal(m.parMo.high, m.seqMo.high);
    }
  }
});

test('official filing fees match FY 2026 source records exactly', () => {
  assert.equal(GATES_BY_ID.get('g-anda').fee, 358247);
  assert.equal(GATES_BY_ID.get('g-510k').fee, 26067);
  assert.equal(GATES_BY_ID.get('g-denovo').fee, 173782);
  assert.equal(GATES_BY_ID.get('g-pma').fee, 579272);
  const med = computePathMetrics(DATA.gatePaths.find((x) => x.fh === 'med-consum'), GATES_BY_ID);
  assert.equal(med.officialFeeUsd, 26067);
});

test('frontier erosion formula equals (1 + f)^(delayYears) - 1 exactly', () => {
  assert.equal(frontierErosion(0.08, 48), Math.pow(1.08, 4) - 1);
  assert.ok(frontierErosion(0.08, 48) > 0.30, '4 yr queue at 8%/yr exceeds 30% frontier lead');
  assert.equal(frontierErosion(0, 60), 0);
  assert.equal(frontierErosion(0.1, 0), 0);
  assertNotNegZero(frontierErosion(0, 0), 'erosion(0,0)');
});

test('frontier erosion is strictly monotonic with approval delay for positive f', () => {
  const delays = [0, 6, 12, 24, 36, 48, 72, 96];
  for (const f of [0.01, 0.03, 0.05, 0.1, 0.15]) {
    let prev = -1;
    for (const d of delays) {
      const e = frontierErosion(f, d);
      assertNotNegZero(e, `erosion(${f},${d})`);
      assert.ok(e > prev, `expected strict monotonicity for f=${f}, delay=${d}`);
      prev = e;
    }
  }
});

test('NPV penalty and window compression increase monotonically with approval delay', () => {
  const delays = [0, 12, 24, 48, 72, 96, 120];
  let prevLoss = -1;
  let prevEroded = -1;
  for (const delayMonths of delays) {
    const r = computeDelayNpvPenalty({
      peakAnnualRevM: 500,
      wacc: 0.1,
      exclusivityYrs: 10,
      delayMonths,
      cashBurnM: 20,
      grossMargin: 0.7,
    });
    assertNotNegZero(r.npvLostToDelayM, `npvLost @ ${delayMonths}`);
    assertNotNegZero(r.erodedExclYrs, `erodedExclYrs @ ${delayMonths}`);
    assert.ok(r.npvLostToDelayM > prevLoss, `NPV loss should strictly increase at ${delayMonths} mo`);
    assert.ok(r.erodedExclYrs > prevEroded, `eroded years should strictly increase at ${delayMonths} mo`);
    prevLoss = r.npvLostToDelayM;
    prevEroded = r.erodedExclYrs;
  }
});

test('zero-delay edge case produces exact +0 (no -0)', () => {
  const r = computeDelayNpvPenalty({
    peakAnnualRevM: 500,
    wacc: 0.1,
    exclusivityYrs: 10,
    delayMonths: 0,
    cashBurnM: 0,
    grossMargin: 1.0,
  });
  for (const k of ['delayYears', 'erodedExclYrs', 'erodedExclShare', 'npvLostToDelayM', 'shiftedDelayLossM', 'totalPenaltyM']) {
    assert.equal(Object.is(r[k], +0), true, `${k} should be +0`);
  }
  assert.equal(Object.is(cleanZero(-0), +0), true);
});

test('zero-WACC edge case yields exact linear annuity loss without NaN', () => {
  const r = computeDelayNpvPenalty({
    peakAnnualRevM: 200,
    wacc: 0,
    exclusivityYrs: 10,
    delayMonths: 24,
    cashBurnM: 10,
    grossMargin: 0.5,
  });
  assert.equal(pvAnnuity(100, 0, 10), 1000);
  assert.equal(r.basePvM, 1000);
  assert.equal(r.delayedPvM, 800);
  assert.equal(r.npvLostToDelayM, 200);
  assert.equal(r.totalPenaltyM, 210);
  assertNotNegZero(r.shiftedDelayLossM, 'shiftedDelayLossM@0wacc');
});

test('delay beyond exclusivity window caps remaining years at 0 and NPV loss at basePvM', () => {
  const r = computeDelayNpvPenalty({
    peakAnnualRevM: 400,
    wacc: 0.12,
    exclusivityYrs: 8,
    delayMonths: 144,
    cashBurnM: 50,
    grossMargin: 0.8,
  });
  assert.equal(r.remainingExclYrs, 0);
  assert.equal(r.erodedExclYrs, 8);
  assert.equal(r.delayedPvM, 0);
  assert.equal(r.npvLostToDelayM, r.basePvM);
  assert.equal(r.totalPenaltyM, r.basePvM + 50);
});

test('patent cliff summary reconciles counts and total sales by molecule type', () => {
  const s = summarizeCliffs(DATA.cliffs, DATA.cliffTypes, 2026);
  assert.equal(s.count, 21);
  const typeCount = Object.values(s.byType).reduce((acc, x) => acc + x.count, 0);
  const typeSales = Object.values(s.byType).reduce((acc, x) => acc + x.salesBn, 0);
  assert.equal(typeCount, 21);
  assert.ok(Math.abs(typeSales - s.totalSalesBn) < 0.02, `typeSales ${typeSales} vs total ${s.totalSalesBn}`);
  assert.equal(s.ranked[0].id, 'keytruda');
});

test('full evaluateGatePathScenario sweep returns finite, non-negative-zero values for all 12 paths', () => {
  for (const p of DATA.gatePaths) {
    const out = evaluateGatePathScenario(p, GATES_BY_ID, {
      overlap: 0.3,
      extraDelayMo: 6,
      peakAnnualRevM: 500,
      wacc: 0.1,
      exclusivityYrs: 10,
      grossMargin: 0.7,
    });
    assertNotNegZero(out.path.seqMo.mid, `${p.fh}.seqMo.mid`);
    assertNotNegZero(out.path.parMo.mid, `${p.fh}.parMo.mid`);
    assertNotNegZero(out.path.costUsdM.mid, `${p.fh}.costUsdM.mid`);
    assertNotNegZero(out.path.erosionSeq.mid, `${p.fh}.erosionSeq.mid`);
    assertNotNegZero(out.npvSeq.npvLostToDelayM, `${p.fh}.npvSeq.loss`);
    assertNotNegZero(out.npvPar.npvLostToDelayM, `${p.fh}.npvPar.loss`);
    assertNotNegZero(out.parallelNpvSavedM, `${p.fh}.parallelNpvSavedM`);
    assert.ok(out.npvPar.npvLostToDelayM <= out.npvSeq.npvLostToDelayM + 1e-9);
  }
});

test('biosimilar path is the longest and costliest gatePath', () => {
  const ranked = DATA.gatePaths.map((p) => computePathMetrics(p, GATES_BY_ID));
  const longest = [...ranked].sort((a, b) => b.seqMo.mid - a.seqMo.mid)[0];
  const costliest = [...ranked].sort((a, b) => b.costUsdM.mid - a.costUsdM.mid)[0];
  assert.equal(longest.fh, 'ph-biosim');
  assert.equal(costliest.fh, 'ph-biosim');
  assert.ok(longest.seqMo.mid >= 90);
  assert.ok(costliest.costUsdM.mid >= 150);
});
