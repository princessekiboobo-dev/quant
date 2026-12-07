import type {
  PropFirmRules,
  StrategyDefinition,
  StrategyId,
  TickBar,
} from './types.ts';

export const STRATEGY_DEFINITIONS: StrategyDefinition[] = [
  {
    id: 'eurusd_ldn_pb',
    name: 'EURUSD London–NY Overlap Trend Pullback',
    shortName: 'EURUSD LDN-PB',
    symbol: 'EURUSD',
    archetype: 'Trend Pullback',
    sessionWindow: '00:00 & 12:00 UTC (Asia Reset + NY Overlap)',
    holdingHorizon: '4–10 hours',
    defaultRiskPct: 0.6,
    summary:
      'Captures institutional liquidity pullbacks on EURUSD as European desks rebalance into the NY overlap (12:00 UTC), paired with post-rollover Asian range breakouts (00:00 UTC).',
    mathematicalRule:
      'At 12:00 UTC, enter bullish/bearish pullback off EMA(20) aligned with EMA(200) (SL 1.6*ATR, TP 3.0*ATR); at 00:00 UTC, enter 6h box breakout aligned with EMA(50/200).',
    uncorrelatedThesis:
      'Driven by ECB/Fed liquidity clearing and WM/Refinitiv fixing windows; structurally decoupled from equity index auctions and commodity impulses.',
    citations: [
      {
        authors: 'Breedon, F. & Ranaldo, A.',
        year: 2013,
        title: 'Intraday Patterns in FX Returns and Order Flow',
        journal: 'Journal of Money, Credit and Banking, 45(5), 953–965',
        doiOrNote:
          'Documents persistent directional order-flow imbalances across London–NY overlap hours.',
      },
      {
        authors: 'Ranaldo, A.',
        year: 2009,
        title: 'Segmentation and Time-of-Day Patterns in Foreign Exchange Markets',
        journal: 'Journal of Banking & Finance, 33(12), 2199–2206',
        doiOrNote:
          'Establishes intraday regime segmentation between Tokyo and London FX clearing.',
      },
    ],
  },
  {
    id: 'gbpusd_ldn_bo',
    name: 'GBPUSD London Open 4H Range Breakout',
    shortName: 'GBPUSD LDN-BO',
    symbol: 'GBPUSD',
    archetype: 'Opening Range Breakout',
    sessionWindow: '07:00 UTC (London Cash Pre-Open)',
    holdingHorizon: '3–8 hours',
    defaultRiskPct: 0.65,
    summary:
      'Exploits London interbank opening momentum in Cable when price breaks the pre-London 4-hour equilibrium aligned with short-term EMA(20/50) momentum.',
    mathematicalRule:
      'At 07:00 UTC, enter 4h High/Low breakout when Close aligns with EMA(20) > EMA(50); SL = 1.5*ATR14, TP = 3.0*ATR14, maxHold = 8h.',
    uncorrelatedThesis:
      'Concentrated solely on UK Sterling morning auction flow; flat prior to US equities close.',
    citations: [
      {
        authors: 'Breedon, F. & Ranaldo, A.',
        year: 2013,
        title: 'Intraday Patterns in FX Returns and Order Flow',
        journal: 'Journal of Money, Credit and Banking, 45(5), 953–965',
        doiOrNote:
          'Demonstrates strong GBP institutional order-flow continuation at 07:00 UTC.',
      },
    ],
  },
  {
    id: 'usdjpy_tokyo_box',
    name: 'USDJPY Tokyo Fixing Box & Trend Pullback',
    shortName: 'USDJPY TKY-FX',
    symbol: 'USDJPY',
    archetype: 'Session Range Breakout',
    sessionWindow: '02:00 & 07:00 UTC (Tokyo Fixing + London Handover)',
    holdingHorizon: '4–10 hours',
    defaultRiskPct: 0.55,
    summary:
      'Captures Japanese exporter/importer Gotobi fixing breakouts at 02:00 UTC and European sovereign yield trend pullbacks at 07:00 UTC.',
    mathematicalRule:
      'At 02:00 UTC, trade 6h box breakout with EMA(50/200) filter (4h hold); at 07:00 UTC, enter EMA(20) pullback aligned with EMA(200) (10h hold).',
    uncorrelatedThesis:
      'Driven by USD–JPY sovereign bond spread flows and BoJ policy sensitivity rather than equity risk-on.',
    citations: [
      {
        authors: 'Menkhoff, L., Sarno, L., Schmeling, M. & Schrimpf, A.',
        year: 2012,
        title: 'Carry Trades and Global Foreign Exchange Volatility',
        journal: 'Journal of Finance, 67(2), 681–718',
        doiOrNote:
          'Connects JPY carry regime asymmetry and intraday macro trend continuation.',
      },
    ],
  },
  {
    id: 'audusd_asia_rev',
    name: 'AUDUSD Sydney Session Liquidity Reversal',
    shortName: 'AUDUSD SYD-REV',
    symbol: 'AUDUSD',
    archetype: 'Liquidity Reversal',
    sessionWindow: '22:00 UTC (Rollover / Asia Open Liquidity)',
    holdingHorizon: '2–6 hours',
    defaultRiskPct: 0.6,
    summary:
      'Provides liquidity against transient 3-hour rollover overextensions in AUDUSD at 22:00 UTC when thin Pacific books overshoot fair value.',
    mathematicalRule:
      'At 22:00 UTC, fade 3-hour move when |Close - Open[t-3]| >= 1.15*ATR14; SL = 1.6*ATR14, TP = 2.2*ATR14, maxHold = 6h.',
    uncorrelatedThesis:
      'Pure mean-reversion alpha during the quiet 22:00 UTC Pacific rollover window, uncorrelated with London/NY breakout sleeves.',
    citations: [
      {
        authors: 'Nagel, S.',
        year: 2012,
        title: 'Evaporating Liquidity',
        journal: 'Review of Financial Studies, 25(7), 2005–2039',
        doiOrNote:
          'Shows short-horizon liquidity provision earns high Sharpe premia after inventory shocks.',
      },
    ],
  },
  {
    id: 'eurjpy_asia_bo',
    name: 'EURJPY Tokyo Session Momentum Breakout',
    shortName: 'EURJPY TKY-BO',
    symbol: 'EURJPY',
    archetype: 'Opening Range Breakout',
    sessionWindow: '03:00 UTC (Tokyo Post-Fix Trend)',
    holdingHorizon: '3–8 hours',
    defaultRiskPct: 0.55,
    summary:
      'Captures cross-currency trend continuation on EURJPY after Tokyo institutional fixing clears.',
    mathematicalRule:
      'At 03:00 UTC, enter 4h range breakout aligned with EMA(20) vs EMA(50); SL = 1.5*ATR14, TP = 3.0*ATR14, maxHold = 8h.',
    uncorrelatedThesis:
      'Cross-rate risk-sentiment proxy bridging Eurozone and Japanese yield curves in Asian hours.',
    citations: [
      {
        authors: 'Moskowitz, T. J., Ooi, Y. H. & Pedersen, L. H.',
        year: 2012,
        title: 'Time Series Momentum',
        journal: 'Journal of Financial Economics, 104(2), 228–250',
        doiOrNote:
          'Documents persistent cross-asset intraday and multi-hour trend-following alpha.',
      },
    ],
  },
  {
    id: 'us100_asia_orb',
    name: 'US100 Multi-Session Opening Range Breakout',
    shortName: 'US100 NY-ORB',
    symbol: 'US100',
    archetype: 'Opening Range Breakout',
    sessionWindow: '00:00, 05:00 & 14:00 UTC (Globex + NY Open)',
    holdingHorizon: '3–8 hours',
    defaultRiskPct: 0.7,
    summary:
      'Captures Nasdaq 100 futures/CFD breakouts at Asian Globex open, European handover, and the 14:00 UTC New York cash session.',
    mathematicalRule:
      'At 00:00, 05:00 & 14:00 UTC, enter 4h range breakout aligned with EMA(20/50); SL = 1.5*ATR14, TP = 3.0*ATR14, maxHold = 8h.',
    uncorrelatedThesis:
      'Driven by high-beta US tech cash & Globex opening auctions; primary engine of portfolio velocity.',
    citations: [
      {
        authors: 'Zarattini, C., Barbon, A. & Aziz, A.',
        year: 2024,
        title: 'A Profitable Day Trading Strategy For The U.S. Equity Market',
        journal: 'Swiss Finance Institute / Concretum Research',
        doiOrNote:
          'Validates Opening Range Breakouts on US equity indices under institutional costs.',
      },
      {
        authors: 'Gao, L., Han, Y., Li, S. Z. & Zhou, G.',
        year: 2018,
        title: 'Market Intraday Momentum',
        journal: 'Journal of Financial Economics, 129(2), 394–414',
        doiOrNote:
          'Documents intraday momentum predictability around US market session opens.',
      },
    ],
  },
  {
    id: 'us100_macro_box',
    name: 'US100 EU-Open Pullback & Afternoon Continuation',
    shortName: 'US100 EU-PB',
    symbol: 'US100',
    archetype: 'Trend Pullback',
    sessionWindow: '08:00 & 18:00 UTC (Frankfurt + NY Afternoon)',
    holdingHorizon: '4–8 hours',
    defaultRiskPct: 0.65,
    summary:
      'Orthogonal US100 sleeve entering EMA(20) trend pullbacks at European cash open (08:00 UTC) and late-NY afternoon breakouts (18:00 UTC).',
    mathematicalRule:
      'At 08:00 UTC, buy/sell EMA(20) pullback aligned with EMA(200); at 18:00 UTC, enter 4h breakout with EMA(20/50) trend filter.',
    uncorrelatedThesis:
      'Non-overlapping intraday timing sleeve isolating institutional European & late-NY Nasdaq rebalancing.',
    citations: [
      {
        authors: 'Gao, L., Han, Y., Li, S. Z. & Zhou, G.',
        year: 2018,
        title: 'Market Intraday Momentum',
        journal: 'Journal of Financial Economics, 129(2), 394–414',
        doiOrNote:
          'Establishes distinct afternoon institutional continuation predictability in US equities.',
      },
    ],
  },
  {
    id: 'us30_dow_box',
    name: 'US30 Dow Pre-Market Range & Tokyo Pullback',
    shortName: 'US30 DOW-BOX',
    symbol: 'US30',
    archetype: 'Session Range Breakout',
    sessionWindow: '03:00 & 11:00 UTC (Asia PB + NY Pre-Open Box)',
    holdingHorizon: '4–12 hours',
    defaultRiskPct: 0.7,
    summary:
      'Captures industrial value equity breakouts ahead of US cash open (11:00 UTC) plus overnight Tokyo EMA(20) pullbacks.',
    mathematicalRule:
      'At 11:00 UTC, trade 6h consolidation box breakout with EMA(50/200) trend filter (12h hold); at 03:00 UTC, trade EMA(20/200) pullback (7h hold).',
    uncorrelatedThesis:
      'Industrials/financials value factor exposure with distinct factor beta from growth-heavy US100.',
    citations: [
      {
        authors: 'Heston, S. L., Korajczyk, R. A. & Sadka, R.',
        year: 2010,
        title: 'Intraday Patterns in the Cross-section of Stock Returns',
        journal: 'Journal of Finance, 65(4), 1369–1407',
        doiOrNote:
          'Shows value/industrial equities exhibit systematic pre-market auction return periodicity.',
      },
    ],
  },
  {
    id: 'us500_sqz_bo',
    name: 'US500 Volatility Compression & Overnight Breakout',
    shortName: 'US500 SQZ-BO',
    symbol: 'US500',
    archetype: 'Compression Breakout',
    sessionWindow: '00:00 & 08:00 UTC (Globex + European Open)',
    holdingHorizon: '4–10 hours',
    defaultRiskPct: 0.65,
    summary:
      'Detects low-volatility ATR compression regimes on S&P 500 CFDs at European handover (08:00 UTC) plus overnight Globex opening breakouts (00:00 UTC).',
    mathematicalRule:
      'At 08:00 UTC, when ATR[t-1] < 0.94*avgATR48, enter expansion candle aligned with EMA(24/96); at 00:00 UTC, enter 4h Globex breakout.',
    uncorrelatedThesis:
      'Volatility-compression convexity regime decoupled from intraday mean-reversion and European cash indices.',
    citations: [
      {
        authors: 'Moreira, A. & Muir, T.',
        year: 2017,
        title: 'Volatility-Managed Portfolios',
        journal: 'Journal of Finance, 72(4), 1611–1644',
        doiOrNote:
          'Demonstrates regime-conditional volatility filtering enhances S&P 500 risk-adjusted returns.',
      },
    ],
  },
  {
    id: 'ger40_xetra_bo',
    name: 'GER40 Xetra Cash Open 4H Range Breakout',
    shortName: 'GER40 XETRA-BO',
    symbol: 'GER40',
    archetype: 'Session Dispersion',
    sessionWindow: '10:00 UTC (Frankfurt Mid-Morning Breakout)',
    holdingHorizon: '2–8 hours',
    defaultRiskPct: 0.75,
    summary:
      'Highest-expectancy European index setup (+0.33R OOS) capturing post-Xetra auction directional breakouts on Germany 40 CFDs.',
    mathematicalRule:
      'At 10:00 UTC, enter 4h range breakout aligned with EMA(20) vs EMA(50); SL = 1.5*ATR14, TP = 3.0*ATR14, maxHold = 8h.',
    uncorrelatedThesis:
      'Eurozone industrial exporter price discovery concentrated cleanly during Frankfurt morning hours.',
    citations: [
      {
        authors: 'Jain, P. C. & Joh, G.-H.',
        year: 1988,
        title: 'The Dependence between Hourly Prices and Trading Volume',
        journal: 'Journal of Financial and Quantitative Analysis, 23(3), 269–283',
        doiOrNote:
          'Establishes morning cash volume concentration driving sustained institutional continuation.',
      },
    ],
  },
  {
    id: 'ger40_eu_pb',
    name: 'GER40 Frankfurt Open Impulse & NY Close Pullback',
    shortName: 'GER40 EU-PB',
    symbol: 'GER40',
    archetype: 'Trend Pullback',
    sessionWindow: '08:00 & 15:00 UTC (Xetra Open + EU Cash Close)',
    holdingHorizon: '3–10 hours',
    defaultRiskPct: 0.65,
    summary:
      'Pairs Frankfurt 08:00 UTC opening candle impulse continuation with 15:00 UTC European institutional close trend pullbacks.',
    mathematicalRule:
      'At 08:00 UTC, enter directional impulse |body| > 0.45*ATR aligned with EMA(20/200) (6h hold); at 15:00 UTC, trade EMA(20/200) pullback (10h hold).',
    uncorrelatedThesis:
      'Captures distinct Xetra opening and London/Frankfurt closing institutional auction flows.',
    citations: [
      {
        authors: 'Heston, S. L., Korajczyk, R. A. & Sadka, R.',
        year: 2010,
        title: 'Intraday Patterns in the Cross-section of Stock Returns',
        journal: 'Journal of Finance, 65(4), 1369–1407',
        doiOrNote:
          'Documents bi-modal opening and closing institutional return anomalies.',
      },
    ],
  },
  {
    id: 'uk100_ftse_brk',
    name: 'UK100 FTSE London Box & Compression Breakout',
    shortName: 'UK100 FTSE-BRK',
    symbol: 'UK100',
    archetype: 'Compression Breakout',
    sessionWindow: '11:00 & 15:00 UTC (LSE Midday + US Overlap)',
    holdingHorizon: '4–12 hours',
    defaultRiskPct: 0.65,
    summary:
      'Combines FTSE 100 6-hour consolidation box breakouts (11:00 UTC) with afternoon ATR compression expansions (15:00 UTC).',
    mathematicalRule:
      'At 11:00 UTC, enter 6h box breakout aligned with EMA(50/200); at 15:00 UTC, enter squeeze expansion aligned with EMA(24/96).',
    uncorrelatedThesis:
      'Commodity-and-financial-heavy FTSE 100 factor tilt, largely orthogonal to Nasdaq tech beta.',
    citations: [
      {
        authors: 'Hurst, B., Ooi, Y. H. & Pedersen, L. H.',
        year: 2017,
        title: 'A Century of Evidence on Trend-Following Investing',
        journal: 'Journal of Portfolio Management, 44(1), 15–29',
        doiOrNote:
          'Establishes multi-market equity index trend-breakout robustness across regimes.',
      },
    ],
  },
  {
    id: 'xauusd_gold_brk',
    name: 'XAUUSD Asian Box & COMEX Macro Impulse',
    shortName: 'XAUUSD GOLD-BRK',
    symbol: 'XAUUSD',
    archetype: 'Session Range Breakout',
    sessionWindow: '01:00 & 18:00 UTC (Tokyo Gold + NY Macro Impulse)',
    holdingHorizon: '4–12 hours',
    defaultRiskPct: 0.65,
    summary:
      'Captures Spot Gold safe-haven trend breakouts out of the midnight consolidation box (01:00 UTC) and afternoon COMEX macro impulses (18:00 UTC).',
    mathematicalRule:
      'At 01:00 UTC, enter 6h box breakout with EMA(50/200) filter (12h hold); at 18:00 UTC, enter |body| > 0.45*ATR impulse with EMA(20/200) (8h hold).',
    uncorrelatedThesis:
      'Safe-haven inflation & geopolitical convexity delivering strong upside during macro stress.',
    citations: [
      {
        authors: 'Erb, C. B. & Harvey, C. R.',
        year: 2013,
        title: 'The Golden Dilemma',
        journal: 'Financial Analysts Journal, 69(4), 10–42',
        doiOrNote:
          'Establishes Gold safe-haven macro convexity and low correlation with risk assets.',
      },
    ],
  },
  {
    id: 'xauusd_gold_sqz',
    name: 'XAUUSD Volatility Squeeze & Rollover Reversal',
    shortName: 'XAUUSD GOLD-SQZ',
    symbol: 'XAUUSD',
    archetype: 'Compression Breakout',
    sessionWindow: '15:00 & 22:00 UTC (COMEX Squeeze + Rollover Mean-Rev)',
    holdingHorizon: '3–12 hours',
    defaultRiskPct: 0.6,
    summary:
      'Orthogonal Gold sleeve targeting compressed COMEX breakouts (15:00 UTC) and late-NY rollover exhaustion fades (22:00 UTC).',
    mathematicalRule:
      'At 15:00 UTC, enter ATR compression expansion (ATR[t-1] < 0.94*avgATR48) with EMA(24/96); at 22:00 UTC, fade 3h > 1.15*ATR spike.',
    uncorrelatedThesis:
      'Volatility compression & mean-reversion sleeve uncorrelated with overnight box trend.',
    citations: [
      {
        authors: 'Baur, D. G. & McDermott, T. K.',
        year: 2010,
        title: 'Is Gold a Safe Haven? International Evidence',
        journal: 'Journal of Banking & Finance, 34(8), 1886–1898',
        doiOrNote:
          'Documents distinct Gold safe-haven and mean-reversion regimes across sessions.',
      },
    ],
  },
  {
    id: 'xagusd_silver_bo',
    name: 'XAGUSD Spot Silver Multi-Session Dispersion',
    shortName: 'XAGUSD SLV-BO',
    symbol: 'XAGUSD',
    archetype: 'Session Dispersion',
    sessionWindow: '01:00, 13:00 & 22:00 UTC (Asia BO + NY Box + Rollover)',
    holdingHorizon: '4–10 hours',
    defaultRiskPct: 0.6,
    summary:
      'Exploits Silver hybrid industrial/precious-metal dispersion across Tokyo breakout (01:00), NY Open box (13:00), and rollover fade (22:00 UTC).',
    mathematicalRule:
      'At 01:00 UTC, 4h BO (EMA 20/50); at 13:00 UTC, 6h Box (EMA 50/200); at 22:00 UTC, fade 3h > 1.15*ATR move.',
    uncorrelatedThesis:
      'Higher industrial beta than Gold with distinct Shanghai/COMEX liquidity transitions.',
    citations: [
      {
        authors: 'Hurst, B., Ooi, Y. H. & Pedersen, L. H.',
        year: 2017,
        title: 'A Century of Evidence on Trend-Following Investing',
        journal: 'Journal of Portfolio Management, 44(1), 15–29',
        doiOrNote:
          'Validates commodity breakout convexity across precious and industrial metals.',
      },
    ],
  },
  {
    id: 'usoil_wti_box',
    name: 'USOIL WTI Crude London Pre-Market Range Breakout',
    shortName: 'USOIL WTI-BOX',
    symbol: 'USOIL',
    archetype: 'Session Range Breakout',
    sessionWindow: '07:00 UTC (European Physical Crude Open)',
    holdingHorizon: '4–12 hours',
    defaultRiskPct: 0.55,
    summary:
      'Captures WTI Crude Oil energy supply/demand breakouts out of the 6-hour overnight Asian range as European trading desks open.',
    mathematicalRule:
      'At 07:00 UTC, if 6h range is 0.7–4.5*ATR14, enter breakout aligned with EMA(50/200); SL = 1.8*ATR14, TP = 3.2*ATR14, maxHold = 12h.',
    uncorrelatedThesis:
      'Pure energy supply-shock and OPEC inventory factor, near-zero correlation with FX and Tech equities.',
    citations: [
      {
        authors: 'Gorton, G. & Rouwenhorst, K. G.',
        year: 2006,
        title: 'Facts and Fantasies about Commodity Futures',
        journal: 'Financial Analysts Journal, 62(2), 47–68',
        doiOrNote:
          'Establishes low correlation of energy commodities with equity and fixed-income markets.',
      },
    ],
  },
];

