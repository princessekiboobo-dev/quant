import {
  ALL_INSTRUMENT_SYMBOLS,
  getEffectiveCommissionPerLot,
  INSTRUMENT_SPECS,
  MARKET_CYCLES,
} from './marketData.ts';
import {
  calculatePositionLots,
  computeDailyFloor,
  computeMaxDrawdownFloor,
  evaluateOrderCompliance,
  getFundingPipsDailyReference,
} from './propFirmRisk.ts';
import {
  type EntrySignal,
  evaluateStrategySignal,
  STRATEGY_DEFINITIONS,
  STRATEGY_MAP,
} from './strategies.ts';
import type {
  BacktestConfig,
  CycleBreakdown,
  EquityPoint,
  InstrumentSymbol,
  PerformanceMetrics,
  PortfolioBacktestResult,
  PropFirmRules,
  RealRollingMonthStats,
  StrategyBacktestSummary,
  StrategyId,
  TickBar,
  TradeRecord,
} from './types.ts';

interface OpenPosition {
  id: string;
  strategyId: StrategyId;
  symbol: InstrumentSymbol;
  side: 'LONG' | 'SHORT';
  samplePhase: 'IS' | 'OOS';
  cycleId: TickBar['cycleId'];
  entryBar: number;
  entryTime: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  lots: number;
  riskPct: number;
  riskDollars: number;
  marginUsd: number;
  spreadAndSlippageCost: number;
  commissionCost: number;
  maxHoldBars: number;
  trailingAtrMult?: number;
  eodExitUtcHour?: number;
  protectionScaled: boolean;
  lastKnownPrice: number;
}

function getEffectiveContractSize(
  symbol: InstrumentSymbol,
  usdJpyRate: number
): number {
  const spec = INSTRUMENT_SPECS[symbol];
  if (symbol === 'USDJPY' || symbol === 'EURJPY') {
    return spec.contractSize / Math.max(1, usdJpyRate);
  }
  return spec.contractSize;
}

function priceDeltaToUsd(
  symbol: InstrumentSymbol,
  deltaPrice: number,
  lots: number,
  usdJpyRate: number
): number {
  const effContract = getEffectiveContractSize(symbol, usdJpyRate);
  return deltaPrice * effContract * lots;
}

function computeNotionalUsdPerLot(
  symbol: InstrumentSymbol,
  price: number,
  usdJpyRate: number
): number {
  const spec = INSTRUMENT_SPECS[symbol];
  if (symbol === 'USDJPY') return spec.contractSize;
  if (symbol === 'EURJPY') {
    return (spec.contractSize * price) / Math.max(1, usdJpyRate);
  }
  return spec.contractSize * price;
}

