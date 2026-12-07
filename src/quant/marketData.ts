import type {
  CandleTimeframe,
  CompactMarketFeed,
  InstrumentSpec,
  InstrumentSymbol,
  MarketCycleId,
  MarketCycleMeta,
  RealMarketDatasetMeta,
  TickBar,
} from './types.ts';

export const ALL_INSTRUMENT_SYMBOLS: InstrumentSymbol[] = [
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'AUDUSD',
  'EURJPY',
  'US100',
  'US30',
  'US500',
  'GER40',
  'UK100',
  'XAUUSD',
  'XAGUSD',
  'USOIL',
];

/**
 * Official FundingPips 2-Step Pro Instrument Specifications (MT5 / cTrader):
 * - Standard Account: Raw spread + modest markup, $5.00/lot round-trip FX & Metals, $0 Indices/Oil
 * - Zero Account: Raw 0.0–0.2 pip ECN spread, $7.00/lot round-trip FX & Metals, $0 Indices/Oil
 * - Leverage: FX 1:100, Metals 1:30, Indices/Energy 1:20
 */
export const INSTRUMENT_SPECS: Record<InstrumentSymbol, InstrumentSpec> = {
  EURUSD: {
    symbol: 'EURUSD',
    yahooTicker: 'EURUSD=X',
    name: 'Euro / US Dollar',
    assetClass: 'FX Major',
    pipSize: 0.0001,
    decimals: 5,
    contractSize: 100_000,
    leverage: 100,
    standardSpread: 0.00008,
    zeroSpread: 0.00001,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.4,
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    yahooTicker: 'GBPUSD=X',
    name: 'British Pound / US Dollar',
    assetClass: 'FX Major',
    pipSize: 0.0001,
    decimals: 5,
    contractSize: 100_000,
    leverage: 100,
    standardSpread: 0.0001,
    zeroSpread: 0.00002,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.4,
  },
  USDJPY: {
    symbol: 'USDJPY',
    yahooTicker: 'USDJPY=X',
    name: 'US Dollar / Japanese Yen',
    assetClass: 'FX Major',
    pipSize: 0.01,
    decimals: 3,
    contractSize: 100_000,
    leverage: 100,
    standardSpread: 0.009,
    zeroSpread: 0.002,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.5,
  },
  AUDUSD: {
    symbol: 'AUDUSD',
    yahooTicker: 'AUDUSD=X',
    name: 'Australian Dollar / US Dollar',
    assetClass: 'FX Major',
    pipSize: 0.0001,
    decimals: 5,
    contractSize: 100_000,
    leverage: 100,
    standardSpread: 0.00009,
    zeroSpread: 0.00002,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.4,
  },
  EURJPY: {
    symbol: 'EURJPY',
    yahooTicker: 'EURJPY=X',
    name: 'Euro / Japanese Yen',
    assetClass: 'FX Cross',
    pipSize: 0.01,
    decimals: 3,
    contractSize: 100_000,
    leverage: 100,
    standardSpread: 0.011,
    zeroSpread: 0.003,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.5,
  },
  US100: {
    symbol: 'US100',
    yahooTicker: 'NQ=F',
    name: 'Nasdaq 100 Index CFD (NQ Futures Proxy)',
    assetClass: 'US Index CFD',
    pipSize: 1.0,
    decimals: 2,
    contractSize: 1,
    leverage: 20,
    standardSpread: 1.4,
    zeroSpread: 1.1,
    commissionStandardPerLot: 0.0,
    commissionZeroPerLot: 0.0,
    slippageTicks: 0.8,
  },
  US30: {
    symbol: 'US30',
    yahooTicker: 'YM=F',
    name: 'Dow Jones 30 Index CFD (YM Futures Proxy)',
    assetClass: 'US Index CFD',
    pipSize: 1.0,
    decimals: 2,
    contractSize: 1,
    leverage: 20,
    standardSpread: 2.0,
    zeroSpread: 1.6,
    commissionStandardPerLot: 0.0,
    commissionZeroPerLot: 0.0,
    slippageTicks: 0.8,
  },
  US500: {
    symbol: 'US500',
    yahooTicker: 'ES=F',
    name: 'S&P 500 Index CFD (ES Futures Proxy)',
    assetClass: 'US Index CFD',
    pipSize: 0.25,
    decimals: 2,
    contractSize: 1,
    leverage: 20,
    standardSpread: 0.45,
    zeroSpread: 0.35,
    commissionStandardPerLot: 0.0,
    commissionZeroPerLot: 0.0,
    slippageTicks: 0.4,
  },
  GER40: {
    symbol: 'GER40',
    yahooTicker: '^GDAXI',
    name: 'Germany 40 Index CFD (DAX Cash Proxy)',
    assetClass: 'EU Index CFD',
    pipSize: 1.0,
    decimals: 2,
    contractSize: 1,
    leverage: 20,
    standardSpread: 1.3,
    zeroSpread: 1.0,
    commissionStandardPerLot: 0.0,
    commissionZeroPerLot: 0.0,
    slippageTicks: 0.7,
  },
  UK100: {
    symbol: 'UK100',
    yahooTicker: '^FTSE',
    name: 'UK 100 Index CFD (FTSE Cash Proxy)',
    assetClass: 'EU Index CFD',
    pipSize: 1.0,
    decimals: 2,
    contractSize: 1,
    leverage: 20,
    standardSpread: 1.1,
    zeroSpread: 0.9,
    commissionStandardPerLot: 0.0,
    commissionZeroPerLot: 0.0,
    slippageTicks: 0.6,
  },
  XAUUSD: {
    symbol: 'XAUUSD',
    yahooTicker: 'GC=F',
    name: 'Spot Gold / US Dollar (COMEX GC Proxy)',
    assetClass: 'Precious Metal CFD',
    pipSize: 0.1,
    decimals: 2,
    contractSize: 100,
    leverage: 30,
    standardSpread: 0.25,
    zeroSpread: 0.12,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.6,
  },
  XAGUSD: {
    symbol: 'XAGUSD',
    yahooTicker: 'SI=F',
    name: 'Spot Silver / US Dollar (COMEX SI Proxy)',
    assetClass: 'Precious Metal CFD',
    pipSize: 0.01,
    decimals: 3,
    contractSize: 5_000,
    leverage: 30,
    standardSpread: 0.025,
    zeroSpread: 0.012,
    commissionStandardPerLot: 5.0,
    commissionZeroPerLot: 7.0,
    slippageTicks: 0.6,
  },
  USOIL: {
    symbol: 'USOIL',
    yahooTicker: 'CL=F',
    name: 'WTI Crude Oil CFD (NYMEX CL Proxy)',
    assetClass: 'Energy Commodity CFD',
    pipSize: 0.01,
    decimals: 2,
    contractSize: 1_000,
    leverage: 20,
    standardSpread: 0.03,
    zeroSpread: 0.02,
    commissionStandardPerLot: 0.0,
    commissionZeroPerLot: 0.0,
    slippageTicks: 0.6,
  },
};

