import type { PropFirmPresetId, PropFirmRules } from './types.ts';

/**
 * Official FundingPips 2-Step Pro ($5,000 Evaluation Sprint & Funded Master) Rulebooks.
 * FundingPips is the exclusive prop-firm profile across the platform:
 * - Account Size: $5,000
 * - Phase 1 & Phase 2 Profit Targets: 6.0% ($300) each
 * - Max Overall Loss: 6.0% Static ($300 -> $4,700 fixed floor)
 * - Max Daily Loss: 3.0% ($150) computed dynamically from max(dayStartBalance, dayStartEquity) at 00:00 UTC+3
 * - 1-Month Sprint Mode: Optimized to clear BOTH Phase 1 (+6%) & Phase 2 (+6%) sequentially inside <= 22 trading days
 * - Funded Master Mode: Switches to 0.55x risk preservation + 35% consistency cap (+1.85% daily lock) + ±5m news gate
 */
export const PROP_FIRM_PRESETS: Record<PropFirmPresetId, PropFirmRules> = {
  fundingpips_pro_5k_sprint_zero: {
    id: 'fundingpips_pro_5k_sprint_zero',
    name: 'FundingPips 2-Step Pro ($5k · 1-Mo Sprint Zero $7/lot)',
    stageLabel: '1-Month Both-Steps Eval Sprint (Raw 0.0–0.2 pip)',
    accountSize: 5_000,
    commissionTier: 'zero',
    dailyDrawdownLimitPct: 3.0,
    maxDrawdownLimitPct: 6.0,
    drawdownType: 'static',
    dailyResetMode: 'max_balance_equity_utc3',
    profitTargetPct: 6.0,
    consistencyCapPct: 35.0,
    minProfitableDays: 7,
    softDailyStopRatio: 0.68, // Halt new entries at -2.04% (-$102) well inside 3.0% daily floor
    deleveragingRatio: 0.45, // Halve risk at -2.70% (-$135) static DD
    hardEquityLockRatio: 0.8, // Flatten & freeze at -4.80% (-$240 -> $4,760 floor)
    dailyProfitLockPct: 0, // Unlimited daily upside in Eval Phase 1 & Phase 2 (0 consistency rule)
    maxConcurrentRiskPct: 3.2, // Supports concurrent uncorrelated multi-asset bursts safely under daily halt
    restrictMacroNews: false, // News allowed in FundingPips 2-Step Pro Eval Phase 1 & 2
    baseRiskMultiplier: 1.0,
    evalCushionTriggerPct: 1.5, // +$75 profit activates asymmetric 1.25x Eval Cushion Boost
    evalCushionBoostRatio: 1.25,
  },
  fundingpips_pro_5k_sprint_standard: {
    id: 'fundingpips_pro_5k_sprint_standard',
    name: 'FundingPips 2-Step Pro ($5k · 1-Mo Sprint Standard $5/lot)',
    stageLabel: '1-Month Both-Steps Eval Sprint (Standard Spread)',
    accountSize: 5_000,
    commissionTier: 'standard',
    dailyDrawdownLimitPct: 3.0,
    maxDrawdownLimitPct: 6.0,
    drawdownType: 'static',
    dailyResetMode: 'max_balance_equity_utc3',
    profitTargetPct: 6.0,
    consistencyCapPct: 35.0,
    minProfitableDays: 7,
    softDailyStopRatio: 0.68,
    deleveragingRatio: 0.45,
    hardEquityLockRatio: 0.8,
    dailyProfitLockPct: 0,
    maxConcurrentRiskPct: 3.2,
    restrictMacroNews: false,
    baseRiskMultiplier: 1.0,
    evalCushionTriggerPct: 1.5,
    evalCushionBoostRatio: 1.25,
  },
  fundingpips_pro_5k_zero: {
    id: 'fundingpips_pro_5k_zero',
    name: 'FundingPips 2-Step Pro ($5k · Conservative Zero $7/lot)',
    stageLabel: 'Low-Ruin Evaluation (0.60x Size)',
    accountSize: 5_000,
    commissionTier: 'zero',
    dailyDrawdownLimitPct: 3.0,
    maxDrawdownLimitPct: 6.0,
    drawdownType: 'static',
    dailyResetMode: 'max_balance_equity_utc3',
    profitTargetPct: 6.0,
    consistencyCapPct: 35.0,
    minProfitableDays: 7,
    softDailyStopRatio: 0.6, // -1.80% (-$90)
    deleveragingRatio: 0.5, // -3.00% (-$150)
    hardEquityLockRatio: 0.8,
    dailyProfitLockPct: 0,
    maxConcurrentRiskPct: 1.8,
    restrictMacroNews: false,
    baseRiskMultiplier: 0.6,
    evalCushionTriggerPct: 2.5,
    evalCushionBoostRatio: 1.0,
  },
  fundingpips_pro_5k_standard: {
    id: 'fundingpips_pro_5k_standard',
    name: 'FundingPips 2-Step Pro ($5k · Conservative Standard $5/lot)',
    stageLabel: 'Low-Ruin Evaluation (0.60x Size)',
    accountSize: 5_000,
    commissionTier: 'standard',
    dailyDrawdownLimitPct: 3.0,
    maxDrawdownLimitPct: 6.0,
    drawdownType: 'static',
    dailyResetMode: 'max_balance_equity_utc3',
    profitTargetPct: 6.0,
    consistencyCapPct: 35.0,
    minProfitableDays: 7,
    softDailyStopRatio: 0.6,
    deleveragingRatio: 0.5,
    hardEquityLockRatio: 0.8,
    dailyProfitLockPct: 0,
    maxConcurrentRiskPct: 1.8,
    restrictMacroNews: false,
    baseRiskMultiplier: 0.6,
    evalCushionTriggerPct: 2.5,
    evalCushionBoostRatio: 1.0,
  },
  fundingpips_pro_5k_master: {
    id: 'fundingpips_pro_5k_master',
    name: 'FundingPips 2-Step Pro ($5k · Funded Master)',
    stageLabel: 'Funded Master (35% Consistency + ±5m News Gate)',
    accountSize: 5_000,
    commissionTier: 'zero',
    dailyDrawdownLimitPct: 3.0,
    maxDrawdownLimitPct: 6.0,
    drawdownType: 'static',
    dailyResetMode: 'max_balance_equity_utc3',
    profitTargetPct: 6.0,
    consistencyCapPct: 35.0,
    minProfitableDays: 7,
    softDailyStopRatio: 0.6, // -1.80% (-$90)
    deleveragingRatio: 0.5, // -3.00% (-$150)
    hardEquityLockRatio: 0.8, // -4.80% ($4,760 safety floor)
    dailyProfitLockPct: 1.85, // Caps single-day profit to maintain <35% FundingPips consistency score
    maxConcurrentRiskPct: 1.5,
    restrictMacroNews: true, // Strictly enforce ±5 min red-folder news ban on Master
    baseRiskMultiplier: 0.55,
    evalCushionTriggerPct: 999,
    evalCushionBoostRatio: 1.0,
  },
};