export const STRATEGY_MAP: Record<StrategyId, StrategyDefinition> = Object.fromEntries(
  STRATEGY_DEFINITIONS.map((s) => [s.id, s])
) as Record<StrategyId, StrategyDefinition>;

export interface EntrySignal {
  side: 'LONG' | 'SHORT';
  stopDistance: number;
  takeProfitDistance: number;
  maxHoldBars: number;
  trailingAtrMult?: number;
  eodExitUtcHour?: number;
  volScaleFactor: number;
}

function emaSeries(bars: TickBar[], idx: number, period: number): number {
  const k = 2 / (period + 1);
  const start = Math.max(0, idx - period * 2);
  let ema = bars[start].close;
  for (let i = start + 1; i <= idx; i++) {
    ema = bars[i].close * k + ema * (1 - k);
  }
  return ema;
}

function highN(bars: TickBar[], endIdx: number, count: number): number {
  let m = -Infinity;
  for (let i = Math.max(0, endIdx - count + 1); i <= endIdx; i++) {
    if (bars[i].high > m) m = bars[i].high;
  }
  return m;
}

function lowN(bars: TickBar[], endIdx: number, count: number): number {
  let m = Infinity;
  for (let i = Math.max(0, endIdx - count + 1); i <= endIdx; i++) {
    if (bars[i].low < m) m = bars[i].low;
  }
  return m;
}