export const MARKET_CYCLES: MarketCycleMeta[] = [
  {
    id: 'carry_unwind_2024',
    label: '2024 Q3–Q4 Yen Carry Unwind & Fed Pivot',
    period: 'Jul 2024 – Oct 2024',
    description: 'BoJ rate hike carry shock, JPY 161→140 plunge, 50bp FOMC cut.',
    startTs: Date.UTC(2024, 6, 1, 0, 0, 0) / 1000,
    endTs: Date.UTC(2024, 9, 31, 23, 59, 59) / 1000,
  },
  {
    id: 'election_surge_2024',
    label: '2024 Q4–2025 Q1 USD & Equity Reflation Surge',
    period: 'Nov 2024 – Feb 2025',
    description: 'Post-election US index rally, strong USD carry, steady tech momentum.',
    startTs: Date.UTC(2024, 10, 1, 0, 0, 0) / 1000,
    endTs: Date.UTC(2025, 1, 28, 23, 59, 59) / 1000,
  },
  {
    id: 'tariff_vol_2025',
    label: '2025 H1 Tariff Shock & Metals Breakout',
    period: 'Mar 2025 – Aug 2025',
    description: 'Cross-asset equity dispersion, DAX surge, Gold & Silver breakout.',
    startTs: Date.UTC(2025, 2, 1, 0, 0, 0) / 1000,
    endTs: Date.UTC(2025, 7, 31, 23, 59, 59) / 1000,
  },
  {
    id: 'rate_dispersion_2025_26',
    label: '2025 Q4–2026 H1 Central Bank Dispersion',
    period: 'Sep 2025 – May 2026',
    description: 'Divergent Fed/ECB/BoE/BoJ paths, elevated cross-asset FX dispersion.',
    startTs: Date.UTC(2025, 8, 1, 0, 0, 0) / 1000,
    endTs: Date.UTC(2026, 4, 31, 23, 59, 59) / 1000,
  },
  {
    id: 'multipolar_2026',
    label: '2026 H2 Live Multi-Polar Macro Regime',
    period: 'Jun 2026 – Present',
    description: 'Recent live market structure across FX, Indices, Metals & Crude.',
    startTs: Date.UTC(2026, 5, 1, 0, 0, 0) / 1000,
    endTs: Number.MAX_SAFE_INTEGER,
  },
];