export interface AccountRiskState {
  currentEquity: number;
  dayStartBalance: number;
  dayStartEquity?: number; // FundingPips resets against max(dayStartBalance, dayStartEquity) at 00:00 UTC+3
  highWaterMark: number;
  initialBalance: number;
  openRiskPct: number;
  usedMarginUsd?: number;
  isMacroNewsWindow?: boolean;
}

export interface OrderComplianceCheck {
  allowed: boolean;
  adjustedRiskPct: number;
  reasons: string[];
  dailyLossUsedPct: number;
  dailyBufferRemainingPct: number;
  dailyProfitPct: number;
  maxDdUsedPct: number;
  maxDdFloor: number;
  dailyFloor: number;
  protectionTier:
    | 'NOMINAL'
    | 'CUSHION_BOOST'
    | 'DELEVERAGED'
    | 'DAILY_HALT'
    | 'CONSISTENCY_LOCK'
    | 'HARD_LOCKOUT';
}

export function getFundingPipsDailyReference(
  dayStartBalance: number,
  dayStartEquity?: number
): number {
  return Math.max(dayStartBalance, dayStartEquity ?? dayStartBalance);
}

export function computeDailyFloor(
  dayStartBalance: number,
  rules: PropFirmRules,
  dayStartEquity?: number
): number {
  const ref = getFundingPipsDailyReference(dayStartBalance, dayStartEquity);
  return ref * (1 - rules.dailyDrawdownLimitPct / 100);
}

export function computeMaxDrawdownFloor(
  initialBalance: number,
  _highWaterMark: number,
  rules: PropFirmRules
): number {
  return initialBalance * (1 - rules.maxDrawdownLimitPct / 100);
}

/**
 * Matteo Conti 4-Layer Equity Protection + FundingPips 2-Step Pro Compliance Evaluator
 * Includes Asymmetric Eval Cushion Boost (1.25x above +1.5% Eval gain) in Sprint presets.
 */