function computeMetrics(
  label: 'IS' | 'OOS' | 'ALL',
  trades: TradeRecord[],
  dailyPnls: number[],
  initialBalance: number,
  maxDrawdownPct: number,
  staticDrawdownPct: number,
  maxDailyDrawdownPct: number,
  breachedDailyLimit: boolean,
  breachedMaxLimit: boolean,
  protectionTriggers: number
): PerformanceMetrics {
  const tradeCount = trades.length;
  if (tradeCount === 0) {
    return {
      sampleLabel: label,
      tradeCount: 0,
      winRatePct: 0,
      netReturnPct: 0,
      netPnl: 0,
      profitFactor: 0,
      expectancyR: 0,
      expectancyDollar: 0,
      avgWinR: 0,
      avgLossR: 0,
      sharpeRatio: 0,
      sortinoRatio: 0,
      calmarRatio: 0,
      maxDrawdownPct: 0,
      staticDrawdownPct: 0,
      maxDailyDrawdownPct: 0,
      consistencyRatioPct: 0,
      profitableDaysCount: 0,
      totalCommissions: 0,
      totalSpreadSlippage: 0,
      breachedDailyLimit,
      breachedMaxLimit,
      protectionTriggers,
    };
  }

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let sumR = 0;
  let sumWinR = 0;
  let sumLossR = 0;
  let lossCount = 0;
  let netPnl = 0;
  let totalCommissions = 0;
  let totalSpreadSlippage = 0;

  for (const t of trades) {
    netPnl += t.netPnl;
    sumR += t.rMultiple;
    totalCommissions += t.commissionCost;
    totalSpreadSlippage += t.spreadAndSlippageCost;
    if (t.netPnl > 0) {
      wins++;
      grossProfit += t.netPnl;
      sumWinR += t.rMultiple;
    } else {
      lossCount++;
      grossLoss += Math.abs(t.netPnl);
      sumLossR += Math.abs(t.rMultiple);
    }
  }

  const winRatePct = (wins / tradeCount) * 100;
  const profitFactor =
    grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;
  const expectancyR = sumR / tradeCount;
  const expectancyDollar = netPnl / tradeCount;
  const avgWinR = wins > 0 ? sumWinR / wins : 0;
  const avgLossR = lossCount > 0 ? sumLossR / lossCount : 0;
  const netReturnPct = (netPnl / initialBalance) * 100;

  const dailyReturns = dailyPnls.map((p) => p / initialBalance);
  const nDays = Math.max(1, dailyReturns.length);
  const meanDaily = dailyReturns.reduce((a, b) => a + b, 0) / nDays;
  let varSum = 0;
  let downVarSum = 0;
  let maxSingleDayProfit = 0;
  let profitableDaysCount = 0;
  const minDayProfitThreshold = initialBalance * 0.005;

  for (let i = 0; i < dailyPnls.length; i++) {
    const p = dailyPnls[i];
    if (p > maxSingleDayProfit) maxSingleDayProfit = p;
    if (p >= minDayProfitThreshold) profitableDaysCount++;
    const r = dailyReturns[i];
    const diff = r - meanDaily;
    varSum += diff * diff;
    if (r < 0) downVarSum += r * r;
  }

  const consistencyRatioPct =
    netPnl > 0 ? Math.min(100, (maxSingleDayProfit / netPnl) * 100) : 100;

  const stdDaily = Math.sqrt(varSum / Math.max(1, nDays - 1));
  const downDev = Math.sqrt(downVarSum / Math.max(1, nDays));
  const sharpeRatio = stdDaily > 1e-8 ? (meanDaily / stdDaily) * Math.sqrt(252) : 0;
  const sortinoRatio = downDev > 1e-8 ? (meanDaily / downDev) * Math.sqrt(252) : 0;
  const years = nDays / 252;
  const annualizedRet = years > 0 ? netReturnPct / years : netReturnPct;
  const calmarRatio =
    maxDrawdownPct > 0.05 ? annualizedRet / maxDrawdownPct : annualizedRet > 0 ? 9.99 : 0;

  return {
    sampleLabel: label,
    tradeCount,
    winRatePct,
    netReturnPct,
    netPnl,
    profitFactor,
    expectancyR,
    expectancyDollar,
    avgWinR,
    avgLossR,
    sharpeRatio,
    sortinoRatio,
    calmarRatio,
    maxDrawdownPct,
    staticDrawdownPct,
    maxDailyDrawdownPct,
    consistencyRatioPct,
    profitableDaysCount,
    totalCommissions,
    totalSpreadSlippage,
    breachedDailyLimit,
    breachedMaxLimit,
    protectionTriggers,
  };
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 10) return 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  return den > 1e-10 ? num / den : 0;
}

/**
 * Evaluates rolling chronological 22-trading-day (1 calendar month) windows
 * across the actual OOS daily/trade sequence for sequential Phase 1 (+6%) -> Phase 2 (+6%) completion.
 */
