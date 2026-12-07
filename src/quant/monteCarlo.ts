import type {
  MonteCarloConfig,
  MonteCarloFanStep,
  MonteCarloHistogramBin,
  MonteCarloResult,
  PropFirmRules,
  TradeRecord,
} from './types.ts';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

/**
 * Runs Matteo Conti-style Out-of-Sample Monte Carlo Simulation modeled strictly
 * on FundingPips 2-Step Pro ($5,000) evaluation & 1-Month Both-Steps Sprint rules:
 * - Phase 1 & Phase 2 target: +6.0% ($300) each before -3.0% dynamic daily or -6.0% static ($4,700) breach
 * - 1-Month Horizon Check: Sequential Phase 1 (+6%) -> Phase 2 (+6%) completion within <= 22 trading days
 * - Conti Equity Protection: Asymmetric Cushion Boost (1.25x above +1.5%), Soft Daily Halt, 0.5x Deleverage
 * - Master Consistency Check: max single day profit <= 35% of cumulative profit
 */
export function runOutOfSampleMonteCarlo(
  oosTrades: TradeRecord[],
  rules: PropFirmRules,
  config: MonteCarloConfig
): MonteCarloResult {
  const nTrades = oosTrades.length;
  const iterations = Math.max(100, Math.min(20_000, config.iterations));

  if (nTrades < 5) {
    return {
      config,
      sourceTradeCount: nTrades,
      sourcePhase: 'OOS',
      medianReturnPct: 0,
      p5ReturnPct: 0,
      p95ReturnPct: 0,
      p50MaxDdPct: 0,
      p75MaxDdPct: 0,
      p95MaxDdPct: 0,
      p99MaxDdPct: 0,
      ruinProbabilityPct: 0,
      dailyBreachProbabilityPct: 0,
      passProbabilityPct: 0,
      twoStepPassProbabilityPct: 0,
      oneMonthPhase1PassPct: 0,
      oneMonthBothStepsPassPct: 0,
      medianDaysPhase1: 0,
      medianDaysBothSteps: 0,
      avgDaysBothSteps: 0,
      consistencyPassPct: 0,
      expectedTradesToPass: 0,
      optimalContiRiskPct: 0.5,
      drawdownHistogram: [],
      fanSeries: [],
      samplePaths: [],
    };
  }

  // Exact percentage return per real OOS trade scaled by Monte Carlo risk multiplier
  const tradeReturnsPct = oosTrades.map(
    (t) => t.rMultiple * t.riskPct * config.riskScaleMultiplier
  );
  const pathLen =
    config.horizonTrades && config.horizonTrades > 0
      ? Math.min(config.horizonTrades, nTrades)
      : nTrades;

  const uniqueDays = new Set(oosTrades.map((t) => t.fpDay)).size;
  const tradesPerDay = Math.max(1, nTrades / Math.max(1, uniqueDays));
  const tradesPerDayRounded = Math.max(1, Math.round(tradesPerDay));
  const oneMonthTradingDays = 22;
  const oneMonthTrades = Math.min(pathLen, Math.round(tradesPerDay * oneMonthTradingDays));

  const rng = mulberry32(config.seed);
  const finalReturns: number[] = new Array(iterations);
  const maxDrawdowns: number[] = new Array(iterations);

  const fanCheckpoints = 40;
  const stepInterval = Math.max(1, Math.floor(pathLen / fanCheckpoints));
  const stepIndices: number[] = [0];
  for (let s = stepInterval; s < pathLen; s += stepInterval) {
    stepIndices.push(s);
  }
  if (stepIndices[stepIndices.length - 1] !== pathLen) {
    stepIndices.push(pathLen);
  }

  const fanBuckets: number[][] = stepIndices.map(() => new Array(iterations));
  const samplePaths: number[][] = [];

  let ruinCount = 0;
  let dailyBreachCount = 0;
  let passCount = 0;
  let consistencyPassCount = 0;
  let passTradeSum = 0;

  let oneMonthP1Count = 0;
  let oneMonthBothCount = 0;
  const p1DaysList: number[] = [];
  const bothDaysList: number[] = [];

  const workArr = new Float64Array(pathLen);
  const softDailyLimit = rules.dailyDrawdownLimitPct * rules.softDailyStopRatio;
  const deleverageDd = rules.maxDrawdownLimitPct * rules.deleveragingRatio;

  for (let iter = 0; iter < iterations; iter++) {
    if (config.method === 'permutation') {
      const indices = Array.from({ length: nTrades }, (_, k) => k);
      for (let i = 0; i < pathLen; i++) {
        const j = i + Math.floor(rng() * (nTrades - i));
        const tmp = indices[i];
        indices[i] = indices[j];
        indices[j] = tmp;
        workArr[i] = tradeReturnsPct[indices[i]];
      }
    } else if (config.method === 'bootstrap') {
      for (let i = 0; i < pathLen; i++) {
        workArr[i] = tradeReturnsPct[Math.floor(rng() * nTrades)];
      }
    } else {
      const bSize = Math.max(2, Math.min(20, config.blockSize));
      let idx = 0;
      while (idx < pathLen) {
        const start = Math.floor(rng() * nTrades);
        for (let b = 0; b < bSize && idx < pathLen; b++) {
          let ret = tradeReturnsPct[(start + b) % nTrades];
          if (rng() < config.slippageShockProb) {
            ret -= Math.abs(ret) * 0.18 + 0.05 * config.riskScaleMultiplier;
          }
          workArr[idx++] = ret;
        }
      }
    }

    // A) Full-horizon equity curve & single-phase stats (fan chart + drawdown tail histogram)
    let equityPct = 100.0;
    let peakPct = 100.0;
    let dayStartPct = 100.0;
    let curDayProfitPct = 0;
    let maxSingleDayProfitPct = 0;
    let maxStaticDd = 0;
    let ruined = false;
    let dailyBreached = false;
    let dailyHalted = false;
    let passed = false;
    let passStep = 0;

    const recordSample = iter < 24;
    const pathSample: number[] = recordSample ? [100] : [];

    let nextCheckpointIdx = 0;
    if (stepIndices[0] === 0) {
      fanBuckets[0][iter] = 100;
      nextCheckpointIdx = 1;
    }

    // B) Concurrent 1-Calendar-Month (22 trading days) Sequential Phase 1 -> Phase 2 simulation
    let sprintPhase: 1 | 2 = 1;
    let sprintEq = 100.0;
    let sprintDayStart = 100.0;
    let sprintDailyHalted = false;
    let sprintRuined = false;
    let sprintP1Day = -1;
    let sprintBothDay = -1;

    for (let t = 0; t < pathLen; t++) {
      if (t % tradesPerDayRounded === 0) {
        if (curDayProfitPct > maxSingleDayProfitPct) {
          maxSingleDayProfitPct = curDayProfitPct;
        }
        dayStartPct = equityPct;
        curDayProfitPct = 0;
        dailyHalted = false;
      }

      const rawRet = workArr[t];

      // Full-horizon trajectory (with Conti protection during challenge phase)
      if (!dailyHalted && !ruined) {
        const curStaticDd = Math.max(0, 100.0 - equityPct);
        let mult = 1.0;
        if (!passed) {
          if (curStaticDd >= deleverageDd) mult = 0.5;
          else if (
            rules.evalCushionBoostRatio > 1.0 &&
            equityPct - 100.0 >= rules.evalCushionTriggerPct
          ) {
            mult = rules.evalCushionBoostRatio;
          }
        }
        const adjRet = rawRet * mult;
        equityPct += adjRet;
        curDayProfitPct += adjRet;
        if (equityPct > peakPct) peakPct = equityPct;

        const staticDd = Math.max(0, 100.0 - equityPct);
        if (staticDd > maxStaticDd) maxStaticDd = staticDd;

        const dailyLoss = Math.max(0, ((dayStartPct - equityPct) / dayStartPct) * 100);
        if (!passed) {
          if (dailyLoss >= rules.dailyDrawdownLimitPct) {
            dailyBreached = true;
            ruined = true;
          }
          if (staticDd >= rules.maxDrawdownLimitPct) {
            ruined = true;
          }
          if (dailyLoss >= softDailyLimit) {
            dailyHalted = true;
          }
          if (!ruined && equityPct - 100.0 >= rules.profitTargetPct) {
            passed = true;
            passStep = t + 1;
          }
        }
      }

      // 1-Month Sequential 2-Step Pro Tracker (<= 22 Trading Days)
      if (t < oneMonthTrades && !sprintRuined && sprintBothDay < 0) {
        const dayIdx = Math.min(oneMonthTradingDays, Math.floor(t / tradesPerDay) + 1);
        const prevDayIdx = t > 0 ? Math.min(oneMonthTradingDays, Math.floor((t - 1) / tradesPerDay) + 1) : 1;
        if (t > 0 && dayIdx !== prevDayIdx) {
          sprintDayStart = sprintEq;
          sprintDailyHalted = false;
        }

        if (!sprintDailyHalted) {
          const sStaticDd = Math.max(0, 100.0 - sprintEq);
          if (sStaticDd >= rules.maxDrawdownLimitPct * rules.hardEquityLockRatio) {
            sprintRuined = true;
          } else {
            let sMult = 1.0;
            if (sStaticDd >= deleverageDd) {
              sMult = 0.5;
            } else if (
              rules.evalCushionBoostRatio > 1.0 &&
              sprintEq - 100.0 >= rules.evalCushionTriggerPct
            ) {
              sMult = rules.evalCushionBoostRatio;
            }

            sprintEq += rawRet * sMult;

            const sDailyLoss = Math.max(
              0,
              ((sprintDayStart - sprintEq) / sprintDayStart) * 100
            );
            const sStaticAfter = Math.max(0, 100.0 - sprintEq);

            if (
              sDailyLoss >= rules.dailyDrawdownLimitPct ||
              sStaticAfter >= rules.maxDrawdownLimitPct
            ) {
              sprintRuined = true;
            } else {
              if (sDailyLoss >= softDailyLimit) {
                sprintDailyHalted = true;
              }
              if (sprintEq - 100.0 >= rules.profitTargetPct) {
                if (sprintPhase === 1) {
                  sprintPhase = 2;
                  sprintP1Day = dayIdx;
                  // Advance cleanly to Phase 2 fresh $5,000 reset
                  sprintEq = 100.0;
                  sprintDayStart = 100.0;
                  sprintDailyHalted = false;
                } else {
                  sprintBothDay = dayIdx;
                }
              }
            }
          }
        }
      }

      const stepNum = t + 1;
      if (
        nextCheckpointIdx < stepIndices.length &&
        stepNum === stepIndices[nextCheckpointIdx]
      ) {
        fanBuckets[nextCheckpointIdx][iter] = equityPct;
        if (recordSample) pathSample.push(Number(equityPct.toFixed(2)));
        nextCheckpointIdx++;
      }
    }

    if (curDayProfitPct > maxSingleDayProfitPct) {
      maxSingleDayProfitPct = curDayProfitPct;
    }

    const totalGainPct = equityPct - 100.0;
    const consistencyOk =
      totalGainPct > 0 &&
      (maxSingleDayProfitPct / totalGainPct) * 100 <= rules.consistencyCapPct;

    if (ruined) ruinCount++;
    if (dailyBreached) dailyBreachCount++;
    if (passed) {
      passCount++;
      passTradeSum += passStep;
    }
    if (!ruined && consistencyOk) {
      consistencyPassCount++;
    }

    if (sprintP1Day > 0) {
      oneMonthP1Count++;
      p1DaysList.push(sprintP1Day);
    }
    if (sprintBothDay > 0) {
      oneMonthBothCount++;
      bothDaysList.push(sprintBothDay);
    }

    finalReturns[iter] = totalGainPct;
    maxDrawdowns[iter] = maxStaticDd;
    if (recordSample) samplePaths.push(pathSample);
  }

  finalReturns.sort((a, b) => a - b);
  maxDrawdowns.sort((a, b) => a - b);
  p1DaysList.sort((a, b) => a - b);
  bothDaysList.sort((a, b) => a - b);

  const p50MaxDdPct = quantile(maxDrawdowns, 0.5);
  const p75MaxDdPct = quantile(maxDrawdowns, 0.75);
  const p95MaxDdPct = quantile(maxDrawdowns, 0.95);
  const p99MaxDdPct = quantile(maxDrawdowns, 0.99);

  const safeTargetDd = rules.maxDrawdownLimitPct * rules.hardEquityLockRatio;
  const currentAvgRisk =
    oosTrades.reduce((a, b) => a + b.riskPct, 0) / Math.max(1, nTrades);
  const effectiveRisk = currentAvgRisk * config.riskScaleMultiplier;
  const optimalContiRiskPct =
    p99MaxDdPct > 0.05
      ? Number(
          Math.max(
            0.25,
            Math.min(0.85, effectiveRisk * (safeTargetDd / p99MaxDdPct))
          ).toFixed(2)
        )
      : 0.6;

  const maxHistDd = Math.max(rules.maxDrawdownLimitPct * 1.3, p99MaxDdPct * 1.1, 4);
  const numBins = 10;
  const binWidth = maxHistDd / numBins;
  const drawdownHistogram: MonteCarloHistogramBin[] = [];
  for (let b = 0; b < numBins; b++) {
    const minVal = b * binWidth;
    const maxVal = (b + 1) * binWidth;
    let count = 0;
    for (let i = 0; i < iterations; i++) {
      const val = maxDrawdowns[i];
      if (b === numBins - 1 ? val >= minVal : val >= minVal && val < maxVal) {
        count++;
      }
    }
    drawdownHistogram.push({
      bucketLabel: `${minVal.toFixed(1)}–${maxVal.toFixed(1)}%`,
      minVal,
      maxVal,
      count,
      pct: (count / iterations) * 100,
    });
  }

  const fanSeries: MonteCarloFanStep[] = stepIndices.map((tradeStep, idx) => {
    const arr = fanBuckets[idx].sort((a, b) => a - b);
    return {
      tradeStep,
      p5: Number(quantile(arr, 0.05).toFixed(2)),
      p25: Number(quantile(arr, 0.25).toFixed(2)),
      p50: Number(quantile(arr, 0.5).toFixed(2)),
      p75: Number(quantile(arr, 0.75).toFixed(2)),
      p95: Number(quantile(arr, 0.95).toFixed(2)),
    };
  });

  const singlePhasePassProb = passCount / iterations;
  const twoStepPassProb = singlePhasePassProb * singlePhasePassProb;

  return {
    config,
    sourceTradeCount: nTrades,
    sourcePhase: 'OOS',
    medianReturnPct: Number(quantile(finalReturns, 0.5).toFixed(2)),
    p5ReturnPct: Number(quantile(finalReturns, 0.05).toFixed(2)),
    p95ReturnPct: Number(quantile(finalReturns, 0.95).toFixed(2)),
    p50MaxDdPct: Number(p50MaxDdPct.toFixed(2)),
    p75MaxDdPct: Number(p75MaxDdPct.toFixed(2)),
    p95MaxDdPct: Number(p95MaxDdPct.toFixed(2)),
    p99MaxDdPct: Number(p99MaxDdPct.toFixed(2)),
    ruinProbabilityPct: Number(((ruinCount / iterations) * 100).toFixed(2)),
    dailyBreachProbabilityPct: Number(
      ((dailyBreachCount / iterations) * 100).toFixed(2)
    ),
    passProbabilityPct: Number((singlePhasePassProb * 100).toFixed(2)),
    twoStepPassProbabilityPct: Number((twoStepPassProb * 100).toFixed(2)),
    oneMonthPhase1PassPct: Number(((oneMonthP1Count / iterations) * 100).toFixed(2)),
    oneMonthBothStepsPassPct: Number(
      ((oneMonthBothCount / iterations) * 100).toFixed(2)
    ),
    medianDaysPhase1:
      p1DaysList.length > 0 ? p1DaysList[Math.floor(p1DaysList.length / 2)] : 22,
    medianDaysBothSteps:
      bothDaysList.length > 0 ? bothDaysList[Math.floor(bothDaysList.length / 2)] : 22,
    avgDaysBothSteps:
      bothDaysList.length > 0
        ? Number(
            (bothDaysList.reduce((a, b) => a + b, 0) / bothDaysList.length).toFixed(1)
          )
        : 22,
    consistencyPassPct: Number(
      ((consistencyPassCount / iterations) * 100).toFixed(2)
    ),
    expectedTradesToPass:
      passCount > 0 ? Math.round(passTradeSum / passCount) : pathLen,
    optimalContiRiskPct,
    drawdownHistogram,
    fanSeries,
    samplePaths,
  };
}
