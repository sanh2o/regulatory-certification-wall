// Pure ESM calculation model for the Regulatory Certification Wall & Frontier Erosion Clock.
// Zero side effects, zero DOM access, zero -0 outputs.

/** Normalize -0 to +0 and guard non-finite values. */
export function cleanZero(x) {
  if (!Number.isFinite(x)) return 0;
  return x === 0 ? 0 : x;
}

/** Clamp x into [lo, hi]. */
export function clamp(x, lo, hi) {
  return cleanZero(Math.min(hi, Math.max(lo, x)));
}

/** Build a fast id -> gate lookup map from the gates array. */
export function indexGates(gates) {
  const map = new Map();
  for (const g of gates) map.set(g.id, g);
  return map;
}

/**
 * Frontier Erosion Penalty: how far ahead the global frontier moves during approval delay.
 * Formula: (1 + f)^(delayMonths / 12) - 1
 */
export function frontierErosion(frontierPace, delayMonths) {
  const f = Math.max(0, Number(frontierPace) || 0);
  const months = Math.max(0, Number(delayMonths) || 0);
  const delayYears = months / 12;
  if (f === 0 || delayYears === 0) return 0;
  return cleanZero(Math.pow(1 + f, delayYears) - 1);
}

/** Present value of a level annual cashflow stream `cf` over `years` at discount rate `r`. */
export function pvAnnuity(cf, r, years) {
  const flow = Number(cf) || 0;
  const rate = Math.max(0, Number(r) || 0);
  const t = Math.max(0, Number(years) || 0);
  if (flow === 0 || t === 0) return 0;
  if (rate === 0) return cleanZero(flow * t);
  return cleanZero(flow * (1 - Math.pow(1 + rate, -t)) / rate);
}

/**
 * Compute sequential vs. parallel filing durations, direct cash burn, official fees,
 * frontier erosion penalty, and per-gate timeline coordinates for a certification path.
 */
