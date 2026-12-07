export type InstrumentSymbol =
  | 'EURUSD'
  | 'GBPUSD'
  | 'USDJPY'
  | 'AUDUSD'
  | 'EURJPY'
  | 'US100'
  | 'US30'
  | 'US500'
  | 'GER40'
  | 'UK100'
  | 'XAUUSD'
  | 'XAGUSD'
  | 'USOIL';

export type StrategyId =
  | 'eurusd_ldn_pb'
  | 'gbpusd_ldn_bo'
  | 'usdjpy_tokyo_box'
  | 'audusd_asia_rev'
  | 'eurjpy_asia_bo'
  | 'us100_asia_orb'
  | 'us100_macro_box'
  | 'us30_dow_box'
  | 'us500_sqz_bo'
  | 'ger40_xetra_bo'
  | 'ger40_eu_pb'
  | 'uk100_ftse_brk'
  | 'xauusd_gold_brk'
  | 'xauusd_gold_sqz'
  | 'xagusd_silver_bo'
  | 'usoil_wti_box';

export type MarketCycleId =
  | 'carry_unwind_2024'
  | 'election_surge_2024'
  | 'tariff_vol_2025'
  | 'rate_dispersion_2025_26'
  | 'multipolar_2026';

export interface MarketCycleMeta {
  id: MarketCycleId;
  label: string;
  period: string;
  description: string;
  startTs: number;
  endTs: number;
}

export type CandleTimeframe = '1m' | '5m' | '15m' | '1h';

export interface FundingPipsM1Bar {
  timestampSec: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  spread?: number;
}

export interface FundingPipsStreamPayload {
  accountNumber: string;
  server: string;
  symbol: InstrumentSymbol;
  timeframe: 'M1' | 'M5' | 'M15' | 'H1';
  bars: FundingPipsM1Bar[];
  equity?: number;
  balance?: number;
}

export interface TickBar {
  barIndex: number;
  timestampSec: number;
  utcHour: number;
  utcMinute: number;
  timeframe?: CandleTimeframe;
  fpDay: string; // FundingPips 00:00 UTC+3 server trading day (YYYY-MM-DD)
  timestamp: string; // YYYY-MM-DD HH:MM UTC
  cycleId: MarketCycleId;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  spread: number; // in price units
  rvol: number; // relative volume/range vs same period avg
  atr14: number;
  isMacroNews: boolean;
}

export interface CompactMarketFeed {
  source: string;
  fetchedAt: string;
  timeframe?: CandleTimeframe;
  minStart: number;
  maxEnd: number;
  symbols: Record<InstrumentSymbol, [number, number, number, number, number, number][]>;
}

export interface RealMarketDatasetMeta {
  source: string;
  fetchedAt: string;
  startDate: string;
  endDate: string;
  timeframe: CandleTimeframe;
  totalTimelineHours: number;
  totalTimelineBars: number;
  totalSymbolBars: number;
  isFundingPipsDirect?: boolean;
}

export interface InstrumentSpec {
  symbol: InstrumentSymbol;
  yahooTicker: string;
  name: string;
  assetClass:
    | 'FX Major'
    | 'FX Cross'
    | 'US Index CFD'
    | 'EU Index CFD'
    | 'Precious Metal CFD'
    | 'Energy Commodity CFD';
  pipSize: number;
  decimals: number;
  contractSize: number;
  leverage: number; // FundingPips leverage (FX 1:100, Metals 1:30, Indices/Energy 1:20)
  standardSpread: number; // FundingPips Standard raw+markup spread
  zeroSpread: number; // FundingPips Zero raw ECN spread
  commissionStandardPerLot: number; // $5 round-trip FX/Metals, $0 Indices/Oil
  commissionZeroPerLot: number; // $7 round-trip FX/Metals, $0 Indices/Oil
  slippageTicks: number;
}

export interface AcademicCitation {
  authors: string;
  year: number;
  title: string;
  journal: string;
  doiOrNote: string;
}

