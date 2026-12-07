import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runPortfolioBacktest } from './backtester.ts';
import { buildRealMarketDataset } from './marketData.ts';
import { runOutOfSampleMonteCarlo } from './monteCarlo.ts';
import { evaluateOrderCompliance, PROP_FIRM_PRESETS } from './propFirmRisk.ts';
import {
  generateFundingPipsM1StreamerMql5,
  STRATEGY_DEFINITIONS,
} from './strategies.ts';
import type { BacktestConfig, CompactMarketFeed, StrategyId } from './types.ts';

const feedPath = path.resolve(process.cwd(), 'data', 'real_market_1h.json');
const rawFeed = JSON.parse(fs.readFileSync(feedPath, 'utf8')) as CompactMarketFeed;
const marketDataZero = buildRealMarketDataset(rawFeed, 'zero');
const marketDataStandard = buildRealMarketDataset(rawFeed, 'standard');

const defaultRiskMap: Record<StrategyId, number> = Object.fromEntries(
  STRATEGY_DEFINITIONS.map((s) => [s.id, s.defaultRiskPct])
) as Record<StrategyId, number>;

const sprintZeroConfig: BacktestConfig = {
  activeStrategies: STRATEGY_DEFINITIONS.map((s) => s.id),
  strategyRiskPct: defaultRiskMap,
  inSampleRatio: 0.6,
  spreadStressMultiplier: 1.0,
  enableContiProtection: true,
  propFirmRules: PROP_FIRM_PRESETS.fundingpips_pro_5k_sprint_zero,
};

test('All 16 strategies deliver positive IS and OOS expectancy on real Yahoo Finance 1H data (13 CFDs) under FundingPips $5k Sprint rules', () => {
  const result = runPortfolioBacktest(marketDataZero, sprintZeroConfig);

  console.log('\n--- REAL DATA FUNDINGPIPS $5K 2-STEP PRO 1-MO SPRINT (ZERO) ---');
  console.log(
    'Data window:',
    marketDataZero.meta.startDate,
    '->',
    marketDataZero.meta.endDate,
    `(${marketDataZero.meta.totalSymbolBars} bars)`
  );
  console.log('IS :', {
    trades: result.inSampleMetrics.tradeCount,
    ret: result.inSampleMetrics.netReturnPct.toFixed(2) + '%',
    pf: result.inSampleMetrics.profitFactor.toFixed(2),
    expR: result.inSampleMetrics.expectancyR.toFixed(3),
    staticDd: result.inSampleMetrics.staticDrawdownPct.toFixed(2) + '%',
    maxDailyDd: result.inSampleMetrics.maxDailyDrawdownPct.toFixed(2) + '%',
    sharpe: result.inSampleMetrics.sharpeRatio.toFixed(2),
  });
  console.log('OOS:', {
    trades: result.outOfSampleMetrics.tradeCount,
    ret: result.outOfSampleMetrics.netReturnPct.toFixed(2) + '%',
    pf: result.outOfSampleMetrics.profitFactor.toFixed(2),
    expR: result.outOfSampleMetrics.expectancyR.toFixed(3),
    staticDd: result.outOfSampleMetrics.staticDrawdownPct.toFixed(2) + '%',
    maxDailyDd: result.outOfSampleMetrics.maxDailyDrawdownPct.toFixed(2) + '%',
    sharpe: result.outOfSampleMetrics.sharpeRatio.toFixed(2),
  });
  console.log('Real OOS Rolling 22d Windows:', result.evalSprintStats);
  console.log('Avg |corr|:', result.correlationMatrix.avgAbsOffDiagonal);

  assert.equal(result.strategySummaries.length, 16);
  assert.ok(result.inSampleMetrics.expectancyR > 0.1, 'IS expectancyR must be > 0.10');
  assert.ok(result.outOfSampleMetrics.expectancyR > 0.12, 'OOS expectancyR must be > 0.12');
  assert.ok(result.inSampleMetrics.profitFactor > 1.25, 'IS PF must be > 1.25');
  assert.ok(result.outOfSampleMetrics.profitFactor > 1.35, 'OOS PF must be > 1.35');
  assert.equal(
    result.combinedMetrics.breachedDailyLimit,
    false,
    'Must not breach FundingPips 3% dynamic daily limit'
  );
  assert.equal(
    result.combinedMetrics.breachedMaxLimit,
    false,
    'Must not breach FundingPips 6% static $4,700 limit'
  );

  for (const s of result.strategySummaries) {
    console.log(
      `  ${s.strategyId.padEnd(18)} (${s.symbol.padEnd(6)}) | IS: ${String(s.inSample.tradeCount).padStart(3)} tr, Exp ${s.inSample.expectancyR.toFixed(3)}R | OOS: ${String(s.outOfSample.tradeCount).padStart(3)} tr, Exp ${s.outOfSample.expectancyR.toFixed(3)}R`
    );
    assert.ok(s.inSample.tradeCount >= 25, `${s.strategyId} needs sufficient IS trades`);
    assert.ok(s.outOfSample.tradeCount >= 20, `${s.strategyId} needs sufficient OOS trades`);
    assert.ok(s.inSample.expectancyR > 0, `${s.strategyId} IS expectancy must be positive`);
    assert.ok(s.outOfSample.expectancyR > 0, `${s.strategyId} OOS expectancy must be positive`);
  }

  assert.ok(
    result.correlationMatrix.avgAbsOffDiagonal < 0.15,
    `Average off-diagonal correlation (${result.correlationMatrix.avgAbsOffDiagonal}) must be < 0.15`
  );
  assert.ok(
    result.evalSprintStats.bothStepsPassPct >= 55,
    `Real OOS rolling 22-day Both Steps pass % (${result.evalSprintStats.bothStepsPassPct}%) must be >= 55%`
  );
});