export function computePathMetrics(pathObj, gatesById, opts = {}) {
  const overlap = clamp(opts.overlap ?? 0, 0, 0.8);
  const extraDelayMo = Math.max(0, Number(opts.extraDelayMo ?? 0) || 0);
  const frontierPace = Math.max(0, Number(opts.frontierPace ?? pathObj.frontierPace ?? 0) || 0);
  const lookup = gatesById instanceof Map ? gatesById : indexGates(gatesById);

  const stagesRaw = pathObj.stages || [];
  const seen = new Set();
  const uniqueGates = [];

  let seqLow = 0;
  let seqMid = 0;
  let seqHigh = 0;

  let costLowK = 0;
  let costMidK = 0;
  let costHighK = 0;
  let officialFeeUsd = 0;

  let maxGateLow = 0;
  let maxGateMid = 0;
  let maxGateHigh = 0;

  // Stage-level tracking for Gantt layout
  const stageDetails = [];
  let seqCursorLow = 0;
  let seqCursorMid = 0;
  let seqCursorHigh = 0;

  let parCursorLow = 0;
  let parCursorMid = 0;
  let parCursorHigh = 0;
  let prevParDurLow = 0;
  let prevParDurMid = 0;
  let prevParDurHigh = 0;

  for (let sIdx = 0; sIdx < stagesRaw.length; sIdx++) {
    const gateIds = stagesRaw[sIdx];
    const stageGates = [];
    let stMaxLow = 0;
    let stMaxMid = 0;
    let stMaxHigh = 0;

    for (const gid of gateIds) {
      const g = lookup.get(gid);
      if (!g) throw new Error(`Unknown gate id: ${gid}`);
      const low = Number(g.mo[0]);
      const high = Number(g.mo[1]);
      const mid = (low + high) / 2;
      const kLow = Number(g.k[0]);
      const kHigh = Number(g.k[1]);
      const kMid = (kLow + kHigh) / 2;
      const fee = g.fee == null ? 0 : Number(g.fee);

      if (!seen.has(g.id)) {
        seen.add(g.id);
        uniqueGates.push(g);
        seqLow += low;
        seqMid += mid;
        seqHigh += high;
        costLowK += kLow;
        costMidK += kMid;
        costHighK += kHigh;
        officialFeeUsd += fee;
        if (low > maxGateLow) maxGateLow = low;
        if (mid > maxGateMid) maxGateMid = mid;
        if (high > maxGateHigh) maxGateHigh = high;
      }

      if (low > stMaxLow) stMaxLow = low;
      if (mid > stMaxMid) stMaxMid = mid;
      if (high > stMaxHigh) stMaxHigh = high;

      stageGates.push({
        id: g.id,
        name: g.n,
        body: g.body,
        moLow: cleanZero(low),
        moMid: cleanZero(mid),
        moHigh: cleanZero(high),
        kLow: cleanZero(kLow),
        kMid: cleanZero(kMid),
        kHigh: cleanZero(kHigh),
        feeUsd: cleanZero(fee),
        feeNote: g.feeNote || null,
        conf: g.conf || 'C',
        note: g.note || '',
        seqStartMid: cleanZero(seqCursorMid),
        seqEndMid: cleanZero(seqCursorMid + mid),
      });
      seqCursorLow += low;
      seqCursorMid += mid;
      seqCursorHigh += high;
    }

    // Parallel start overlaps consecutive stages by `overlap * min(prevStage, curStage)`
    const shiftLow = sIdx === 0 ? 0 : overlap * Math.min(prevParDurLow, stMaxLow);
    const shiftMid = sIdx === 0 ? 0 : overlap * Math.min(prevParDurMid, stMaxMid);
    const shiftHigh = sIdx === 0 ? 0 : overlap * Math.min(prevParDurHigh, stMaxHigh);

    const stStartLow = Math.max(0, parCursorLow - shiftLow);
    const stStartMid = Math.max(0, parCursorMid - shiftMid);
    const stStartHigh = Math.max(0, parCursorHigh - shiftHigh);

    parCursorLow = stStartLow + stMaxLow;
    parCursorMid = stStartMid + stMaxMid;
    parCursorHigh = stStartHigh + stMaxHigh;

    prevParDurLow = stMaxLow;
    prevParDurMid = stMaxMid;
    prevParDurHigh = stMaxHigh;

    for (const sg of stageGates) {
      sg.parStartMid = cleanZero(stStartMid);
      sg.parEndMid = cleanZero(stStartMid + sg.moMid);
    }

    stageDetails.push({
      stageIndex: sIdx,
      gates: stageGates,
      stageMaxMo: {
        low: cleanZero(stMaxLow),
        mid: cleanZero(stMaxMid),
        high: cleanZero(stMaxHigh),
      },
      parStartMid: cleanZero(stStartMid),
      parEndMid: cleanZero(stStartMid + stMaxMid),
    });
  }

  // Enforce physical bounds: max single gate <= parallel <= sequential
  const parLow = clamp(parCursorLow, maxGateLow, seqLow);
  const parMid = clamp(parCursorMid, maxGateMid, seqMid);
  const parHigh = clamp(parCursorHigh, maxGateHigh, seqHigh);

  const seqMo = {
    low: cleanZero(seqLow + extraDelayMo),
    mid: cleanZero(seqMid + extraDelayMo),
    high: cleanZero(seqHigh + extraDelayMo),
    baseMid: cleanZero(seqMid),
  };
  const parMo = {
    low: cleanZero(parLow + extraDelayMo),
    mid: cleanZero(parMid + extraDelayMo),
    high: cleanZero(parHigh + extraDelayMo),
    baseMid: cleanZero(parMid),
  };

  const delaySavedMo = {
    low: cleanZero(Math.max(0, seqMo.low - parMo.low)),
    mid: cleanZero(Math.max(0, seqMo.mid - parMo.mid)),
    high: cleanZero(Math.max(0, seqMo.high - parMo.high)),
  };

  const costK = {
    low: cleanZero(costLowK),
    mid: cleanZero(costMidK),
    high: cleanZero(costHighK),
  };
  const costUsdM = {
    low: cleanZero(costLowK / 1000),
    mid: cleanZero(costMidK / 1000),
    high: cleanZero(costHighK / 1000),
  };
  const feeM = cleanZero(officialFeeUsd / 1e6);

  return {
    fh: pathObj.fh,
    name: pathObj.name || pathObj.fh,
    ind: pathObj.ind || '',
    indShort: pathObj.indShort || pathObj.ind || '',
    stageCount: stagesRaw.length,
    gateCount: uniqueGates.length,
    overlap: cleanZero(overlap),
    extraDelayMo: cleanZero(extraDelayMo),
    frontierPace: cleanZero(frontierPace),
    seqMo,
    parMo,
    maxGateMo: {
      low: cleanZero(maxGateLow),
      mid: cleanZero(maxGateMid),
      high: cleanZero(maxGateHigh),
    },
    delaySavedMo,
    costK,
    costUsdM,
    officialFeeUsd: cleanZero(officialFeeUsd),
    officialFeeM: feeM,
    totalBurnMidM: cleanZero(costUsdM.mid),
    erosionSeq: {
      low: frontierErosion(frontierPace, seqMo.low),
      mid: frontierErosion(frontierPace, seqMo.mid),
      high: frontierErosion(frontierPace, seqMo.high),
    },
    erosionPar: {
      low: frontierErosion(frontierPace, parMo.low),
      mid: frontierErosion(frontierPace, parMo.mid),
      high: frontierErosion(frontierPace, parMo.high),
    },
    stages: stageDetails,
    note: pathObj.note || '',
  };
}