export function getCycleForTimestamp(tsSec: number): MarketCycleId {
  for (const c of MARKET_CYCLES) {
    if (tsSec >= c.startTs && tsSec <= c.endTs) return c.id;
  }
  return 'multipolar_2026';
}

export function getEffectiveSpread(
  symbol: InstrumentSymbol,
  commissionTier: 'standard' | 'zero'
): number {
  const spec = INSTRUMENT_SPECS[symbol];
  return commissionTier === 'zero' ? spec.zeroSpread : spec.standardSpread;
}

export function getEffectiveCommissionPerLot(
  symbol: InstrumentSymbol,
  commissionTier: 'standard' | 'zero'
): number {
  const spec = INSTRUMENT_SPECS[symbol];
  return commissionTier === 'zero'
    ? spec.commissionZeroPerLot
    : spec.commissionStandardPerLot;
}

export interface ParsedRealMarketData {
  meta: RealMarketDatasetMeta;
  barsBySymbol: Record<InstrumentSymbol, TickBar[]>;
  timelineTimestamps: number[];
  barLookup: Record<InstrumentSymbol, Map<number, TickBar>>;
}

/**
 * Parses compact real Yahoo Finance 1H OHLCV arrays `[t, o, h, l, c, v]`
 * across all 13 FundingPips CFDs into aligned TickBars enriched with causal ATR14,
 * hour-of-day RVOL, FundingPips 00:00 UTC+3 day tags, and rollover spread widening.
 */