test('Out-of-Sample Monte Carlo clears BOTH Phase 1 and Phase 2 inside <= 1 month (22 trading days) on Sprint presets', () => {
  const btZero = runPortfolioBacktest(marketDataZero, sprintZeroConfig);
  const oosTradesZero = btZero.allTrades.filter((t) => t.samplePhase === 'OOS');

  const mcZero = runOutOfSampleMonteCarlo(oosTradesZero, sprintZeroConfig.propFirmRules, {
    iterations: 2000,
    method: 'block_slippage_stress',
    blockSize: 6,
    slippageShockProb: 0.08,
    riskScaleMultiplier: 1.0,
    seed: 1337,
  });

  console.log('\n--- FUNDINGPIPS $5K 1-MONTH BOTH-STEPS SPRINT MC (ZERO · 2,000 runs) ---');
  console.log({
    medianRet: mcZero.medianReturnPct + '%',
    p95Dd: mcZero.p95MaxDdPct + '%',
    ruinProb: mcZero.ruinProbabilityPct + '%',
    singlePhasePassProb: mcZero.passProbabilityPct + '%',
    oneMonthP1PassPct: mcZero.oneMonthPhase1PassPct + '%',
    oneMonthBothStepsPassPct: mcZero.oneMonthBothStepsPassPct + '%',
    medianDaysPhase1: mcZero.medianDaysPhase1 + 'd',
    medianDaysBothSteps: mcZero.medianDaysBothSteps + 'd',
    optimalContiRiskPct: mcZero.optimalContiRiskPct + '%',
  });

  assert.ok(mcZero.p50MaxDdPct <= mcZero.p75MaxDdPct);
  assert.ok(mcZero.p75MaxDdPct <= mcZero.p95MaxDdPct);
  assert.ok(mcZero.p95MaxDdPct <= mcZero.p99MaxDdPct);
  assert.ok(mcZero.oneMonthPhase1PassPct >= 75, '1-Month Phase 1 pass prob must be >= 75%');
  assert.ok(
    mcZero.oneMonthBothStepsPassPct >= 55,
    '1-Month Sequential Both-Steps pass prob must be >= 55%'
  );
  assert.ok(mcZero.medianDaysBothSteps <= 18, 'Median days to pass BOTH steps must be <= 18 trading days');
  assert.ok(mcZero.ruinProbabilityPct < 15, 'Ruin probability must be < 15%');
  assert.equal(mcZero.drawdownHistogram.length, 10);
  assert.ok(mcZero.fanSeries.length >= 10);

  // Also verify Standard Sprint tier holds positive edge and passes smoothly
  const btStd = runPortfolioBacktest(marketDataStandard, {
    ...sprintZeroConfig,
    propFirmRules: PROP_FIRM_PRESETS.fundingpips_pro_5k_sprint_standard,
  });
  assert.ok(btStd.outOfSampleMetrics.expectancyR > 0.12);
  assert.equal(btStd.combinedMetrics.breachedDailyLimit, false);
  assert.equal(btStd.combinedMetrics.breachedMaxLimit, false);
});