function computeRealRollingMonthStats(
  oosTrades: TradeRecord[],
  oosDays: string[],
  rules: PropFirmRules
): RealRollingMonthStats {
  const windowTradingDays = 22;
  const activeOosDays = oosDays.filter((d) =>
    oosTrades.some((t) => t.fpDay === d)
  );
  const tradesPerDay =
    activeOosDays.length > 0 ? oosTrades.length / activeOosDays.length : 0;
  const tradesPerMonth = Number((tradesPerDay * windowTradingDays).toFixed(1));

  if (activeOosDays.length <= windowTradingDays + 1) {
    return {
      windowTradingDays,
      totalRollingWindows: 0,
      p1PassPct: 0,
      bothStepsPassPct: 0,
      ruinPct: 0,
      medianDaysPhase1: 0,
      medianDaysBothSteps: 0,
      tradesPerDay: Number(tradesPerDay.toFixed(2)),
      tradesPerMonth,
    };
  }

  const byDay = new Map<string, TradeRecord[]>();
  for (const d of activeOosDays) byDay.set(d, []);
  for (const t of oosTrades) {
    byDay.get(t.fpDay)?.push(t);
  }

  const totalRollingWindows = activeOosDays.length - windowTradingDays;
  let p1Count = 0;
  let bothCount = 0;
  let ruinCount = 0;
  const p1DaysArr: number[] = [];
  const bothDaysArr: number[] = [];

  for (let start = 0; start < totalRollingWindows; start++) {
    let phase = 1;
    let eq = 100.0;
    let ruined = false;
    let p1Day = -1;
    let bothDay = -1;

    for (let d = 0; d < windowTradingDays; d++) {
      const dayTrades = byDay.get(activeOosDays[start + d]) ?? [];
      let dayStart = eq;
      let dailyHalted = false;

      for (const tr of dayTrades) {
        if (dailyHalted) break;
        const staticDd = Math.max(0, 100.0 - eq);
        if (staticDd >= rules.maxDrawdownLimitPct * rules.hardEquityLockRatio) {
          ruined = true;
          break;
        }
        let mult = 1.0;
        if (staticDd >= rules.maxDrawdownLimitPct * rules.deleveragingRatio) {
          mult *= 0.5;
        } else if (
          rules.evalCushionBoostRatio > 1.0 &&
          eq - 100.0 >= rules.evalCushionTriggerPct
        ) {
          mult *= rules.evalCushionBoostRatio;
        }

        // Scale relative to trade's OOS riskPct using preset multiplier
        const tradeRetPct = tr.rMultiple * tr.riskPct * mult;
        eq += tradeRetPct;

        const dLoss = ((dayStart - eq) / dayStart) * 100;
        if (dLoss >= rules.dailyDrawdownLimitPct || 100.0 - eq >= rules.maxDrawdownLimitPct) {
          ruined = true;
          break;
        }
        if (dLoss >= rules.dailyDrawdownLimitPct * rules.softDailyStopRatio) {
          dailyHalted = true;
        }
        if (eq - 100.0 >= rules.profitTargetPct) {
          if (phase === 1) {
            phase = 2;
            p1Day = d + 1;
            eq = 100.0;
            dayStart = 100.0;
            dailyHalted = false;
          } else {
            bothDay = d + 1;
            break;
          }
        }
      }
      if (ruined || bothDay > 0) break;
    }

    if (ruined) ruinCount++;
    if (p1Day > 0) {
      p1Count++;
      p1DaysArr.push(p1Day);
    }
    if (bothDay > 0) {
      bothCount++;
      bothDaysArr.push(bothDay);
    }
  }

  p1DaysArr.sort((a, b) => a - b);
  bothDaysArr.sort((a, b) => a - b);
  const med = (arr: number[]) =>
    arr.length > 0 ? arr[Math.floor(arr.length / 2)] : windowTradingDays;

  return {
    windowTradingDays,
    totalRollingWindows,
    p1PassPct: Number(((p1Count / totalRollingWindows) * 100).toFixed(1)),
    bothStepsPassPct: Number(((bothCount / totalRollingWindows) * 100).toFixed(1)),
    ruinPct: Number(((ruinCount / totalRollingWindows) * 100).toFixed(1)),
    medianDaysPhase1: med(p1DaysArr),
    medianDaysBothSteps: med(bothDaysArr),
    tradesPerDay: Number(tradesPerDay.toFixed(2)),
    tradesPerMonth,
  };
}

/**
 * Conservative Worst-Case SL-First Intra-Bar OHLC Execution Check.
 */
function runConservativeBarExitCheck(
  pos: OpenPosition,
  bar: TickBar,
  spreadMult: number
): {
  closed: boolean;
  exitPrice: number;
  exitReason: TradeRecord['exitReason'];
} {
  const spec = INSTRUMENT_SPECS[pos.symbol];
  const halfSpread = (bar.spread * spreadMult) / 2;
  const slippage = spec.slippageTicks * spec.pipSize * spreadMult;

  if (pos.side === 'LONG') {
    const bidLow = bar.low - halfSpread;
    const bidHigh = bar.high - halfSpread;
    if (bidLow <= pos.stopLoss) {
      return {
        closed: true,
        exitPrice: pos.stopLoss - slippage,
        exitReason: pos.trailingAtrMult ? 'TRAIL' : 'SL',
      };
    }
    if (bidHigh >= pos.takeProfit) {
      return {
        closed: true,
        exitPrice: pos.takeProfit,
        exitReason: 'TP',
      };
    }
  } else {
    const askHigh = bar.high + halfSpread;
    const askLow = bar.low + halfSpread;
    if (askHigh >= pos.stopLoss) {
      return {
        closed: true,
        exitPrice: pos.stopLoss + slippage,
        exitReason: pos.trailingAtrMult ? 'TRAIL' : 'SL',
      };
    }
    if (askLow <= pos.takeProfit) {
      return {
        closed: true,
        exitPrice: pos.takeProfit,
        exitReason: 'TP',
      };
    }
  }

  if (pos.trailingAtrMult) {
    const trailDist = bar.atr14 * pos.trailingAtrMult;
    if (pos.side === 'LONG') {
      const candidate = bar.close - trailDist;
      if (candidate > pos.stopLoss) pos.stopLoss = candidate;
    } else {
      const candidate = bar.close + trailDist;
      if (candidate < pos.stopLoss) pos.stopLoss = candidate;
    }
  }

  if (pos.eodExitUtcHour !== undefined && bar.utcHour >= pos.eodExitUtcHour) {
    const exitP =
      pos.side === 'LONG' ? bar.close - halfSpread : bar.close + halfSpread;
    return { closed: true, exitPrice: exitP, exitReason: 'EOD_FLAT' };
  }

  if (bar.barIndex - pos.entryBar >= pos.maxHoldBars) {
    const exitP =
      pos.side === 'LONG' ? bar.close - halfSpread : bar.close + halfSpread;
    return { closed: true, exitPrice: exitP, exitReason: 'TIME_STOP' };
  }

  return { closed: false, exitPrice: bar.close, exitReason: 'TIME_STOP' };
}