/**
 * Patent-Cliff Window Compression & Delay NPV Penalty.
 *
 * Models a fixed exclusivity cliff at `exclusivityYrs` from t=0:
 * - Launching at t=0 captures annuity PV over [0, exclusivityYrs).
 * - Delayed launch at `delayYrs = delayMonths / 12` captures [delayYrs, exclusivityYrs).
 * - Also returns `shiftedDelayLossM` (time-value-only loss if window shifted rather than compressed).
 */
export function computeDelayNpvPenalty({
  peakAnnualRevM = 500,
  wacc = 0.1,
  exclusivityYrs = 10,
  delayMonths = 0,
  cashBurnM = 0,
  grossMargin = 1.0,
} = {}) {
  const rev = Math.max(0, Number(peakAnnualRevM) || 0);
  const gm = clamp(Number(grossMargin ?? 1.0), 0, 1);
  const cf = cleanZero(rev * gm);
  const r = Math.max(0, Number(wacc) || 0);
  const excl = Math.max(0, Number(exclusivityYrs) || 0);
  const delayMo = Math.max(0, Number(delayMonths) || 0);
  const delayYrs = cleanZero(delayMo / 12);
  const burn = Math.max(0, Number(cashBurnM) || 0);

  const erodedExclYrs = cleanZero(Math.min(excl, delayYrs));
  const remainingExclYrs = cleanZero(Math.max(0, excl - delayYrs));
  const erodedExclShare = excl > 0 ? cleanZero(erodedExclYrs / excl) : 0;

  const basePvM = pvAnnuity(cf, r, excl);
  const delayedPvM = remainingExclYrs > 0
    ? cleanZero(pvAnnuity(cf, r, remainingExclYrs) / Math.pow(1 + r, delayYrs))
    : 0;
  const npvLostToDelayM = cleanZero(Math.max(0, basePvM - delayedPvM));
  const shiftedDelayLossM = cleanZero(
    r === 0 ? 0 : Math.max(0, basePvM * (1 - Math.pow(1 + r, -delayYrs)))
  );
  const totalPenaltyM = cleanZero(npvLostToDelayM + burn);
  const netRemainingPvM = cleanZero(delayedPvM - burn);
  const penaltyShareOfBase = basePvM > 0 ? cleanZero(npvLostToDelayM / basePvM) : 0;

  return {
    annualCashflowM: cf,
    wacc: cleanZero(r),
    exclusivityYrs: cleanZero(excl),
    delayMonths: cleanZero(delayMo),
    delayYears: delayYrs,
    erodedExclYrs,
    remainingExclYrs,
    erodedExclShare,
    cashBurnM: cleanZero(burn),
    basePvM,
    delayedPvM,
    npvLostToDelayM,
    shiftedDelayLossM,
    totalPenaltyM,
    netRemainingPvM,
    penaltyShareOfBase,
  };
}