export function buildRealMarketDataset(
  feed: CompactMarketFeed,
  commissionTier: 'standard' | 'zero' = 'zero',
  overrideTimeframe?: CandleTimeframe
): ParsedRealMarketData {
  const barsBySymbol = {} as Record<InstrumentSymbol, TickBar[]>;
  const barLookup = {} as Record<InstrumentSymbol, Map<number, TickBar>>;
  const tsSet = new Set<number>();
  let totalSymbolBars = 0;
  const activeTimeframe = overrideTimeframe ?? feed.timeframe ?? '1h';

  for (const sym of ALL_INSTRUMENT_SYMBOLS) {
    const rawRows = feed.symbols[sym] ?? [];
    const baseSpread = getEffectiveSpread(sym, commissionTier);
    const spec = INSTRUMENT_SPECS[sym];
    const hourRangeHist: number[][] = Array.from({ length: 24 }, () => []);
    const hourVolHist: number[][] = Array.from({ length: 24 }, () => []);

    const parsed: TickBar[] = [];
    const map = new Map<number, TickBar>();
    const trList: number[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const [t, open, high, low, close, volume] = rawRows[i];
      const d = new Date(t * 1000);
      const utcHour = d.getUTCHours();
      const utcMinute = d.getUTCMinutes();
      // FundingPips platform midnight is 00:00 UTC+3
      const fpDay = new Date((t + 3 * 3600) * 1000).toISOString().slice(0, 10);
      const timestamp = `${d.toISOString().slice(0, 10)} ${String(utcHour).padStart(2, '0')}:${String(utcMinute).padStart(2, '0')}`;

      const prevClose = i > 0 ? rawRows[i - 1][4] : open;
      const tr = Math.max(
        high - low,
        Math.abs(high - prevClose),
        Math.abs(low - prevClose)
      );
      trList.push(tr);

      let trSum = 0;
      let trCnt = 0;
      for (let k = Math.max(0, i - 13); k <= i; k++) {
        trSum += trList[k];
        trCnt++;
      }
      const atr14 = Math.max(spec.pipSize * 2, trSum / Math.max(1, trCnt));

      const metric = volume > 0 ? volume : tr;
      const hist = volume > 0 ? hourVolHist[utcHour] : hourRangeHist[utcHour];
      let avgHist = metric;
      if (hist.length >= 5) {
        const startH = Math.max(0, hist.length - 20);
        let hSum = 0;
        for (let k = startH; k < hist.length; k++) hSum += hist[k];
        avgHist = hSum / (hist.length - startH);
      }
      const rvol = avgHist > 0 ? metric / avgHist : 1.0;

      hourRangeHist[utcHour].push(tr);
      if (volume > 0) hourVolHist[utcHour].push(volume);

      const isMacroNews =
        (utcHour === 12 || utcHour === 13 || utcHour === 18) && tr > atr14 * 2.1;
      const isRollover = utcHour === 21 || utcHour === 22;
      const spreadMult = isMacroNews ? 2.2 : isRollover ? 1.85 : 1.0;

      const bar: TickBar = {
        barIndex: i,
        timestampSec: t,
        utcHour,
        utcMinute,
        timeframe: activeTimeframe,
        fpDay,
        timestamp,
        cycleId: getCycleForTimestamp(t),
        open,
        high,
        low,
        close,
        volume,
        spread: baseSpread * spreadMult,
        rvol,
        atr14,
        isMacroNews,
      };

      parsed.push(bar);
      map.set(t, bar);
      tsSet.add(t);
    }

    barsBySymbol[sym] = parsed;
    barLookup[sym] = map;
    totalSymbolBars += parsed.length;
  }

  const timelineTimestamps = Array.from(tsSet).sort((a, b) => a - b);
  const startDate =
    timelineTimestamps.length > 0
      ? new Date(timelineTimestamps[0] * 1000).toISOString().slice(0, 10)
      : '2024-07-17';
  const endDate =
    timelineTimestamps.length > 0
      ? new Date(timelineTimestamps[timelineTimestamps.length - 1] * 1000)
          .toISOString()
          .slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  const totalTimelineBars = timelineTimestamps.length;
  const barsPerHour =
    activeTimeframe === '1m' ? 60 : activeTimeframe === '5m' ? 12 : activeTimeframe === '15m' ? 4 : 1;
  const totalTimelineHours = Math.max(1, Math.round(totalTimelineBars / barsPerHour));

  return {
    meta: {
      source: feed.source,
      fetchedAt: feed.fetchedAt,
      startDate,
      endDate,
      timeframe: activeTimeframe,
      totalTimelineHours,
      totalTimelineBars,
      totalSymbolBars,
      isFundingPipsDirect:
        Boolean(feed.source && feed.source.toLowerCase().includes('fundingpips')),
    },
    barsBySymbol,
    timelineTimestamps,
    barLookup,
  };
}