export interface StrategyDefinition {
  id: StrategyId;
  name: string;
  shortName: string;
  symbol: InstrumentSymbol;
  archetype:
    | 'Session Range Breakout'
    | 'Opening Range Breakout'
    | 'Trend Pullback'
    | 'Liquidity Reversal'
    | 'Compression Breakout'
    | 'Session Dispersion';
  sessionWindow: string;
  holdingHorizon: string;
  defaultRiskPct: number; // Optimized 1-Month Eval Sprint base risk %
  summary: string;
  mathematicalRule: string;
  uncorrelatedThesis: string;
  citations: AcademicCitation[];
}

export type PropFirmPresetId =
  | 'fundingpips_pro_5k_sprint_zero'
  | 'fundingpips_pro_5k_sprint_standard'
  | 'fundingpips_pro_5k_standard'
  | 'fundingpips_pro_5k_zero'
  | 'fundingpips_pro_5k_master';

export interface PropFirmRules {
  id: PropFirmPresetId;
  name: string;
  stageLabel: string;
  accountSize: number; // $5,000
  commissionTier: 'standard' | 'zero';
  dailyDrawdownLimitPct: number; // 3.0% ($150 on $5k)
  maxDrawdownLimitPct: number; // 6.0% Static ($300 on $5k -> $4,700 floor)
  drawdownType: 'static';
  dailyResetMode: 'max_balance_equity_utc3';
  profitTargetPct: number; // 6.0% ($300 on $5k)
  consistencyCapPct: number; // 35% max single-day profit share on Master
  minProfitableDays: number; // 7 days >= 0.5% on Master
  softDailyStopRatio: number; // e.g. 0.68 -> -2.04% ($102) halt well inside 3.0% daily limit
  deleveragingRatio: number; // e.g. 0.45 -> halve risk at -2.70% (-$135) static DD
  hardEquityLockRatio: number; // 0.80 -> flatten/freeze at -4.80% (-$240 -> $4,760 floor)
  dailyProfitLockPct: number; // Consistency protection: pause new entries at +1.85% on Master
  maxConcurrentRiskPct: number; // Max simultaneous open portfolio risk %
  restrictMacroNews: boolean; // False during Eval Phases, True (+/- 5m) on Master
  baseRiskMultiplier: number; // 1.0x Sprint, 0.55x Conservative/Master
  evalCushionTriggerPct: number; // e.g. +1.5% above phase start triggers asymmetric boost
  evalCushionBoostRatio: number; // e.g. 1.25x during Eval Sprint, 1.0x on Master
}

export interface TradeRecord {
  id: string;
  strategyId: StrategyId;
  symbol: InstrumentSymbol;
  side: 'LONG' | 'SHORT';
  samplePhase: 'IS' | 'OOS';
  cycleId: MarketCycleId;
  entryBar: number;
  exitBar: number;
  entryTime: string;
  exitTime: string;
  fpDay: string;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  lots: number;
  riskPct: number;
  grossPnl: number;
  spreadAndSlippageCost: number;
  commissionCost: number;
  netPnl: number;
  rMultiple: number;
  exitReason: 'TP' | 'SL' | 'TRAIL' | 'EOD_FLAT' | 'TIME_STOP' | 'EQUITY_GUARD';
  protectionScaled: boolean;
}

export interface EquityPoint {
  dayIndex: number;
  date: string;
  samplePhase: 'IS' | 'OOS';
  cycleId: MarketCycleId;
  equity: number;
  balance: number;
  highWaterMark: number;
  drawdownPct: number;
  staticDrawdownPct: number;
  dailyLossPct: number;
  dailyFloor: number;
  maxFloor: number;
}

export interface PerformanceMetrics {
  sampleLabel: 'IS' | 'OOS' | 'ALL';
  tradeCount: number;
  winRatePct: number;
  netReturnPct: number;
  netPnl: number;
  profitFactor: number;
  expectancyR: number;
  expectancyDollar: number;
  avgWinR: number;
  avgLossR: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  maxDrawdownPct: number; // Peak-to-trough % of initialBalance
  staticDrawdownPct: number; // Max drop below $5,000 initial balance
  maxDailyDrawdownPct: number;
  consistencyRatioPct: number; // Largest single day profit / total net profit * 100
  profitableDaysCount: number; // Days >= 0.5% ($25) profit
  totalCommissions: number;
  totalSpreadSlippage: number;
  breachedDailyLimit: boolean;
  breachedMaxLimit: boolean;
  protectionTriggers: number;
}