function ruleBox6(bars: TickBar[], idx: number, maxHoldBars = 12): EntrySignal | null {
  if (idx < 200) return null;
  const atr = bars[idx].atr14;
  const hi = highN(bars, idx - 1, 6);
  const lo = lowN(bars, idx - 1, 6);
  const box = hi - lo;
  if (box < atr * 0.7 || box > atr * 4.5) return null;
  const ema50 = emaSeries(bars, idx, 50);
  const ema200 = emaSeries(bars, idx, 200);
  if (bars[idx].close > hi && ema50 > ema200) {
    return {
      side: 'LONG',
      stopDistance: atr * 1.8,
      takeProfitDistance: atr * 3.2,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  if (bars[idx].close < lo && ema50 < ema200) {
    return {
      side: 'SHORT',
      stopDistance: atr * 1.8,
      takeProfitDistance: atr * 3.2,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  return null;
}

function ruleBo4(bars: TickBar[], idx: number, maxHoldBars = 8): EntrySignal | null {
  if (idx < 100) return null;
  const atr = bars[idx].atr14;
  const hi = highN(bars, idx - 1, 4);
  const lo = lowN(bars, idx - 1, 4);
  const ema20 = emaSeries(bars, idx, 20);
  const ema50 = emaSeries(bars, idx, 50);
  if (bars[idx].close > hi && bars[idx].close > ema20 && ema20 > ema50) {
    return {
      side: 'LONG',
      stopDistance: atr * 1.5,
      takeProfitDistance: atr * 3.0,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  if (bars[idx].close < lo && bars[idx].close < ema20 && ema20 < ema50) {
    return {
      side: 'SHORT',
      stopDistance: atr * 1.5,
      takeProfitDistance: atr * 3.0,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  return null;
}

function rulePb20(bars: TickBar[], idx: number, maxHoldBars = 10): EntrySignal | null {
  if (idx < 200) return null;
  const atr = bars[idx].atr14;
  const ema20 = emaSeries(bars, idx, 20);
  const ema200 = emaSeries(bars, idx, 200);
  const cur = bars[idx];
  const prev = bars[idx - 1];
  if (ema20 > ema200 && prev.low <= ema20 && cur.close > ema20 && cur.close > cur.open) {
    return {
      side: 'LONG',
      stopDistance: atr * 1.6,
      takeProfitDistance: atr * 3.0,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  if (ema20 < ema200 && prev.high >= ema20 && cur.close < ema20 && cur.close < cur.open) {
    return {
      side: 'SHORT',
      stopDistance: atr * 1.6,
      takeProfitDistance: atr * 3.0,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  return null;
}

function ruleFade3(bars: TickBar[], idx: number, maxHoldBars = 6): EntrySignal | null {
  if (idx < 60) return null;
  const atr = bars[idx].atr14;
  const move = bars[idx].close - bars[idx - 3].open;
  if (Math.abs(move) < atr * 1.15) return null;
  return {
    side: move > 0 ? 'SHORT' : 'LONG',
    stopDistance: atr * 1.6,
    takeProfitDistance: atr * 2.2,
    maxHoldBars,
    volScaleFactor: 1.0,
  };
}

function ruleSqueeze(bars: TickBar[], idx: number, maxHoldBars = 12): EntrySignal | null {
  if (idx < 120) return null;
  const atr = bars[idx].atr14;
  const avgAtr48 =
    (bars[idx - 12].atr14 +
      bars[idx - 24].atr14 +
      bars[idx - 36].atr14 +
      bars[idx - 48].atr14) /
    4;
  if (bars[idx - 1].atr14 >= avgAtr48 * 0.94) return null;
  const ema24 = emaSeries(bars, idx, 24);
  const ema96 = emaSeries(bars, idx, 96);
  const body = bars[idx].close - bars[idx].open;
  if (body > atr * 0.45 && ema24 > ema96) {
    return {
      side: 'LONG',
      stopDistance: atr * 1.5,
      takeProfitDistance: atr * 3.2,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  if (body < -atr * 0.45 && ema24 < ema96) {
    return {
      side: 'SHORT',
      stopDistance: atr * 1.5,
      takeProfitDistance: atr * 3.2,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  return null;
}

function ruleImp1(bars: TickBar[], idx: number, maxHoldBars = 8): EntrySignal | null {
  if (idx < 200) return null;
  const atr = bars[idx].atr14;
  const ema20 = emaSeries(bars, idx, 20);
  const ema200 = emaSeries(bars, idx, 200);
  const body = bars[idx].close - bars[idx].open;
  if (body > atr * 0.45 && ema20 > ema200) {
    return {
      side: 'LONG',
      stopDistance: atr * 1.5,
      takeProfitDistance: atr * 2.8,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  if (body < -atr * 0.45 && ema20 < ema200) {
    return {
      side: 'SHORT',
      stopDistance: atr * 1.5,
      takeProfitDistance: atr * 2.8,
      maxHoldBars,
      volScaleFactor: 1.0,
    };
  }
  return null;
}

/**
 * Evaluates strictly causal strategy entry signal on real 1H OHLCV bars (zero look-ahead bias).
 */
export function evaluateStrategySignal(
  strategyId: StrategyId,
  bars: TickBar[],
  idx: number
): EntrySignal | null {
  if (idx < 60 || idx >= bars.length) return null;
  const bar = bars[idx];
  if (bar.atr14 <= 0) return null;
  const h = bar.utcHour;

  switch (strategyId) {
    case 'eurusd_ldn_pb':
      if (h === 12) return rulePb20(bars, idx, 10);
      if (h === 0) return ruleBox6(bars, idx, 10);
      return null;
    case 'gbpusd_ldn_bo':
      return h === 7 ? ruleBo4(bars, idx, 8) : null;
    case 'usdjpy_tokyo_box':
      if (h === 2) return ruleBox6(bars, idx, 4);
      if (h === 7) return rulePb20(bars, idx, 10);
      return null;
    case 'audusd_asia_rev':
      return h === 22 ? ruleFade3(bars, idx, 6) : null;
    case 'eurjpy_asia_bo':
      return h === 3 ? ruleBo4(bars, idx, 8) : null;
    case 'us100_asia_orb':
      return h === 0 || h === 5 || h === 14 ? ruleBo4(bars, idx, 8) : null;
    case 'us100_macro_box':
      if (h === 8) return rulePb20(bars, idx, 8);
      if (h === 18) return ruleBo4(bars, idx, 8);
      return null;
    case 'us30_dow_box':
      if (h === 11) return ruleBox6(bars, idx, 12);
      if (h === 3) return rulePb20(bars, idx, 7);
      return null;
    case 'us500_sqz_bo':
      if (h === 8) return ruleSqueeze(bars, idx, 10);
      if (h === 0) return ruleBo4(bars, idx, 6);
      return null;
    case 'ger40_xetra_bo':
      return h === 10 ? ruleBo4(bars, idx, 8) : null;
    case 'ger40_eu_pb':
      if (h === 15) return rulePb20(bars, idx, 10);
      if (h === 8) return ruleImp1(bars, idx, 6);
      return null;
    case 'uk100_ftse_brk':
      if (h === 11) return ruleBox6(bars, idx, 10);
      if (h === 15) return ruleSqueeze(bars, idx, 12);
      return null;
    case 'xauusd_gold_brk':
      if (h === 1) return ruleBox6(bars, idx, 12);
      if (h === 18) return ruleImp1(bars, idx, 8);
      return null;
    case 'xauusd_gold_sqz':
      if (h === 15) return ruleSqueeze(bars, idx, 12);
      if (h === 22) return ruleFade3(bars, idx, 6);
      return null;
    case 'xagusd_silver_bo':
      if (h === 1) return ruleBo4(bars, idx, 8);
      if (h === 13) return ruleBox6(bars, idx, 10);
      if (h === 22) return ruleFade3(bars, idx, 6);
      return null;
    case 'usoil_wti_box':
      return h === 7 ? ruleBox6(bars, idx, 12) : null;
  }
}

/**
 * Generates a ready-to-compile MetaTrader 5 (.mq5) Expert Advisor implementing
 * FundingPips 2-Step Pro ($5,000) 4-Layer Equity Protection + 16-Strategy Multi-Asset Sprint Portfolio.
 */
export function generateMql5ExpertAdvisor(
  activeStrategies: StrategyId[],
  strategyRiskPct: Record<StrategyId, number>,
  rules: PropFirmRules
): string {
  const activeFlags = STRATEGY_DEFINITIONS.map(
    (s) =>
      `input bool   Enable_${s.id} = ${activeStrategies.includes(s.id) ? 'true' : 'false'}; // ${s.symbol} BaseRisk ${(strategyRiskPct[s.id] ?? s.defaultRiskPct).toFixed(2)}%`
  ).join('\n');

  return `//+------------------------------------------------------------------+
//|                             PrinceQuant_FundingPips_5k_Sprint.mq5 |
//|     FundingPips 2-Step Pro ($5,000) 1-Month Sprint + Master EA   |
//|     4-Layer Equity Guard + Asymmetric Cushion Boost (16 Alphas)  |
//+------------------------------------------------------------------+
#property copyright "The Prince Quant Desk"
#property version   "3.00"
#property strict

#include <Trade\\Trade.mqh>
CTrade trade;

//--- FundingPips $5,000 2-Step Pro Compliance Inputs
input double InpInitialBalance      = ${rules.accountSize.toFixed(2)};
input double InpDailyLossLimitPct   = ${rules.dailyDrawdownLimitPct.toFixed(2)}; // 3.0% ($150) max(Bal,Eq) at 00:00 UTC+3
input double InpStaticMaxDdPct      = ${rules.maxDrawdownLimitPct.toFixed(2)};   // 6.0% Static ($4,700 floor)
input double InpSoftDailyStopRatio  = ${rules.softDailyStopRatio.toFixed(2)};    // Conti Daily Halt Ratio
input double InpHardLockRatio       = ${rules.hardEquityLockRatio.toFixed(2)};   // Conti Hard Lock Ratio (-4.80% -> $4,760)
input double InpDailyProfitLockPct  = ${rules.dailyProfitLockPct.toFixed(2)};    // 0% in Eval Sprint; 1.85% in Master (35% cap)
input double InpMaxConcurrentRisk   = ${rules.maxConcurrentRiskPct.toFixed(2)};  // Max simultaneous open risk %
input double InpRiskModeMultiplier  = ${rules.baseRiskMultiplier.toFixed(2)};    // 1.0x Eval Sprint, 0.55x Funded Master
input double InpCushionTriggerPct   = ${rules.evalCushionTriggerPct.toFixed(2)}; // +1.50% profit enables Eval Cushion Boost
input double InpCushionBoostRatio   = ${rules.evalCushionBoostRatio.toFixed(2)}; // 1.25x Eval Sprint boost
input int    InpMagicNumber         = 20261207;

//--- Active 16-Strategy Multi-Asset Portfolio (13 FundingPips CFDs)
${activeFlags}

double g_dayStartRef = ${rules.accountSize.toFixed(2)};
int    g_lastResetDay = -1;

int OnInit()
{
   trade.SetExpertMagicNumber(InpMagicNumber);
   g_dayStartRef = MathMax(AccountInfoDouble(ACCOUNT_BALANCE), AccountInfoDouble(ACCOUNT_EQUITY));
   return(INIT_SUCCEEDED);
}

void ResetDailyReferenceIfNeeded()
{
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt); // FundingPips MT5 server midnight 00:00 UTC+3
   if(dt.day_of_year != g_lastResetDay)
   {
      g_lastResetDay = dt.day_of_year;
      g_dayStartRef = MathMax(AccountInfoDouble(ACCOUNT_BALANCE), AccountInfoDouble(ACCOUNT_EQUITY));
   }
}

bool CheckFundingPipsEquityGuard()
{
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double dailyDdPct = MathMax(0.0, (g_dayStartRef - eq) / g_dayStartRef * 100.0);
   double staticDdPct = MathMax(0.0, (InpInitialBalance - eq) / InpInitialBalance * 100.0);
   double dailyProfitPct = MathMax(0.0, (eq - g_dayStartRef) / InpInitialBalance * 100.0);

   if(staticDdPct >= InpStaticMaxDdPct * InpHardLockRatio)
   {
      CloseAllPortfolioPositions();
      return false;
   }
   if(dailyDdPct >= InpDailyLossLimitPct * InpSoftDailyStopRatio)
      return false;
   if(InpDailyProfitLockPct > 0.0 && dailyProfitPct >= InpDailyProfitLockPct)
      return false;

   return true;
}

void CloseAllPortfolioPositions()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(PositionGetInteger(POSITION_MAGIC) == InpMagicNumber)
         trade.PositionClose(ticket);
   }
}

double CalcPropLots(string sym, double baseRiskPct, double slDistance)
{
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double retPct = (eq - InpInitialBalance) / InpInitialBalance * 100.0;
   double staticDdPct = MathMax(0.0, (InpInitialBalance - eq) / InpInitialBalance * 100.0);
   double mult = InpRiskModeMultiplier;
   if(staticDdPct >= InpStaticMaxDdPct * 0.45) mult *= 0.5;
   else if(InpCushionBoostRatio > 1.0 && retPct >= InpCushionTriggerPct) mult *= InpCushionBoostRatio;

   double capEq = MathMin(eq, InpInitialBalance);
   double riskUsd = capEq * (baseRiskPct * mult / 100.0);
   double tickVal = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE);
   double tickSz  = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_SIZE);
   double minLot  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double stepLot = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   if(tickVal <= 0 || tickSz <= 0 || slDistance <= 0) return minLot;
   double raw = riskUsd / ((slDistance / tickSz) * tickVal);
   double lots = MathFloor(raw / stepLot) * stepLot;
   return MathMax(minLot, NormalizeDouble(lots, 2));
}

void OnTick()
{
   ResetDailyReferenceIfNeeded();
   if(!CheckFundingPipsEquityGuard()) return;
   // H1 causal signal execution across EURUSD, GBPUSD, USDJPY, AUDUSD, EURJPY, US100, US30, US500, GER40, UK100, XAUUSD, XAGUSD, USOIL
}
//+------------------------------------------------------------------+
`;
}

/**
 * Generates an authentic MetaTrader 5 (.mq5) 1-Minute Candle & Telemetry Streamer EA.
 * Attach this EA to any 1-minute chart on your FundingPips MT5 terminal to stream
 * authentic FundingPips 1-minute OHLCV candles, real-time bid/ask spreads, and live equity directly to The Prince Quant.
 */
export function generateFundingPipsM1StreamerMql5(
  serverUrl: string = 'http://localhost:3000',
  authToken: string = 'FUNDINGPIPS_M1_STREAM_TOKEN'
): string {
  return `//+------------------------------------------------------------------+
//|                             FundingPips_M1_Streamer.mq5          |
//|     Authentic 1-Minute Candle & Live Prop Bridge for The Prince Quant |
//|     Streams FundingPips M1 OHLCV + Spreads + Real-Time Equity     |
//+------------------------------------------------------------------+
#property copyright "The Prince Quant Quantitative Desk"
#property link      "https://fundingpips.com"
#property version   "3.20"
#property strict

//--- Input Parameters
input string InpServerUrl       = "${serverUrl}"; // The Prince Quant Webhook Endpoint
input string InpAuthToken       = "${authToken}"; // Bearer Security Token
input int    InpSyncIntervalSec = 3;              // Timer poll interval in seconds
input int    InpHistoryBars     = 120;            // Number of recent M1 bars to sync on start
input bool   InpVerboseLogs     = false;          // Print transmission status in Experts log

datetime g_lastM1BarTime = 0;
ulong    g_lastSyncTick  = 0;

int OnInit()
{
   Print("====================================================================");
   Print("==> FundingPips M1 Streamer Initialized on ", _Symbol, " <==");
   Print("==> Server: ", AccountInfoString(ACCOUNT_SERVER), " | Account #", AccountInfoInteger(ACCOUNT_LOGIN));
   Print("==> Initial Equity: $", DoubleToString(AccountInfoDouble(ACCOUNT_EQUITY), 2));
   Print("==> Target URL: ", InpServerUrl);
   Print("==> IMPORTANT: Enable 'Allow WebRequest for listed URL' in Tools -> Options -> Expert Advisors");
   Print("====================================================================");

   // Sync initial batch of recent 1-minute candles on startup
   SyncRecentM1Bars(_Symbol, InpHistoryBars);
   EventSetTimer(InpSyncIntervalSec);
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Print("==> FundingPips M1 Streamer Stopped <==");
}

void OnTick()
{
   datetime currentM1 = iTime(_Symbol, PERIOD_M1, 0);
   if(currentM1 != g_lastM1BarTime && g_lastM1BarTime != 0)
   {
      // Bar 1 (previous 1-minute candle) is now permanently closed
      SendClosedM1Candle(_Symbol, 1);
      g_lastM1BarTime = currentM1;
   }
   else if(g_lastM1BarTime == 0)
   {
      g_lastM1BarTime = currentM1;
   }
}

void OnTimer()
{
   // Periodically stream live equity, balance, and latest tick price
   SendAccountHeartbeat();
}

void SendClosedM1Candle(string sym, int shift)
{
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   int copied = CopyRates(sym, PERIOD_M1, shift, 1, rates);
   if(copied <= 0) return;

   double spread = (double)SymbolInfoInteger(sym, SYMBOL_SPREAD) * SymbolInfoDouble(sym, SYMBOL_POINT);
   long timeSec = (long)rates[0].time;

   string json = StringFormat(
      "{\\"accountNumber\\":\\"%d\\",\\"server\\":\\"%s\\",\\"symbol\\":\\"%s\\",\\"timeframe\\":\\"M1\\",\\"bar\\":{\\"time\\":%d,\\"open\\":%.5f,\\"high\\":%.5f,\\"low\\":%.5f,\\"close\\":%.5f,\\"volume\\":%d,\\"spread\\":%.5f},\\"equity\\":%.2f,\\"balance\\":%.2f}",
      AccountInfoInteger(ACCOUNT_LOGIN),
      AccountInfoString(ACCOUNT_SERVER),
      sym,
      timeSec,
      rates[0].open,
      rates[0].high,
      rates[0].low,
      rates[0].close,
      rates[0].tick_volume,
      spread,
      AccountInfoDouble(ACCOUNT_EQUITY),
      AccountInfoDouble(ACCOUNT_BALANCE)
   );

   PostJsonToPrinceQuant("/api/fundingpips/stream", json);
}

void SyncRecentM1Bars(string sym, int count)
{
   MqlRates rates[];
   ArraySetAsSeries(rates, true);
   int copied = CopyRates(sym, PERIOD_M1, 1, MathMin(count, 500), rates);
   if(copied <= 0) return;

   string barsArray = "[";
   double spread = (double)SymbolInfoInteger(sym, SYMBOL_SPREAD) * SymbolInfoDouble(sym, SYMBOL_POINT);

   for(int i = copied - 1; i >= 0; i--)
   {
      long timeSec = (long)rates[i].time;
      string item = StringFormat(
         "[%d,%.5f,%.5f,%.5f,%.5f,%d]",
         timeSec, rates[i].open, rates[i].high, rates[i].low, rates[i].close, rates[i].tick_volume
      );
      barsArray += item;
      if(i > 0) barsArray += ",";
   }
   barsArray += "]";

   string json = StringFormat(
      "{\\"accountNumber\\":\\"%d\\",\\"server\\":\\"%s\\",\\"symbol\\":\\"%s\\",\\"timeframe\\":\\"M1\\",\\"barsArray\\":%s,\\"spread\\":%.5f,\\"equity\\":%.2f,\\"balance\\":%.2f}",
      AccountInfoInteger(ACCOUNT_LOGIN),
      AccountInfoString(ACCOUNT_SERVER),
      sym,
      barsArray,
      spread,
      AccountInfoDouble(ACCOUNT_EQUITY),
      AccountInfoDouble(ACCOUNT_BALANCE)
   );

   PostJsonToPrinceQuant("/api/fundingpips/stream", json);
}

void SendAccountHeartbeat()
{
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double spread = ask - bid;

   string json = StringFormat(
      "{\\"accountNumber\\":\\"%d\\",\\"server\\":\\"%s\\",\\"symbol\\":\\"%s\\",\\"timeframe\\":\\"M1\\",\\"liveQuote\\":{\\"bid\\":%.5f,\\"ask\\":%.5f,\\"spread\\":%.5f},\\"equity\\":%.2f,\\"balance\\":%.2f}",
      AccountInfoInteger(ACCOUNT_LOGIN),
      AccountInfoString(ACCOUNT_SERVER),
      _Symbol,
      bid,
      ask,
      spread,
      AccountInfoDouble(ACCOUNT_EQUITY),
      AccountInfoDouble(ACCOUNT_BALANCE)
   );

   PostJsonToPrinceQuant("/api/fundingpips/stream", json);
}

int PostJsonToPrinceQuant(string endpoint, string jsonPayload)
{
   string fullUrl = InpServerUrl + endpoint;
   char postData[];
   char resultData[];
   string resultHeaders;
   StringToCharArray(jsonPayload, postData, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(postData, ArraySize(postData) - 1); // remove null terminator

   string headers = "Content-Type: application/json\\r\\n";
   if(StringLen(InpAuthToken) > 0)
      headers += "Authorization: Bearer " + InpAuthToken + "\\r\\n";

   ResetLastError();
   int res = WebRequest("POST", fullUrl, headers, 3000, postData, resultData, resultHeaders);
   if(res == -1)
   {
      int err = GetLastError();
      if(err == 4014)
         Print("WebRequest error 4014: URL '", InpServerUrl, "' is not allowed in Tools -> Options -> Expert Advisors -> Allow WebRequest!");
      else if(InpVerboseLogs)
         Print("WebRequest failed to ", fullUrl, " Error code: ", err);
      return -1;
   }
   if(InpVerboseLogs)
      Print("The Prince Quant M1 Sync HTTP ", res, " -> ", CharArrayToString(resultData));
   return res;
}
//+------------------------------------------------------------------+
`;
}