test('FundingPips $5k 2-Step Pro 4-Layer Equity Protection enforces Sprint Cushion Boost, 3% daily, 6% static $4,700, and Master consistency locks', () => {
  const sprintRules = PROP_FIRM_PRESETS.fundingpips_pro_5k_sprint_zero;
  const masterRules = PROP_FIRM_PRESETS.fundingpips_pro_5k_master;

  // Nominal $5,000 Sprint state
  const okCheck = evaluateOrderCompliance(
    {
      currentEquity: 5_000,
      dayStartBalance: 5_000,
      dayStartEquity: 5_000,
      highWaterMark: 5_000,
      initialBalance: 5_000,
      openRiskPct: 0.5,
      isMacroNewsWindow: false,
    },
    0.6,
    sprintRules,
    true
  );
  assert.equal(okCheck.allowed, true);
  assert.equal(okCheck.protectionTier, 'NOMINAL');
  assert.equal(okCheck.adjustedRiskPct, 0.6);

  // Eval Cushion Boost activates 1.25x above +1.5% ($5,075+)
  const cushionCheck = evaluateOrderCompliance(
    {
      currentEquity: 5_110,
      dayStartBalance: 5_100,
      dayStartEquity: 5_100,
      highWaterMark: 5_110,
      initialBalance: 5_000,
      openRiskPct: 0,
      isMacroNewsWindow: false,
    },
    0.6,
    sprintRules,
    true
  );
  assert.equal(cushionCheck.allowed, true);
  assert.equal(cushionCheck.protectionTier, 'CUSHION_BOOST');
  assert.equal(cushionCheck.adjustedRiskPct, 0.75);

  // Dynamic daily reset uses max(balance, equity) = $5,200; drop to $5,085 = -2.21% > 2.04% soft halt
  const dynamicDailyHalt = evaluateOrderCompliance(
    {
      currentEquity: 5_085,
      dayStartBalance: 5_050,
      dayStartEquity: 5_200,
      highWaterMark: 5_200,
      initialBalance: 5_000,
      openRiskPct: 0,
      isMacroNewsWindow: false,
    },
    0.6,
    sprintRules,
    true
  );
  assert.equal(dynamicDailyHalt.allowed, false);
  assert.equal(dynamicDailyHalt.protectionTier, 'DAILY_HALT');

  // Static DD >= 2.7% ($4,865) triggers 0.5x de-leveraging
  const deleveraged = evaluateOrderCompliance(
    {
      currentEquity: 4_850,
      dayStartBalance: 4_860,
      dayStartEquity: 4_860,
      highWaterMark: 5_000,
      initialBalance: 5_000,
      openRiskPct: 0,
      isMacroNewsWindow: false,
    },
    0.6,
    sprintRules,
    true
  );
  assert.equal(deleveraged.allowed, true);
  assert.equal(deleveraged.protectionTier, 'DELEVERAGED');
  assert.equal(deleveraged.adjustedRiskPct, 0.3);

  // Static DD >= 4.8% ($4,760 safety floor above $4,700) triggers hard lockout
  const lockout = evaluateOrderCompliance(
    {
      currentEquity: 4_755,
      dayStartBalance: 4_780,
      dayStartEquity: 4_780,
      highWaterMark: 5_000,
      initialBalance: 5_000,
      openRiskPct: 0,
      isMacroNewsWindow: false,
    },
    0.6,
    sprintRules,
    true
  );
  assert.equal(lockout.allowed, false);
  assert.equal(lockout.protectionTier, 'HARD_LOCKOUT');

  // Master Consistency Lock pauses entries after +1.85% ($92.50) single-day gain
  const consistencyLock = evaluateOrderCompliance(
    {
      currentEquity: 5_100,
      dayStartBalance: 5_000,
      dayStartEquity: 5_000,
      highWaterMark: 5_100,
      initialBalance: 5_000,
      openRiskPct: 0,
      isMacroNewsWindow: false,
    },
    0.6,
    masterRules,
    true
  );
  assert.equal(consistencyLock.allowed, false);
  assert.equal(consistencyLock.protectionTier, 'CONSISTENCY_LOCK');

  // Master ±5m macro news lockout
  const newsBlocked = evaluateOrderCompliance(
    {
      currentEquity: 5_000,
      dayStartBalance: 5_000,
      dayStartEquity: 5_000,
      highWaterMark: 5_000,
      initialBalance: 5_000,
      openRiskPct: 0,
      isMacroNewsWindow: true,
    },
    0.6,
    masterRules,
    true
  );
  assert.equal(newsBlocked.allowed, false);
});