export interface CycleBreakdown {
  cycleId: MarketCycleId;
  label: string;
  period: string;
  samplePhase: 'IS' | 'OOS' | 'MIXED';
  trades: number;
  netReturnPct: number;
  maxDrawdownPct: number;
  winRatePct: number;
  profitFactor: number;
  expectancyR: number;
}

export interface StrategyBacktestSummary {
  strategyId: StrategyId;
  symbol: InstrumentSymbol;
  inSample: PerformanceMetrics;
  outOfSample: PerformanceMetrics;
  combined: PerformanceMetrics;
  trades: TradeRecord[];
  dailyReturns: number[];
}

export interface RealRollingMonthStats {
  windowTradingDays: number;
  totalRollingWindows: number;
  p1PassPct: number;
  bothStepsPassPct: number;
  ruinPct: number;
  medianDaysPhase1: number;
  medianDaysBothSteps: number;
  tradesPerDay: number;
  tradesPerMonth: number;
}

export interface BacktestConfig {
  activeStrategies: StrategyId[];
  strategyRiskPct: Record<StrategyId, number>;
  inSampleRatio: number; // e.g. 0.60
  spreadStressMultiplier: number; // 1.0 = normal, 2.0 = stressed
  enableContiProtection: boolean;
  propFirmRules: PropFirmRules;
}

export interface PortfolioBacktestResult {
  config: BacktestConfig;
  inSampleMetrics: PerformanceMetrics;
  outOfSampleMetrics: PerformanceMetrics;
  combinedMetrics: PerformanceMetrics;
  evalSprintStats: RealRollingMonthStats;
  equityCurve: EquityPoint[];
  strategySummaries: StrategyBacktestSummary[];
  correlationMatrix: {
    strategyIds: StrategyId[];
    matrix: number[][]; // Pearson correlation of daily returns
    avgAbsOffDiagonal: number;
  };
  cycleBreakdowns: CycleBreakdown[];
  allTrades: TradeRecord[];
}

export type MonteCarloMethod = 'permutation' | 'bootstrap' | 'block_slippage_stress';

export interface MonteCarloConfig {
  iterations: number; // 1000..20000
  method: MonteCarloMethod;
  blockSize: number; // for block bootstrap
  slippageShockProb: number; // e.g. 0.08
  riskScaleMultiplier: number; // 0.5x..2.5x
  horizonTrades?: number;
  seed: number;
}

export interface MonteCarloHistogramBin {
  bucketLabel: string;
  minVal: number;
  maxVal: number;
  count: number;
  pct: number;
}

export interface MonteCarloFanStep {
  tradeStep: number;
  p5: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface MonteCarloResult {
  config: MonteCarloConfig;
  sourceTradeCount: number;
  sourcePhase: 'OOS';
  medianReturnPct: number;
  p5ReturnPct: number;
  p95ReturnPct: number;
  p50MaxDdPct: number;
  p75MaxDdPct: number;
  p95MaxDdPct: number;
  p99MaxDdPct: number;
  ruinProbabilityPct: number; // breaches 3% daily or 6% static $4,700
  dailyBreachProbabilityPct: number; // breaches 3% dynamic daily limit
  passProbabilityPct: number; // single phase +6% ($300) pass probability
  twoStepPassProbabilityPct: number; // joint Phase 1 + Phase 2 pass probability
  oneMonthPhase1PassPct: number; // Phase 1 (+6%) inside <= 22 trading days (1 calendar month)
  oneMonthBothStepsPassPct: number; // Sequential Phase 1 (+6%) + Phase 2 (+6%) inside <= 22 trading days
  medianDaysPhase1: number;
  medianDaysBothSteps: number;
  avgDaysBothSteps: number;
  consistencyPassPct: number; // paths passing with max single day <= 35% of profit
  expectedTradesToPass: number;
  optimalContiRiskPct: number;
  drawdownHistogram: MonteCarloHistogramBin[];
  fanSeries: MonteCarloFanStep[];
  samplePaths: number[][];
}