export function evaluateOrderCompliance(
  state: AccountRiskState,
  requestedRiskPct: number,
  rules: PropFirmRules,
  enableProtection: boolean
): OrderComplianceCheck {
  const reasons: string[] = [];
  const dailyRef = getFundingPipsDailyReference(
    state.dayStartBalance,
    state.dayStartEquity
  );
  const dailyFloor = computeDailyFloor(
    state.dayStartBalance,
    rules,
    state.dayStartEquity
  );
  const maxDdFloor = computeMaxDrawdownFloor(
    state.initialBalance,
    state.highWaterMark,
    rules
  );

  const dailyLossUsedPct = Math.max(
    0,
    ((dailyRef - state.currentEquity) / dailyRef) * 100
  );
  const dailyProfitPct = Math.max(
    0,
    ((state.currentEquity - dailyRef) / state.initialBalance) * 100
  );
  const dailyBufferRemainingPct = Math.max(
    0,
    rules.dailyDrawdownLimitPct - dailyLossUsedPct
  );

  const maxDdUsedPct = Math.max(
    0,
    ((state.initialBalance - state.currentEquity) / state.initialBalance) * 100
  );
  const totalReturnPct =
    ((state.currentEquity - state.initialBalance) / state.initialBalance) * 100;

  if (!enableProtection) {
    const breached =
      state.currentEquity <= dailyFloor || state.currentEquity <= maxDdFloor;
    if (breached) {
      reasons.push('FundingPips hard 3% daily or 6% static drawdown breached');
    }
    return {
      allowed: !breached,
      adjustedRiskPct: Number((requestedRiskPct * rules.baseRiskMultiplier).toFixed(3)),
      reasons,
      dailyLossUsedPct,
      dailyBufferRemainingPct,
      dailyProfitPct,
      maxDdUsedPct,
      maxDdFloor,
      dailyFloor,
      protectionTier: breached ? 'HARD_LOCKOUT' : 'NOMINAL',
    };
  }

  // Layer 1: Hard Static Equity Lockout before FundingPips $4,700 floor (-6.0%)
  const hardDdThreshold = rules.maxDrawdownLimitPct * rules.hardEquityLockRatio;
  if (maxDdUsedPct >= hardDdThreshold) {
    reasons.push(
      `Layer 1 Hard Lockout: Static DD (${maxDdUsedPct.toFixed(2)}%) reached safety ceiling (${hardDdThreshold.toFixed(2)}% vs 6.0% floor)`
    );
    return {
      allowed: false,
      adjustedRiskPct: 0,
      reasons,
      dailyLossUsedPct,
      dailyBufferRemainingPct,
      dailyProfitPct,
      maxDdUsedPct,
      maxDdFloor,
      dailyFloor,
      protectionTier: 'HARD_LOCKOUT',
    };
  }

  // Layer 2: Soft Daily Circuit Breaker inside FundingPips 3.0% dynamic daily loss
  const softDailyThreshold = rules.dailyDrawdownLimitPct * rules.softDailyStopRatio;
  if (dailyLossUsedPct >= softDailyThreshold) {
    reasons.push(
      `Layer 2 Daily Circuit Breaker: Daily loss (${dailyLossUsedPct.toFixed(2)}%) hit ${softDailyThreshold.toFixed(2)}% halt (limit 3.0%)`
    );
    return {
      allowed: false,
      adjustedRiskPct: 0,
      reasons,
      dailyLossUsedPct,
      dailyBufferRemainingPct,
      dailyProfitPct,
      maxDdUsedPct,
      maxDdFloor,
      dailyFloor,
      protectionTier: 'DAILY_HALT',
    };
  }

  // Layer 3a: FundingPips Master Consistency Daily Profit Cap (prevents >35% single-day profit share)
  if (rules.dailyProfitLockPct > 0 && dailyProfitPct >= rules.dailyProfitLockPct) {
    reasons.push(
      `FundingPips Master Consistency Lock: Daily profit (+${dailyProfitPct.toFixed(2)}%) paused at +${rules.dailyProfitLockPct.toFixed(2)}% cap`
    );
    return {
      allowed: false,
      adjustedRiskPct: 0,
      reasons,
      dailyLossUsedPct,
      dailyBufferRemainingPct,
      dailyProfitPct,
      maxDdUsedPct,
      maxDdFloor,
      dailyFloor,
      protectionTier: 'CONSISTENCY_LOCK',
    };
  }

  // Layer 3b: FundingPips Master ±5m Red-Folder Macro News Gate
  if (rules.restrictMacroNews && state.isMacroNewsWindow) {
    reasons.push('FundingPips Master ±5m macro news protection active: entry blocked');
    return {
      allowed: false,
      adjustedRiskPct: 0,
      reasons,
      dailyLossUsedPct,
      dailyBufferRemainingPct,
      dailyProfitPct,
      maxDdUsedPct,
      maxDdFloor,
      dailyFloor,
      protectionTier: 'NOMINAL',
    };
  }

  // Layer 4: Asymmetric Eval Cushion Scaling, Drawdown De-leveraging & Concurrent Exposure Cap
  let adjustedRiskPct = requestedRiskPct * rules.baseRiskMultiplier;
  let tier: OrderComplianceCheck['protectionTier'] = 'NOMINAL';

  const deleverageThreshold = rules.maxDrawdownLimitPct * rules.deleveragingRatio;
  if (maxDdUsedPct >= deleverageThreshold) {
    adjustedRiskPct *= 0.5;
    tier = 'DELEVERAGED';
    reasons.push(
      `Layer 4 De-leveraging (0.5x risk): Static DD at ${maxDdUsedPct.toFixed(2)}%`
    );
  } else if (
    rules.evalCushionBoostRatio > 1.0 &&
    totalReturnPct >= rules.evalCushionTriggerPct &&
    dailyLossUsedPct < 0.75
  ) {
    adjustedRiskPct *= rules.evalCushionBoostRatio;
    tier = 'CUSHION_BOOST';
    reasons.push(
      `Eval Cushion Boost (${rules.evalCushionBoostRatio.toFixed(2)}x): Equity cushion +${totalReturnPct.toFixed(2)}%`
    );
  }

  const remainingSafeDailyBudget = Math.max(
    0,
    rules.dailyDrawdownLimitPct * 0.9 - dailyLossUsedPct
  );

  if (state.openRiskPct + adjustedRiskPct > rules.maxConcurrentRiskPct) {
    const cap = Math.max(0, rules.maxConcurrentRiskPct - state.openRiskPct);
    if (cap < 0.08) {
      reasons.push(
        `Layer 4 Concurrent Risk Cap (${rules.maxConcurrentRiskPct.toFixed(2)}%) reached`
      );
      return {
        allowed: false,
        adjustedRiskPct: 0,
        reasons,
        dailyLossUsedPct,
        dailyBufferRemainingPct,
        dailyProfitPct,
        maxDdUsedPct,
        maxDdFloor,
        dailyFloor,
        protectionTier: tier,
      };
    }
    adjustedRiskPct = Math.min(adjustedRiskPct, cap);
  }

  if (adjustedRiskPct > remainingSafeDailyBudget) {
    if (remainingSafeDailyBudget < 0.08) {
      reasons.push('Remaining FundingPips daily risk budget insufficient for stop-loss');
      return {
        allowed: false,
        adjustedRiskPct: 0,
        reasons,
        dailyLossUsedPct,
        dailyBufferRemainingPct,
        dailyProfitPct,
        maxDdUsedPct,
        maxDdFloor,
        dailyFloor,
        protectionTier: 'DAILY_HALT',
      };
    }
    adjustedRiskPct = remainingSafeDailyBudget;
  }

  return {
    allowed: true,
    adjustedRiskPct: Number(adjustedRiskPct.toFixed(3)),
    reasons,
    dailyLossUsedPct,
    dailyBufferRemainingPct,
    dailyProfitPct,
    maxDdUsedPct,
    maxDdFloor,
    dailyFloor,
    protectionTier: tier,
  };
}

/**
 * Computes MT5 0.01-lot-stepped position size constrained by FundingPips leverage margin limits
 * (FX 1:100, Metals 1:30, Indices/Oil 1:20).
 */
export function calculatePositionLots(
  equity: number,
  riskPct: number,
  stopDistancePrice: number,
  effectiveContractSize: number,
  priceUsdPerLotNotional?: number,
  leverage = 100,
  existingMarginUsd = 0
): number {
  if (stopDistancePrice <= 0 || equity <= 0 || riskPct <= 0) return 0.01;
  const riskDollars = equity * (riskPct / 100);
  const rawLots = riskDollars / (stopDistancePrice * effectiveContractSize);
  let lots = Math.max(0.01, Math.min(25, Math.round(rawLots * 100) / 100));

  if (priceUsdPerLotNotional && priceUsdPerLotNotional > 0 && leverage > 0) {
    const freeMargin = Math.max(0, equity * 0.8 - existingMarginUsd);
    const marginPerLot = priceUsdPerLotNotional / leverage;
    if (marginPerLot > 0 && lots * marginPerLot > freeMargin) {
      lots = Math.max(0.01, Math.floor((freeMargin / marginPerLot) * 100) / 100);
    }
  }
  return lots;
}