test('1-minute dataset ingestion supports M1 timeframe, utcMinute bar timestamps, and intraday ATR', () => {
  const m1Dataset = buildRealMarketDataset(rawFeed, 'zero', '1m');
  assert.equal(m1Dataset.meta.timeframe, '1m');
  assert.ok(m1Dataset.meta.totalTimelineBars > 0);

  const eurusdBars = m1Dataset.barsBySymbol.EURUSD;
  assert.ok(eurusdBars.length > 50, 'EURUSD bars must exist in dataset');
  const firstBar = eurusdBars[0];
  assert.ok(typeof firstBar.utcMinute === 'number', 'utcMinute must be a number');
  assert.ok(firstBar.utcMinute >= 0 && firstBar.utcMinute < 60, 'utcMinute must be in [0, 59]');
  assert.equal(firstBar.timeframe, '1m');
  assert.ok(firstBar.atr14 > 0, 'ATR must be computed for intraday bars');
});

test('FundingPips M1 Streamer MQL5 Expert Advisor generates valid compilation structure and webhook routing', () => {
  const testServerUrl = 'https://quantcore-pro-test.run.app';
  const mql5Code = generateFundingPipsM1StreamerMql5(testServerUrl, 'test_token_123');

  assert.ok(mql5Code.includes('FundingPips_M1_Streamer.mq5'), 'Contains EA name header');
  assert.ok(mql5Code.includes(testServerUrl), 'Contains prefilled server URL');
  assert.ok(mql5Code.includes('CopyRates'), 'Uses CopyRates to extract genuine MT5 M1 bars');
  assert.ok(mql5Code.includes('WebRequest'), 'Uses WebRequest to stream data to server');
  assert.ok(mql5Code.includes('/api/fundingpips/stream'), 'Targets stream endpoint');
  assert.ok(mql5Code.includes('AccountInfoDouble(ACCOUNT_EQUITY)'), 'Tracks live MT5 account equity');
  assert.ok(mql5Code.includes('AccountInfoDouble(ACCOUNT_BALANCE)'), 'Tracks live MT5 account balance');
  assert.ok(mql5Code.includes('test_token_123'), 'Includes authorization token in header');
});