export interface RealMarketInput {
  barsBySymbol: Record<InstrumentSymbol, TickBar[]>;
  timelineTimestamps: number[];
  barLookup: Record<InstrumentSymbol, Map<number, TickBar>>;
}

/**
 * Executes a chronological multi-asset portfolio backtest over real Yahoo Finance 1H OHLCV bars
 * with exact FundingPips 2-Step Pro ($5,000) rules and Matteo Conti 4-Layer Equity Protection.
 */
export function runPortfolioBacktest(
  marketData: RealMarketInput,
  config: BacktestConfig
): PortfolioBacktestResult {
  const { barsBySymbol, timelineTimestamps, barLookup } = marketData;
  const splitIdx = Math.floor(timelineTimestamps.length * config.inSampleRatio);
  const rules = config.propFirmRules;
  const initialBalance = rules.accountSize;

  let balance = initialBalance;
  let equity = initialBalance;
  let highWaterMark = initialBalance;
  let equityPeak = initialBalance;
  let isPeak = initialBalance;
  let oosPeak = initialBalance;
  let dayStartBalance = initialBalance;
  let dayStartEquity = initialBalance;

  let maxDrawdownPct = 0;
  let maxStaticDrawdownPct = 0;
  let maxDailyDrawdownPct = 0;
  let isMaxDd = 0;
  let isStaticDd = 0;
  let isMaxDailyDd = 0;
  let oosMaxDd = 0;
  let oosStaticDd = 0;
  let oosMaxDailyDd = 0;

  let breachedDailyLimit = false;
  let breachedMaxLimit = false;
  let protectionTriggers = 0;
  let isHaltedHard = false;
  let lastKnownUsdJpy = 152.0;

  const openPositions = new Map<StrategyId, OpenPosition>();
  const allTrades: TradeRecord[] = [];
  const equityCurve: EquityPoint[] = [];

  const orderedDays: string[] = [];
  const dayPhaseMap = new Map<string, 'IS' | 'OOS'>();
  const dayCycleMap = new Map<string, TickBar['cycleId']>();
  const portfolioDailyPnl = new Map<string, number>();

  const strategyDailyPnl = Object.fromEntries(
    STRATEGY_DEFINITIONS.map((s) => [s.id, new Map<string, number>()])
  ) as Record<StrategyId, Map<string, number>>;

  let curFpDay = '';
  let dayMaxLossPct = 0;
  let tradeSeq = 1;

  const flushDayCurvePoint = (dayStr: string) => {
    const phase = dayPhaseMap.get(dayStr) ?? 'IS';
    const cycleId = dayCycleMap.get(dayStr) ?? 'multipolar_2026';
    const eodDdPct = Math.max(0, ((equityPeak - equity) / initialBalance) * 100);
    const eodStaticDd = Math.max(0, ((initialBalance - equity) / initialBalance) * 100);
    equityCurve.push({
      dayIndex: equityCurve.length,
      date: dayStr,
      samplePhase: phase,
      cycleId,
      equity,
      balance,
      highWaterMark,
      drawdownPct: eodDdPct,
      staticDrawdownPct: eodStaticDd,
      dailyLossPct: dayMaxLossPct,
      dailyFloor: computeDailyFloor(dayStartBalance, rules, dayStartEquity),
      maxFloor: computeMaxDrawdownFloor(initialBalance, highWaterMark, rules),
    });
  };

  for (let tIdx = 0; tIdx < timelineTimestamps.length; tIdx++) {
    const tsSec = timelineTimestamps[tIdx];
    const samplePhase: 'IS' | 'OOS' = tIdx < splitIdx ? 'IS' : 'OOS';
    const fpDay = new Date((tsSec + 3 * 3600) * 1000).toISOString().slice(0, 10);

    const jpyBar = barLookup.USDJPY?.get(tsSec);
    if (jpyBar) lastKnownUsdJpy = jpyBar.close;

    if (fpDay !== curFpDay) {
      if (curFpDay) {
        flushDayCurvePoint(curFpDay);
      }
      curFpDay = fpDay;
      orderedDays.push(fpDay);
      dayPhaseMap.set(fpDay, samplePhase);
      portfolioDailyPnl.set(fpDay, 0);
      dayStartBalance = balance;
      dayStartEquity = equity;
      dayMaxLossPct = 0;
    }

    if (!dayCycleMap.has(fpDay)) {
      for (const sym of ALL_INSTRUMENT_SYMBOLS) {
        const b = barLookup[sym]?.get(tsSec);
        if (b) {
          dayCycleMap.set(fpDay, b.cycleId);
          break;
        }
      }
    }

    // 1. Check conservative exits on open positions
    for (const [stratId, pos] of Array.from(openPositions.entries())) {
      const bar = barLookup[pos.symbol]?.get(tsSec);
      if (!bar) continue;

      pos.lastKnownPrice = bar.close;
      const check = runConservativeBarExitCheck(
        pos,
        bar,
        config.spreadStressMultiplier
      );

      if (check.closed) {
        const rawDelta =
          pos.side === 'LONG'
            ? check.exitPrice - pos.entryPrice
            : pos.entryPrice - check.exitPrice;
        const grossPnl = priceDeltaToUsd(
          pos.symbol,
          rawDelta,
          pos.lots,
          lastKnownUsdJpy
        );
        const netPnl = grossPnl - pos.commissionCost;
        const rMultiple = pos.riskDollars > 0 ? netPnl / pos.riskDollars : 0;

        balance += netPnl;
        portfolioDailyPnl.set(fpDay, (portfolioDailyPnl.get(fpDay) ?? 0) + netPnl);
        strategyDailyPnl[stratId].set(
          fpDay,
          (strategyDailyPnl[stratId].get(fpDay) ?? 0) + netPnl
        );

        allTrades.push({
          id: `TRD-${String(tradeSeq++).padStart(5, '0')}`,
          strategyId: stratId,
          symbol: pos.symbol,
          side: pos.side,
          samplePhase: pos.samplePhase,
          cycleId: pos.cycleId,
          entryBar: pos.entryBar,
          exitBar: bar.barIndex,
          entryTime: pos.entryTime,
          exitTime: bar.timestamp,
          fpDay,
          entryPrice: pos.entryPrice,
          exitPrice: check.exitPrice,
          stopLoss: pos.stopLoss,
          takeProfit: pos.takeProfit,
          lots: pos.lots,
          riskPct: pos.riskPct,
          grossPnl,
          spreadAndSlippageCost: pos.spreadAndSlippageCost,
          commissionCost: pos.commissionCost,
          netPnl,
          rMultiple,
          exitReason: check.exitReason,
          protectionScaled: pos.protectionScaled,
        });

        openPositions.delete(stratId);
      }
    }

    // 2. Mark-to-market floating equity & FundingPips drawdown evaluation
    let floatingPnl = 0;
    let openRiskPct = 0;
    let usedMarginUsd = 0;

    for (const pos of openPositions.values()) {
      const bar = barLookup[pos.symbol]?.get(tsSec);
      if (bar) pos.lastKnownPrice = bar.close;
      const px = pos.lastKnownPrice;
      const delta =
        pos.side === 'LONG' ? px - pos.entryPrice : pos.entryPrice - px;
      floatingPnl += priceDeltaToUsd(pos.symbol, delta, pos.lots, lastKnownUsdJpy);
      openRiskPct += pos.riskPct;
      usedMarginUsd += pos.marginUsd;
    }

    equity = balance + floatingPnl;
    if (equity > equityPeak) equityPeak = equity;
    if (balance > highWaterMark) highWaterMark = balance;

    const dailyRef = getFundingPipsDailyReference(dayStartBalance, dayStartEquity);
    const dailyFloor = computeDailyFloor(dayStartBalance, rules, dayStartEquity);
    const maxDdFloor = computeMaxDrawdownFloor(initialBalance, highWaterMark, rules);

    const currentDailyLossPct = Math.max(0, ((dailyRef - equity) / dailyRef) * 100);
    if (currentDailyLossPct > dayMaxLossPct) dayMaxLossPct = currentDailyLossPct;
    if (currentDailyLossPct > maxDailyDrawdownPct) {
      maxDailyDrawdownPct = currentDailyLossPct;
    }

    const currentDdPct = Math.max(0, ((equityPeak - equity) / initialBalance) * 100);
    const currentStaticDd = Math.max(
      0,
      ((initialBalance - equity) / initialBalance) * 100
    );
    if (currentDdPct > maxDrawdownPct) maxDrawdownPct = currentDdPct;
    if (currentStaticDd > maxStaticDrawdownPct) maxStaticDrawdownPct = currentStaticDd;

    if (samplePhase === 'IS') {
      if (equity > isPeak) isPeak = equity;
      const phaseDd = Math.max(0, ((isPeak - equity) / initialBalance) * 100);
      if (phaseDd > isMaxDd) isMaxDd = phaseDd;
      if (currentStaticDd > isStaticDd) isStaticDd = currentStaticDd;
      if (currentDailyLossPct > isMaxDailyDd) isMaxDailyDd = currentDailyLossPct;
    } else {
      if (oosPeak === initialBalance && equity > initialBalance) oosPeak = equity;
      if (equity > oosPeak) oosPeak = equity;
      const phaseDd = Math.max(0, ((oosPeak - equity) / initialBalance) * 100);
      if (phaseDd > oosMaxDd) oosMaxDd = phaseDd;
      if (currentStaticDd > oosStaticDd) oosStaticDd = currentStaticDd;
      if (currentDailyLossPct > oosMaxDailyDd) oosMaxDailyDd = currentDailyLossPct;
    }

    if (equity <= dailyFloor) breachedDailyLimit = true;
    if (equity <= maxDdFloor) {
      breachedMaxLimit = true;
      if (!config.enableContiProtection) {
        isHaltedHard = true;
      }
    }

    if (config.enableContiProtection) {
      const hardThreshold = rules.maxDrawdownLimitPct * rules.hardEquityLockRatio;
      if (currentStaticDd >= hardThreshold && openPositions.size > 0) {
        protectionTriggers++;
        for (const [stratId, pos] of Array.from(openPositions.entries())) {
          const px = barLookup[pos.symbol]?.get(tsSec)?.close ?? pos.lastKnownPrice;
          const delta =
            pos.side === 'LONG' ? px - pos.entryPrice : pos.entryPrice - px;
          const grossPnl = priceDeltaToUsd(pos.symbol, delta, pos.lots, lastKnownUsdJpy);
          const netPnl = grossPnl - pos.commissionCost;
          balance += netPnl;
          portfolioDailyPnl.set(fpDay, (portfolioDailyPnl.get(fpDay) ?? 0) + netPnl);
          strategyDailyPnl[stratId].set(
            fpDay,
            (strategyDailyPnl[stratId].get(fpDay) ?? 0) + netPnl
          );
          allTrades.push({
            id: `TRD-${String(tradeSeq++).padStart(5, '0')}`,
            strategyId: stratId,
            symbol: pos.symbol,
            side: pos.side,
            samplePhase: pos.samplePhase,
            cycleId: pos.cycleId,
            entryBar: pos.entryBar,
            exitBar: barLookup[pos.symbol]?.get(tsSec)?.barIndex ?? pos.entryBar,
            entryTime: pos.entryTime,
            exitTime: barLookup[pos.symbol]?.get(tsSec)?.timestamp ?? pos.entryTime,
            fpDay,
            entryPrice: pos.entryPrice,
            exitPrice: px,
            stopLoss: pos.stopLoss,
            takeProfit: pos.takeProfit,
            lots: pos.lots,
            riskPct: pos.riskPct,
            grossPnl,
            spreadAndSlippageCost: pos.spreadAndSlippageCost,
            commissionCost: pos.commissionCost,
            netPnl,
            rMultiple: pos.riskDollars > 0 ? netPnl / pos.riskDollars : 0,
            exitReason: 'EQUITY_GUARD',
            protectionScaled: true,
          });
          openPositions.delete(stratId);
        }
        equity = balance;
        openRiskPct = 0;
        usedMarginUsd = 0;
      }
    }

    if (isHaltedHard) continue;

    // 3. Evaluate causal entry signals on active strategies
    for (const stratId of config.activeStrategies) {
      if (openPositions.has(stratId)) continue;
      const def = STRATEGY_MAP[stratId];
      if (!def) continue;
      const bar = barLookup[def.symbol]?.get(tsSec);
      if (!bar) continue;

      const bars = barsBySymbol[def.symbol];
      const signal: EntrySignal | null = evaluateStrategySignal(
        stratId,
        bars,
        bar.barIndex
      );
      if (!signal) continue;

      const requestedBaseRisk =
        (config.strategyRiskPct[stratId] ?? def.defaultRiskPct) *
        signal.volScaleFactor;

      const compliance = evaluateOrderCompliance(
        {
          currentEquity: equity,
          dayStartBalance,
          dayStartEquity,
          highWaterMark,
          initialBalance,
          openRiskPct,
          usedMarginUsd,
          isMacroNewsWindow: bar.isMacroNews,
        },
        requestedBaseRisk,
        rules,
        config.enableContiProtection
      );

      if (!compliance.allowed) {
        protectionTriggers++;
        continue;
      }

      const effectiveRiskPct = compliance.adjustedRiskPct;
      const protectionScaled =
        effectiveRiskPct < requestedBaseRisk * rules.baseRiskMultiplier - 0.005;
      if (protectionScaled) protectionTriggers++;

      const spec = INSTRUMENT_SPECS[def.symbol];
      const halfSpread = (bar.spread * config.spreadStressMultiplier) / 2;
      const slippage =
        spec.slippageTicks * spec.pipSize * config.spreadStressMultiplier;

      const entryPrice =
        signal.side === 'LONG'
          ? bar.close + halfSpread + slippage
          : bar.close - halfSpread - slippage;

      const effectiveContract = getEffectiveContractSize(def.symbol, lastKnownUsdJpy);
      const notionalPerLot = computeNotionalUsdPerLot(
        def.symbol,
        entryPrice,
        lastKnownUsdJpy
      );
      const sizingCapital = Math.min(equity, initialBalance);
      const lots = calculatePositionLots(
        sizingCapital,
        effectiveRiskPct,
        signal.stopDistance,
        effectiveContract,
        notionalPerLot,
        spec.leverage,
        usedMarginUsd
      );

      const actualRiskDollars = lots * signal.stopDistance * effectiveContract;
      const actualRiskPct = (actualRiskDollars / initialBalance) * 100;

      if (
        config.enableContiProtection &&
        currentDailyLossPct + actualRiskPct >=
          rules.dailyDrawdownLimitPct * 0.9
      ) {
        protectionTriggers++;
        continue;
      }

      const stopLoss =
        signal.side === 'LONG'
          ? entryPrice - signal.stopDistance
          : entryPrice + signal.stopDistance;
      const takeProfit =
        signal.side === 'LONG'
          ? entryPrice + signal.takeProfitDistance
          : entryPrice - signal.takeProfitDistance;

      const spreadCostUsd = priceDeltaToUsd(
        def.symbol,
        (halfSpread + slippage) * 2,
        lots,
        lastKnownUsdJpy
      );
      const commissionCost =
        getEffectiveCommissionPerLot(def.symbol, rules.commissionTier) * lots;
      const marginUsd = (lots * notionalPerLot) / spec.leverage;

      openPositions.set(stratId, {
        id: `OPEN-${stratId}-${bar.barIndex}`,
        strategyId: stratId,
        symbol: def.symbol,
        side: signal.side,
        samplePhase,
        cycleId: bar.cycleId,
        entryBar: bar.barIndex,
        entryTime: bar.timestamp,
        entryPrice,
        stopLoss,
        takeProfit,
        lots,
        riskPct: Number(actualRiskPct.toFixed(3)),
        riskDollars: actualRiskDollars,
        marginUsd,
        spreadAndSlippageCost: spreadCostUsd,
        commissionCost,
        maxHoldBars: signal.maxHoldBars,
        trailingAtrMult: signal.trailingAtrMult,
        eodExitUtcHour: signal.eodExitUtcHour,
        protectionScaled,
        lastKnownPrice: entryPrice,
      });

      openRiskPct += actualRiskPct;
      usedMarginUsd += marginUsd;
    }
  }

  if (curFpDay) flushDayCurvePoint(curFpDay);

  const isDays = orderedDays.filter((d) => dayPhaseMap.get(d) === 'IS');
  const oosDays = orderedDays.filter((d) => dayPhaseMap.get(d) === 'OOS');
  const isDailyPnls = isDays.map((d) => portfolioDailyPnl.get(d) ?? 0);
  const oosDailyPnls = oosDays.map((d) => portfolioDailyPnl.get(d) ?? 0);
  const allDailyPnls = orderedDays.map((d) => portfolioDailyPnl.get(d) ?? 0);

  const isTrades = allTrades.filter((t) => t.samplePhase === 'IS');
  const oosTrades = allTrades.filter((t) => t.samplePhase === 'OOS');

  const inSampleMetrics = computeMetrics(
    'IS',
    isTrades,
    isDailyPnls,
    initialBalance,
    isMaxDd,
    isStaticDd,
    isMaxDailyDd,
    breachedDailyLimit,
    breachedMaxLimit,
    protectionTriggers
  );

  const outOfSampleMetrics = computeMetrics(
    'OOS',
    oosTrades,
    oosDailyPnls,
    initialBalance,
    oosMaxDd,
    oosStaticDd,
    oosMaxDailyDd,
    breachedDailyLimit,
    breachedMaxLimit,
    protectionTriggers
  );

  const combinedMetrics = computeMetrics(
    'ALL',
    allTrades,
    allDailyPnls,
    initialBalance,
    maxDrawdownPct,
    maxStaticDrawdownPct,
    maxDailyDrawdownPct,
    breachedDailyLimit,
    breachedMaxLimit,
    protectionTriggers
  );

  const evalSprintStats = computeRealRollingMonthStats(oosTrades, oosDays, rules);

  const strategySummaries: StrategyBacktestSummary[] = config.activeStrategies.map(
    (stratId) => {
      const def = STRATEGY_MAP[stratId];
      const stratTrades = allTrades.filter((t) => t.strategyId === stratId);
      const stratIsTrades = stratTrades.filter((t) => t.samplePhase === 'IS');
      const stratOosTrades = stratTrades.filter((t) => t.samplePhase === 'OOS');
      const stratIsPnls = isDays.map((d) => strategyDailyPnl[stratId].get(d) ?? 0);
      const stratOosPnls = oosDays.map((d) => strategyDailyPnl[stratId].get(d) ?? 0);
      const stratAllPnls = orderedDays.map(
        (d) => strategyDailyPnl[stratId].get(d) ?? 0
      );

      const calcMaxDd = (list: TradeRecord[]): number => {
        let eq = initialBalance;
        let peak = initialBalance;
        let maxD = 0;
        for (const t of list) {
          eq += t.netPnl;
          if (eq > peak) peak = eq;
          const d = ((peak - eq) / initialBalance) * 100;
          if (d > maxD) maxD = d;
        }
        return maxD;
      };

      return {
        strategyId: stratId,
        symbol: def.symbol,
        inSample: computeMetrics(
          'IS',
          stratIsTrades,
          stratIsPnls,
          initialBalance,
          calcMaxDd(stratIsTrades),
          0,
          0,
          false,
          false,
          0
        ),
        outOfSample: computeMetrics(
          'OOS',
          stratOosTrades,
          stratOosPnls,
          initialBalance,
          calcMaxDd(stratOosTrades),
          0,
          0,
          false,
          false,
          0
        ),
        combined: computeMetrics(
          'ALL',
          stratTrades,
          stratAllPnls,
          initialBalance,
          calcMaxDd(stratTrades),
          0,
          0,
          false,
          false,
          0
        ),
        trades: stratTrades,
        dailyReturns: stratAllPnls.map((p) => p / initialBalance),
      };
    }
  );

  const sIds = config.activeStrategies;
  const matrix: number[][] = [];
  let absOffDiagSum = 0;
  let offDiagCount = 0;

  for (let i = 0; i < sIds.length; i++) {
    const row: number[] = [];
    const xs = orderedDays.map((d) => strategyDailyPnl[sIds[i]].get(d) ?? 0);
    for (let j = 0; j < sIds.length; j++) {
      if (i === j) {
        row.push(1.0);
      } else {
        const ys = orderedDays.map((d) => strategyDailyPnl[sIds[j]].get(d) ?? 0);
        const corr = pearsonCorrelation(xs, ys);
        row.push(Number(corr.toFixed(3)));
        if (j > i) {
          absOffDiagSum += Math.abs(corr);
          offDiagCount++;
        }
      }
    }
    matrix.push(row);
  }

  const avgAbsOffDiagonal =
    offDiagCount > 0 ? Number((absOffDiagSum / offDiagCount).toFixed(3)) : 0;

  const cycleBreakdowns: CycleBreakdown[] = MARKET_CYCLES.map((cycle) => {
    const cTrades = allTrades.filter((t) => t.cycleId === cycle.id);
    const cCurve = equityCurve.filter((e) => e.cycleId === cycle.id);
    let maxD = 0;
    let peak = cCurve.length > 0 ? cCurve[0].equity : initialBalance;
    for (const pt of cCurve) {
      if (pt.equity > peak) peak = pt.equity;
      const d = ((peak - pt.equity) / initialBalance) * 100;
      if (d > maxD) maxD = d;
    }

    const wins = cTrades.filter((t) => t.netPnl > 0);
    const gp = wins.reduce((a, b) => a + b.netPnl, 0);
    const gl = cTrades
      .filter((t) => t.netPnl <= 0)
      .reduce((a, b) => a + Math.abs(b.netPnl), 0);
    const netPnl = cTrades.reduce((a, b) => a + b.netPnl, 0);
    const sumR = cTrades.reduce((a, b) => a + b.rMultiple, 0);

    const hasIs = cTrades.some((t) => t.samplePhase === 'IS');
    const hasOos = cTrades.some((t) => t.samplePhase === 'OOS');
    const samplePhase: CycleBreakdown['samplePhase'] =
      hasIs && hasOos ? 'MIXED' : hasIs ? 'IS' : 'OOS';

    return {
      cycleId: cycle.id,
      label: cycle.label,
      period: cycle.period,
      samplePhase,
      trades: cTrades.length,
      netReturnPct: (netPnl / initialBalance) * 100,
      maxDrawdownPct: maxD,
      winRatePct: cTrades.length > 0 ? (wins.length / cTrades.length) * 100 : 0,
      profitFactor: gl > 0 ? gp / gl : gp > 0 ? 9.99 : 0,
      expectancyR: cTrades.length > 0 ? sumR / cTrades.length : 0,
    };
  });

  return {
    config,
    inSampleMetrics,
    outOfSampleMetrics,
    combinedMetrics,
    evalSprintStats,
    equityCurve,
    strategySummaries,
    correlationMatrix: {
      strategyIds: sIds,
      matrix,
      avgAbsOffDiagonal,
    },
    cycleBreakdowns,
    allTrades,
  };
}