/** Combine path timing/burn/erosion with patent-cliff NPV penalties for both sequential and parallel filing. */
export function evaluateGatePathScenario(pathObj, gatesById, params = {}) {
  const path = computePathMetrics(pathObj, gatesById, {
    overlap: params.overlap ?? 0,
    extraDelayMo: params.extraDelayMo ?? 0,
    frontierPace: params.frontierPace,
  });
  const npvSeq = computeDelayNpvPenalty({
    peakAnnualRevM: params.peakAnnualRevM ?? 500,
    wacc: params.wacc ?? 0.1,
    exclusivityYrs: params.exclusivityYrs ?? 10,
    delayMonths: path.seqMo.mid,
    cashBurnM: path.costUsdM.mid,
    grossMargin: params.grossMargin ?? 0.7,
  });
  const npvPar = computeDelayNpvPenalty({
    peakAnnualRevM: params.peakAnnualRevM ?? 500,
    wacc: params.wacc ?? 0.1,
    exclusivityYrs: params.exclusivityYrs ?? 10,
    delayMonths: path.parMo.mid,
    cashBurnM: path.costUsdM.mid,
    grossMargin: params.grossMargin ?? 0.7,
  });

  return {
    path,
    npvSeq,
    npvPar,
    parallelNpvSavedM: cleanZero(Math.max(0, npvSeq.npvLostToDelayM - npvPar.npvLostToDelayM)),
    frontierGapSaved: cleanZero(Math.max(0, path.erosionSeq.mid - path.erosionPar.mid)),
  };
}

/** Aggregate patent-cliff exposures by molecule type and US expiry year. */
export function summarizeCliffs(cliffs, cliffTypes = {}, refYear = 2026) {
  let totalSalesBn = 0;
  const byType = {};
  const byYear = {};

  for (const [k, meta] of Object.entries(cliffTypes)) {
    byType[k] = {
      type: k,
      label: meta.n || k,
      count: 0,
      salesBn: 0,
      uptake: meta.uptake ?? null,
      price: meta.price ?? null,
      indiaShare: meta.india ?? null,
    };
  }

  for (const c of cliffs) {
    const sales = Number(c.sales) || 0;
    totalSalesBn += sales;
    if (!byType[c.type]) {
      byType[c.type] = { type: c.type, label: c.type, count: 0, salesBn: 0, uptake: null, price: null, indiaShare: null };
    }
    byType[c.type].count += 1;
    byType[c.type].salesBn += sales;
    const yr = String(c.us);
    byYear[yr] = (byYear[yr] || 0) + sales;
  }

  for (const t of Object.values(byType)) {
    t.salesBn = cleanZero(Math.round(t.salesBn * 100) / 100);
  }
  for (const yr of Object.keys(byYear)) {
    byYear[yr] = cleanZero(Math.round(byYear[yr] * 100) / 100);
  }

  const ranked = [...cliffs]
    .sort((a, b) => (b.sales - a.sales) || (a.us - b.us))
    .map((c) => ({ ...c, yearsToCliff: cleanZero(c.us - refYear) }));

  return {
    count: cliffs.length,
    totalSalesBn: cleanZero(Math.round(totalSalesBn * 100) / 100),
    byType,
    byYear,
    ranked,
  };
}
