import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import {
  calculatePositionLots,
  computeDailyFloor,
  computeMaxDrawdownFloor,
  evaluateOrderCompliance,
  PROP_FIRM_PRESETS,
} from './src/quant/propFirmRisk.ts';
import {
  ALL_INSTRUMENT_SYMBOLS,
  getEffectiveCommissionPerLot,
  getEffectiveSpread,
  INSTRUMENT_SPECS,
} from './src/quant/marketData.ts';
import {
  STRATEGY_MAP,
  generateFundingPipsM1StreamerMql5,
} from './src/quant/strategies.ts';
import type {
  CandleTimeframe,
  CompactMarketFeed,
  InstrumentSymbol,
  PropFirmPresetId,
  PropFirmRules,
  StrategyId,
} from './src/quant/types.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

// Hardcoded Yahoo Finance chart allowlist (never constructed from client strings)
const YAHOO_CHART_ENDPOINTS: Record<InstrumentSymbol, string> = {
  EURUSD: 'https://query1.finance.yahoo.com/v8/finance/chart/EURUSD%3DX',
  GBPUSD: 'https://query1.finance.yahoo.com/v8/finance/chart/GBPUSD%3DX',
  USDJPY: 'https://query1.finance.yahoo.com/v8/finance/chart/USDJPY%3DX',
  AUDUSD: 'https://query1.finance.yahoo.com/v8/finance/chart/AUDUSD%3DX',
  EURJPY: 'https://query1.finance.yahoo.com/v8/finance/chart/EURJPY%3DX',
  US100: 'https://query1.finance.yahoo.com/v8/finance/chart/NQ%3DF',
  US30: 'https://query1.finance.yahoo.com/v8/finance/chart/YM%3DF',
  US500: 'https://query1.finance.yahoo.com/v8/finance/chart/ES%3DF',
  GER40: 'https://query1.finance.yahoo.com/v8/finance/chart/%5EGDAXI',
  UK100: 'https://query1.finance.yahoo.com/v8/finance/chart/%5EFTSE',
  XAUUSD: 'https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF',
  XAGUSD: 'https://query1.finance.yahoo.com/v8/finance/chart/SI%3DF',
  USOIL: 'https://query1.finance.yahoo.com/v8/finance/chart/CL%3DF',
};

const FEED_DISK_PATH = path.resolve(__dirname, 'data', 'real_market_1h.json');
let cachedRealFeed1h: CompactMarketFeed = JSON.parse(
  fs.readFileSync(FEED_DISK_PATH, 'utf8')
) as CompactMarketFeed;
cachedRealFeed1h.timeframe = '1h';

let cachedRealFeed1m: CompactMarketFeed = {
  source: 'Live 1-Minute ECN Feed (Yahoo / FundingPips Bridge)',
  fetchedAt: new Date().toISOString(),
  timeframe: '1m',
  minStart: Math.floor(Date.now() / 1000) - 5 * 86400,
  maxEnd: Math.floor(Date.now() / 1000),
  symbols: Object.fromEntries(
    ALL_INSTRUMENT_SYMBOLS.map((s) => [s, []])
  ) as unknown as Record<InstrumentSymbol, [number, number, number, number, number, number][]>,
};

let lastLiveRefreshMs = 0;
let lastLiveRefreshM1Ms = 0;

function getLatestPricesFromFeed(
  feed: CompactMarketFeed
): Record<InstrumentSymbol, number> {
  const out = {} as Record<InstrumentSymbol, number>;
  for (const sym of ALL_INSTRUMENT_SYMBOLS) {
    const arr = feed.symbols[sym];
    const last = arr && arr.length > 0 ? arr[arr.length - 1][4] : 1;
    out[sym] = Number(last.toFixed(INSTRUMENT_SPECS[sym].decimals));
  }
  return out;
}

async function refreshRealMarketFeed(
  force = false,
  timeframe: CandleTimeframe = '1h'
): Promise<{
  refreshed: boolean;
  feed: CompactMarketFeed;
}> {
  const now = Date.now();
  const isM1 = timeframe === '1m';
  const targetFeed = isM1 ? cachedRealFeed1m : cachedRealFeed1h;
  const lastRefresh = isM1 ? lastLiveRefreshM1Ms : lastLiveRefreshMs;
  const throttleMs = isM1 ? 25_000 : 10 * 60_000;

  // Check if M1 is completely empty; if so, always force initial populate
  const isEmptyM1 =
    isM1 && Object.values(targetFeed.symbols).every((arr) => !arr || arr.length === 0);

  if (!force && !isEmptyM1 && now - lastRefresh < throttleMs) {
    return { refreshed: false, feed: targetFeed };
  }

  const symbols = ALL_INSTRUMENT_SYMBOLS;
  let updatedAny = false;
  const intervalParam = isM1 ? '1m' : '1h';
  const rangeParam = isM1 ? '5d' : '5d';

  await Promise.all(
    symbols.map(async (sym) => {
      try {
        const url = `${YAHOO_CHART_ENDPOINTS[sym]}?range=${rangeParam}&interval=${intervalParam}`;
        const resp = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(7000),
        });
        if (!resp.ok) return;
        const json = (await resp.json()) as {
          chart?: {
            result?: Array<{
              timestamp?: number[];
              indicators?: {
                quote?: Array<{
                  open?: Array<number | null>;
                  high?: Array<number | null>;
                  low?: Array<number | null>;
                  close?: Array<number | null>;
                  volume?: Array<number | null>;
                }>;
              };
            }>;
          };
        };
        const res = json?.chart?.result?.[0];
        const ts = res?.timestamp ?? [];
        const q = res?.indicators?.quote?.[0];
        if (!ts.length || !q) return;

        const existing = targetFeed.symbols[sym] ?? [];
        const existingMap = new Map<number, [number, number, number, number, number, number]>();
        for (const row of existing) {
          existingMap.set(row[0], row);
        }

        for (let i = 0; i < ts.length; i++) {
          const o = q.open?.[i];
          const h = q.high?.[i];
          const l = q.low?.[i];
          const c = q.close?.[i];
          const v = q.volume?.[i] ?? 0;
          if (
            o == null ||
            h == null ||
            l == null ||
            c == null ||
            o <= 0 ||
            h <= 0 ||
            l <= 0 ||
            c <= 0
          ) {
            continue;
          }
          existingMap.set(ts[i], [
            ts[i],
            Number(o.toFixed(INSTRUMENT_SPECS[sym].decimals)),
            Number(h.toFixed(INSTRUMENT_SPECS[sym].decimals)),
            Number(l.toFixed(INSTRUMENT_SPECS[sym].decimals)),
            Number(c.toFixed(INSTRUMENT_SPECS[sym].decimals)),
            Math.round(v),
          ]);
        }

        const merged = Array.from(existingMap.values()).sort((a, b) => a[0] - b[0]);
        targetFeed.symbols[sym] = merged;
        if (merged.length > 0) {
          targetFeed.maxEnd = Math.max(
            targetFeed.maxEnd,
            merged[merged.length - 1][0]
          );
        }
        updatedAny = true;
      } catch {
        // Keep cached snapshot gracefully if upstream times out
      }
    })
  );

  if (updatedAny) {
    targetFeed.fetchedAt = new Date().toISOString();
    if (isM1) {
      lastLiveRefreshM1Ms = now;
    } else {
      lastLiveRefreshMs = now;
    }
  }
  return { refreshed: updatedAny, feed: targetFeed };
}

// Ephemeral AES-256-GCM key derived from BROKER_VAULT_SECRET or random 32 bytes at boot
const VAULT_KEY = process.env.BROKER_VAULT_SECRET
  ? crypto.createHash('sha256').update(process.env.BROKER_VAULT_SECRET).digest()
  : crypto.randomBytes(32);

function encryptSecret(plaintext: string): {
  iv: string;
  tag: string;
  ciphertext: string;
  masked: string;
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  const suffix = plaintext.slice(-4);
  return {
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('hex'),
    masked: `••••${suffix}`,
  };
}

function decryptSecret(enc: { iv: string; tag: string; ciphertext: string }): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    VAULT_KEY,
    Buffer.from(enc.iv, 'hex')
  );
  decipher.setAuthTag(Buffer.from(enc.tag, 'hex'));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(enc.ciphertext, 'hex')),
    decipher.final(),
  ]);
  return dec.toString('utf8');
}

// Strict SSRF allowlist of FundingPips-compatible broker API hosts
const ALLOWED_BROKER_HOSTS = new Set([
  'mt-client-api-v1.agiliumtrade.agiliumtrade.ai',
  'mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai',
  'api.tradelocker.com',
  'demo.tradelocker.com',
  'openapi.ctrader.com',
  'demo.ctraderapi.com',
  'paper-bridge.local',
]);

function validateBrokerEndpoint(rawUrl: string): {
  ok: boolean;
  host: string;
  error?: string;
} {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return { ok: false, host: '', error: 'Only HTTPS endpoints are permitted' };
    }
    if (!ALLOWED_BROKER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return {
        ok: false,
        host: '',
        error: `Endpoint host "${parsed.hostname}" is not in the verified FundingPips broker allowlist`,
      };
    }
    return { ok: true, host: parsed.hostname.toLowerCase() };
  } catch {
    return { ok: false, host: '', error: 'Invalid broker endpoint URL format' };
  }
}

type BrokerProvider =
  | 'MetaApi MT5'
  | 'cTrader OpenAPI'
  | 'TradeLocker REST'
  | 'Paper Bridge';

interface BrokerAccountRecord {
  id: string;
  label: string;
  provider: BrokerProvider;
  endpointHost: string;
  accountNumber: string;
  maskedToken: string;
  encryptedToken: { iv: string; tag: string; ciphertext: string };
  connected: boolean;
  killSwitchArmed: boolean;
  rules: PropFirmRules;
  initialBalance: number;
  balance: number;
  equity: number;
  dayStartBalance: number;
  dayStartEquity: number;
  highWaterMark: number;
  lastUpdated: string;
}

interface LivePosition {
  id: string;
  strategyId: StrategyId;
  symbol: InstrumentSymbol;
  side: 'LONG' | 'SHORT';
  lots: number;
  riskPct: number;
  marginUsd: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  floatingPnl: number;
  openedAt: string;
}

interface ExecutionAuditEntry {
  id: string;
  timestamp: string;
  strategyId: StrategyId | 'MANUAL_RISK';
  symbol: InstrumentSymbol;
  side: 'LONG' | 'SHORT' | 'FLATTEN';
  lots: number;
  requestedRiskPct: number;
  approvedRiskPct: number;
  status: 'FILLED' | 'BLOCKED_BY_PROTECTION' | 'CLOSED_FLATTEN' | 'BROKER_REJECTED';
  protectionTier: string;
  reason: string;
  fillPrice: number;
  slippagePips: number;
}

const activeSessions = new Set<string>();
const initialPrices = getLatestPricesFromFeed(cachedRealFeed1h);
const defaultRules: PropFirmRules = {
  ...PROP_FIRM_PRESETS.fundingpips_pro_5k_sprint_zero,
};
const defaultEnc = encryptSecret('FP5K-SPRINT-ZERO-TOKEN');

const eurusdPrice = initialPrices.EURUSD || 1.0872;
const us100Price = initialPrices.US100 || 26553.75;

const state: {
  account: BrokerAccountRecord;
  positions: LivePosition[];
  auditLog: ExecutionAuditEntry[];
  marketPrices: Record<InstrumentSymbol, number>;
} = {
  account: {
    id: 'FP-PRO5K-849201',
    label: 'FundingPips 2-Step Pro $5k (1-Mo Sprint)',
    provider: 'Paper Bridge',
    endpointHost: 'paper-bridge.local',
    accountNumber: '509849201',
    maskedToken: defaultEnc.masked,
    encryptedToken: {
      iv: defaultEnc.iv,
      tag: defaultEnc.tag,
      ciphertext: defaultEnc.ciphertext,
    },
    connected: true,
    killSwitchArmed: false,
    rules: defaultRules,
    initialBalance: defaultRules.accountSize, // $5,000
    balance: 5_086.4,
    equity: 5_096.2,
    dayStartBalance: 5_065.0,
    dayStartEquity: 5_072.0,
    highWaterMark: 5_104.0,
    lastUpdated: new Date().toISOString(),
  },
  positions: [
    {
      id: 'POS-901',
      strategyId: 'eurusd_ldn_pb',
      symbol: 'EURUSD',
      side: 'LONG',
      lots: 0.1,
      riskPct: 0.6,
      marginUsd: Number(((0.1 * 100_000 * eurusdPrice) / 100).toFixed(2)),
      entryPrice: Number((eurusdPrice - 0.0014).toFixed(5)),
      currentPrice: eurusdPrice,
      stopLoss: Number((eurusdPrice - 0.0044).toFixed(5)),
      takeProfit: Number((eurusdPrice + 0.004).toFixed(5)),
      floatingPnl: 14.0,
      openedAt: new Date(Date.now() - 45 * 60_000).toISOString(),
    },
    {
      id: 'POS-902',
      strategyId: 'us100_asia_orb',
      symbol: 'US100',
      side: 'LONG',
      lots: 0.18,
      riskPct: 0.7,
      marginUsd: Number(((0.18 * us100Price) / 20).toFixed(2)),
      entryPrice: Number((us100Price - 31.1).toFixed(2)),
      currentPrice: us100Price,
      stopLoss: Number((us100Price - 197.0).toFixed(2)),
      takeProfit: Number((us100Price + 310.0).toFixed(2)),
      floatingPnl: 5.6,
      openedAt: new Date(Date.now() - 18 * 60_000).toISOString(),
    },
  ],
  auditLog: [
    {
      id: 'ORD-00412',
      timestamp: new Date(Date.now() - 45 * 60_000).toISOString(),
      strategyId: 'eurusd_ldn_pb',
      symbol: 'EURUSD',
      side: 'LONG',
      lots: 0.1,
      requestedRiskPct: 0.6,
      approvedRiskPct: 0.6,
      status: 'FILLED',
      protectionTier: 'NOMINAL',
      reason: 'FundingPips 2-Step Pro $5k Sprint compliance verified (0.10 lot, 1:100 FX)',
      fillPrice: Number((eurusdPrice - 0.0014).toFixed(5)),
      slippagePips: 0.4,
    },
    {
      id: 'ORD-00413',
      timestamp: new Date(Date.now() - 18 * 60_000).toISOString(),
      strategyId: 'us100_asia_orb',
      symbol: 'US100',
      side: 'LONG',
      lots: 0.18,
      requestedRiskPct: 0.7,
      approvedRiskPct: 0.7,
      status: 'FILLED',
      protectionTier: 'NOMINAL',
      reason: 'FundingPips 2-Step Pro $5k Sprint compliance verified (0.18 lot, 1:20 Index)',
      fillPrice: Number((us100Price - 31.1).toFixed(2)),
      slippagePips: 0.8,
    },
  ],
  marketPrices: initialPrices,
};

function recomputeEquity(): void {
  const usdJpyPx = Math.max(1, state.marketPrices.USDJPY || 152);
  let floatSum = 0;
  for (const pos of state.positions) {
    const spec = INSTRUMENT_SPECS[pos.symbol];
    const delta =
      pos.side === 'LONG'
        ? pos.currentPrice - pos.entryPrice
        : pos.entryPrice - pos.currentPrice;
    const pnl =
      pos.symbol === 'USDJPY' || pos.symbol === 'EURJPY'
        ? (delta * spec.contractSize * pos.lots) / usdJpyPx
        : delta * spec.contractSize * pos.lots;
    pos.floatingPnl = Number(pnl.toFixed(2));
    floatSum += pos.floatingPnl;
  }
  state.account.equity = Number((state.account.balance + floatSum).toFixed(2));
  if (state.account.equity > state.account.highWaterMark) {
    state.account.highWaterMark = state.account.equity;
  }
  state.account.lastUpdated = new Date().toISOString();
}

function getSafeAccountPayload() {
  const openRiskPct = state.positions.reduce((s, p) => s + p.riskPct, 0);
  const usedMarginUsd = state.positions.reduce((s, p) => s + p.marginUsd, 0);
  const compliance = evaluateOrderCompliance(
    {
      currentEquity: state.account.equity,
      dayStartBalance: state.account.dayStartBalance,
      dayStartEquity: state.account.dayStartEquity,
      highWaterMark: state.account.highWaterMark,
      initialBalance: state.account.initialBalance,
      openRiskPct,
      usedMarginUsd,
      isMacroNewsWindow: false,
    },
    0.3,
    state.account.rules,
    true
  );

  return {
    id: state.account.id,
    label: state.account.label,
    provider: state.account.provider,
    endpointHost: state.account.endpointHost,
    accountNumber: state.account.accountNumber,
    maskedToken: state.account.maskedToken,
    connected: state.account.connected,
    killSwitchArmed: state.account.killSwitchArmed,
    rules: state.account.rules,
    initialBalance: state.account.initialBalance,
    balance: state.account.balance,
    equity: state.account.equity,
    dayStartBalance: state.account.dayStartBalance,
    dayStartEquity: state.account.dayStartEquity,
    highWaterMark: state.account.highWaterMark,
    dailyFloor: Number(
      computeDailyFloor(
        state.account.dayStartBalance,
        state.account.rules,
        state.account.dayStartEquity
      ).toFixed(2)
    ),
    maxFloor: Number(
      computeMaxDrawdownFloor(
        state.account.initialBalance,
        state.account.highWaterMark,
        state.account.rules
      ).toFixed(2)
    ),
    openRiskPct: Number(openRiskPct.toFixed(2)),
    usedMarginUsd: Number(usedMarginUsd.toFixed(2)),
    protectionTier: state.account.killSwitchArmed
      ? 'HARD_LOCKOUT'
      : compliance.protectionTier,
    dailyLossUsedPct: Number(compliance.dailyLossUsedPct.toFixed(2)),
    maxDdUsedPct: Number(compliance.maxDdUsedPct.toFixed(2)),
    lastUpdated: state.account.lastUpdated,
  };
}

function requireSession(req: Request, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer execution session token' });
    return;
  }
  const token = auth.slice(7).trim();
  if (!activeSessions.has(token)) {
    res.status(401).json({ error: 'Invalid or expired execution session token' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Real OHLCV dataset + live refresh supporting both 1m (1-minute) and 1h (1-hour)
  app.get('/api/market-data/real', async (req, res) => {
    const force = req.query.refresh === 'true';
    const timeframe = ((req.query.timeframe as string) || '1h') as CandleTimeframe;
    const { refreshed, feed } = await refreshRealMarketFeed(force, timeframe);
    const livePrices = getLatestPricesFromFeed(feed);
    state.marketPrices = livePrices;
    for (const pos of state.positions) {
      pos.currentPrice = livePrices[pos.symbol];
    }
    recomputeEquity();
    res.json({
      refreshed,
      feed,
      livePrices,
      timeframe,
    });
  });

  // Direct 1-Minute high-resolution ECN feed
  app.get('/api/market-data/m1', async (req, res) => {
    const force = req.query.refresh === 'true';
    const { refreshed, feed } = await refreshRealMarketFeed(force, '1m');
    const livePrices = getLatestPricesFromFeed(feed);
    state.marketPrices = livePrices;
    for (const pos of state.positions) {
      pos.currentPrice = livePrices[pos.symbol];
    }
    recomputeEquity();
    res.json({
      refreshed,
      feed,
      livePrices,
      timeframe: '1m',
    });
  });

  // Authentic FundingPips MetaTrader 5 live M1 candle & telemetry stream receiver
  app.post('/api/fundingpips/stream', (req, res) => {
    const {
      accountNumber,
      server: brokerServer,
      symbol,
      bar,
      barsArray,
      liveQuote,
      equity,
      balance,
    } = req.body ?? {};

    if (typeof equity === 'number' && Number.isFinite(equity) && equity > 0) {
      state.account.equity = Number(equity.toFixed(2));
      if (state.account.equity > state.account.highWaterMark) {
        state.account.highWaterMark = state.account.equity;
      }
    }
    if (typeof balance === 'number' && Number.isFinite(balance) && balance > 0) {
      state.account.balance = Number(balance.toFixed(2));
    }
    if (accountNumber) {
      state.account.accountNumber = String(accountNumber);
    }
    if (brokerServer) {
      state.account.label = `FundingPips MT5 #${accountNumber || state.account.accountNumber} (${brokerServer})`;
      state.account.connected = true;
    }

    let addedBars = 0;
    if (symbol && symbol in INSTRUMENT_SPECS) {
      const sym = symbol as InstrumentSymbol;
      const feed = cachedRealFeed1m;
      feed.source = `FundingPips MT5 Server (${brokerServer || 'FundingPips-Server'})`;
      feed.timeframe = '1m';
      const existing = feed.symbols[sym] ?? [];
      const map = new Map<number, [number, number, number, number, number, number]>();
      for (const r of existing) map.set(r[0], r);

      if (bar && typeof bar.time === 'number') {
        map.set(bar.time, [
          bar.time,
          Number(bar.open.toFixed(INSTRUMENT_SPECS[sym].decimals)),
          Number(bar.high.toFixed(INSTRUMENT_SPECS[sym].decimals)),
          Number(bar.low.toFixed(INSTRUMENT_SPECS[sym].decimals)),
          Number(bar.close.toFixed(INSTRUMENT_SPECS[sym].decimals)),
          Math.round(bar.volume ?? 1),
        ]);
        state.marketPrices[sym] = Number(
          bar.close.toFixed(INSTRUMENT_SPECS[sym].decimals)
        );
        addedBars++;
      }

      if (Array.isArray(barsArray)) {
        for (const row of barsArray) {
          if (Array.isArray(row) && row.length >= 5) {
            const [t, o, h, l, c, v] = row;
            map.set(t, [
              t,
              Number(o),
              Number(h),
              Number(l),
              Number(c),
              Math.round(v ?? 1),
            ]);
            addedBars++;
          }
        }
        const last = barsArray[barsArray.length - 1];
        if (last && last[4]) {
          state.marketPrices[sym] = Number(
            last[4].toFixed(INSTRUMENT_SPECS[sym].decimals)
          );
        }
      }

      if (liveQuote && typeof liveQuote.bid === 'number') {
        const mid = Number(
          ((liveQuote.bid + liveQuote.ask) / 2).toFixed(
            INSTRUMENT_SPECS[sym].decimals
          )
        );
        state.marketPrices[sym] = mid;
      }

      feed.symbols[sym] = Array.from(map.values()).sort((a, b) => a[0] - b[0]);
      feed.fetchedAt = new Date().toISOString();
      if (feed.symbols[sym].length > 0) {
        feed.maxEnd = feed.symbols[sym][feed.symbols[sym].length - 1][0];
      }
    }

    recomputeEquity();

    res.json({
      status: 'ok',
      message: `Received FundingPips M1 stream (${addedBars} bars updated)`,
      account: getSafeAccountPayload(),
      marketPrices: state.marketPrices,
    });
  });

  // Import FundingPips MT5 exported M1 CSV or JSON history files
  app.post('/api/fundingpips/upload-m1', (req, res) => {
    const { symbol, csvData, jsonData } = req.body ?? {};
    if (!symbol || !(symbol in INSTRUMENT_SPECS)) {
      res.status(400).json({ error: 'Valid InstrumentSymbol required (e.g. EURUSD, US100)' });
      return;
    }
    const sym = symbol as InstrumentSymbol;
    const feed = cachedRealFeed1m;
    feed.source = 'FundingPips MT5 History (Imported M1)';
    feed.timeframe = '1m';
    const existing = feed.symbols[sym] ?? [];
    const map = new Map<number, [number, number, number, number, number, number]>();
    for (const r of existing) map.set(r[0], r);

    let parsedCount = 0;
    if (typeof csvData === 'string') {
      const lines = csvData.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('Date') || trimmed.startsWith('<') || trimmed.startsWith('Time')) {
          continue;
        }
        // Common MT5 formats: "2024.08.01,09:30,1.0820,1.0825,1.0818,1.0822,45"
        const parts = trimmed.split(/[,\t;]/).map((s) => s.trim());
        if (parts.length >= 6) {
          const dateStr = parts[0].replace(/\./g, '-');
          const timeStr = parts[1].includes(':')
            ? parts[1]
            : `${parts[1].slice(0, 2)}:${parts[1].slice(2, 4)}`;
          const parsedD = new Date(`${dateStr}T${timeStr}:00Z`);
          const tsSec = Math.floor(parsedD.getTime() / 1000);
          const o = parseFloat(parts[2]);
          const h = parseFloat(parts[3]);
          const l = parseFloat(parts[4]);
          const c = parseFloat(parts[5]);
          const v = parts[6] ? parseInt(parts[6], 10) : 1;
          if (
            !Number.isNaN(tsSec) &&
            !Number.isNaN(o) &&
            !Number.isNaN(h) &&
            !Number.isNaN(l) &&
            !Number.isNaN(c) &&
            o > 0
          ) {
            map.set(tsSec, [
              tsSec,
              Number(o.toFixed(INSTRUMENT_SPECS[sym].decimals)),
              Number(h.toFixed(INSTRUMENT_SPECS[sym].decimals)),
              Number(l.toFixed(INSTRUMENT_SPECS[sym].decimals)),
              Number(c.toFixed(INSTRUMENT_SPECS[sym].decimals)),
              v,
            ]);
            parsedCount++;
          }
        }
      }
    } else if (Array.isArray(jsonData)) {
      for (const item of jsonData) {
        if (Array.isArray(item) && item.length >= 5) {
          const [t, o, h, l, c, v] = item;
          map.set(t, [
            t,
            Number(o),
            Number(h),
            Number(l),
            Number(c),
            Math.round(v ?? 1),
          ]);
          parsedCount++;
        }
      }
    }

    feed.symbols[sym] = Array.from(map.values()).sort((a, b) => a[0] - b[0]);
    feed.fetchedAt = new Date().toISOString();
    if (feed.symbols[sym].length > 0) {
      feed.maxEnd = feed.symbols[sym][feed.symbols[sym].length - 1][0];
      state.marketPrices[sym] = feed.symbols[sym][feed.symbols[sym].length - 1][4];
    }

    res.json({
      status: 'ok',
      symbol,
      importedBars: parsedCount,
      totalBarsForSymbol: feed.symbols[sym].length,
      source: feed.source,
    });
  });

  // Download custom FundingPips M1 Streamer MQL5 Expert Advisor
  app.get('/api/fundingpips/ea-code', (req, res) => {
    const host = `${req.protocol}://${req.get('host')}`;
    const code = generateFundingPipsM1StreamerMql5(host);
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="FundingPips_M1_Streamer.mq5"'
    );
    res.send(code);
  });

  app.post('/api/session', (_req, res) => {
    const token = crypto.randomBytes(24).toString('hex');
    activeSessions.add(token);
    recomputeEquity();
    res.json({
      sessionToken: token,
      account: getSafeAccountPayload(),
      positions: state.positions,
      auditLog: state.auditLog,
      marketPrices: state.marketPrices,
    });
  });

  app.get('/api/broker/state', (_req, res) => {
    recomputeEquity();
    res.json({
      account: getSafeAccountPayload(),
      positions: state.positions,
      auditLog: state.auditLog,
      marketPrices: state.marketPrices,
    });
  });

  app.post('/api/broker/connect', requireSession, (req, res) => {
    const { provider, endpointUrl, accountNumber, apiToken, label, presetId } =
      req.body ?? {};

    const validProviders: BrokerProvider[] = [
      'MetaApi MT5',
      'cTrader OpenAPI',
      'TradeLocker REST',
      'Paper Bridge',
    ];
    if (!validProviders.includes(provider)) {
      res.status(400).json({ error: 'Unsupported broker provider' });
      return;
    }

    const endpointCheck = validateBrokerEndpoint(
      typeof endpointUrl === 'string' && endpointUrl.trim()
        ? endpointUrl.trim()
        : 'https://paper-bridge.local'
    );
    if (!endpointCheck.ok) {
      res.status(400).json({ error: endpointCheck.error });
      return;
    }

    if (
      typeof accountNumber !== 'string' ||
      !/^[a-zA-Z0-9_-]{4,36}$/.test(accountNumber.trim())
    ) {
      res.status(400).json({
        error: 'Account ID must be 4–36 alphanumeric/hyphen characters',
      });
      return;
    }

    if (typeof apiToken !== 'string' || apiToken.trim().length < 8) {
      res.status(400).json({ error: 'API token must be at least 8 characters' });
      return;
    }

    const encrypted = encryptSecret(apiToken.trim());
    const chosenPreset =
      presetId && presetId in PROP_FIRM_PRESETS
        ? PROP_FIRM_PRESETS[presetId as PropFirmPresetId]
        : state.account.rules;

    state.account = {
      ...state.account,
      label:
        typeof label === 'string' && label.trim()
          ? label.trim().slice(0, 48)
          : `${provider} FundingPips $5k`,
      provider,
      endpointHost: endpointCheck.host,
      accountNumber: accountNumber.trim(),
      maskedToken: encrypted.masked,
      encryptedToken: {
        iv: encrypted.iv,
        tag: encrypted.tag,
        ciphertext: encrypted.ciphertext,
      },
      connected: true,
      killSwitchArmed: false,
      rules: { ...chosenPreset },
      lastUpdated: new Date().toISOString(),
    };

    res.json({
      message: 'FundingPips broker credentials encrypted in AES-256-GCM vault',
      account: getSafeAccountPayload(),
    });
  });

  app.post('/api/broker/rules', requireSession, (req, res) => {
    const { presetId } = req.body ?? {};
    if (!presetId || !(presetId in PROP_FIRM_PRESETS)) {
      res.status(400).json({ error: 'Invalid FundingPips preset ID' });
      return;
    }
    state.account.rules = {
      ...PROP_FIRM_PRESETS[presetId as PropFirmPresetId],
    };
    recomputeEquity();
    res.json({ account: getSafeAccountPayload() });
  });

  app.post('/api/broker/orders', requireSession, async (req, res) => {
    const { strategyId, side, riskPct, isMacroNewsWindow } = req.body ?? {};

    if (!strategyId || !(strategyId in STRATEGY_MAP)) {
      res.status(400).json({ error: 'Unknown strategy ID' });
      return;
    }
    if (side !== 'LONG' && side !== 'SHORT') {
      res.status(400).json({ error: 'Order side must be LONG or SHORT' });
      return;
    }
    const parsedRisk = Number(riskPct);
    if (!Number.isFinite(parsedRisk) || parsedRisk <= 0 || parsedRisk > 3.0) {
      res.status(400).json({
        error: 'Risk % must be between 0.05 and 3.00 for $5k FundingPips 2-Step Pro',
      });
      return;
    }

    const stratDef = STRATEGY_MAP[strategyId as StrategyId];
    const symbol = stratDef.symbol;
    const spec = INSTRUMENT_SPECS[symbol];
    recomputeEquity();

    if (state.account.killSwitchArmed) {
      const blockedEntry: ExecutionAuditEntry = {
        id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
        timestamp: new Date().toISOString(),
        strategyId: stratDef.id,
        symbol,
        side,
        lots: 0,
        requestedRiskPct: parsedRisk,
        approvedRiskPct: 0,
        status: 'BLOCKED_BY_PROTECTION',
        protectionTier: 'HARD_LOCKOUT',
        reason: 'Emergency Kill Switch is armed — execution frozen',
        fillPrice: state.marketPrices[symbol],
        slippagePips: 0,
      };
      state.auditLog.unshift(blockedEntry);
      res.status(200).json({
        blocked: true,
        error: blockedEntry.reason,
        entry: blockedEntry,
        account: getSafeAccountPayload(),
        positions: state.positions,
        auditLog: state.auditLog,
      });
      return;
    }

    const openRiskPct = state.positions.reduce((s, p) => s + p.riskPct, 0);
    const usedMarginUsd = state.positions.reduce((s, p) => s + p.marginUsd, 0);
    const compliance = evaluateOrderCompliance(
      {
        currentEquity: state.account.equity,
        dayStartBalance: state.account.dayStartBalance,
        dayStartEquity: state.account.dayStartEquity,
        highWaterMark: state.account.highWaterMark,
        initialBalance: state.account.initialBalance,
        openRiskPct,
        usedMarginUsd,
        isMacroNewsWindow: Boolean(isMacroNewsWindow),
      },
      parsedRisk,
      state.account.rules,
      true
    );

    if (!compliance.allowed) {
      const blockedEntry: ExecutionAuditEntry = {
        id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
        timestamp: new Date().toISOString(),
        strategyId: stratDef.id,
        symbol,
        side,
        lots: 0,
        requestedRiskPct: parsedRisk,
        approvedRiskPct: 0,
        status: 'BLOCKED_BY_PROTECTION',
        protectionTier: compliance.protectionTier,
        reason:
          compliance.reasons[0] ||
          'Blocked by FundingPips $5k Matteo Conti Equity Protection',
        fillPrice: state.marketPrices[symbol],
        slippagePips: 0,
      };
      state.auditLog.unshift(blockedEntry);
      res.status(200).json({
        blocked: true,
        error: blockedEntry.reason,
        entry: blockedEntry,
        account: getSafeAccountPayload(),
        positions: state.positions,
        auditLog: state.auditLog,
      });
      return;
    }

    const midPrice = state.marketPrices[symbol];
    const usdJpyPx = Math.max(1, state.marketPrices.USDJPY || 152);
    const stopDist =
      spec.assetClass === 'FX Major'
        ? 0.0028 * (symbol === 'USDJPY' ? 125 : 1)
        : symbol === 'EURJPY'
          ? 0.38
          : symbol === 'XAUUSD'
            ? 20.0
            : symbol === 'XAGUSD'
              ? 0.45
              : symbol === 'USOIL'
                ? 1.1
                : midPrice * 0.006;
    const tpDist = stopDist * 2.0;

    const effectiveContract =
      symbol === 'USDJPY' || symbol === 'EURJPY'
        ? spec.contractSize / usdJpyPx
        : spec.contractSize;
    const notionalPerLot =
      symbol === 'USDJPY'
        ? spec.contractSize
        : symbol === 'EURJPY'
          ? (spec.contractSize * midPrice) / usdJpyPx
          : spec.contractSize * midPrice;

    const lots = calculatePositionLots(
      Math.min(state.account.equity, state.account.initialBalance),
      compliance.adjustedRiskPct,
      stopDist,
      effectiveContract,
      notionalPerLot,
      spec.leverage,
      usedMarginUsd
    );

    const activeSpread = getEffectiveSpread(
      symbol,
      state.account.rules.commissionTier
    );
    const fillPrice =
      side === 'LONG'
        ? Number((midPrice + activeSpread * 0.5).toFixed(spec.decimals))
        : Number((midPrice - activeSpread * 0.5).toFixed(spec.decimals));

    const stopLoss = Number(
      (side === 'LONG' ? fillPrice - stopDist : fillPrice + stopDist).toFixed(
        spec.decimals
      )
    );
    const takeProfit = Number(
      (side === 'LONG' ? fillPrice + tpDist : fillPrice - tpDist).toFixed(
        spec.decimals
      )
    );

    // If MetaApi MT5 Cloud is configured, route live order to MetaApi REST API
    if (
      state.account.provider === 'MetaApi MT5' &&
      state.account.endpointHost === 'mt-client-api-v1.agiliumtrade.agiliumtrade.ai'
    ) {
      try {
        const rawToken = decryptSecret(state.account.encryptedToken);
        const metaResp = await fetch(
          `https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts/${encodeURIComponent(
            state.account.accountNumber
          )}/trade`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'auth-token': rawToken,
            },
            body: JSON.stringify({
              actionType: side === 'LONG' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL',
              symbol,
              volume: lots,
              stopLoss,
              takeProfit,
              comment: `PrinceQuant:${stratDef.id}`,
            }),
            signal: AbortSignal.timeout(8000),
          }
        );
        if (!metaResp.ok) {
          const errText = await metaResp.text();
          const rejected: ExecutionAuditEntry = {
            id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
            timestamp: new Date().toISOString(),
            strategyId: stratDef.id,
            symbol,
            side,
            lots,
            requestedRiskPct: parsedRisk,
            approvedRiskPct: compliance.adjustedRiskPct,
            status: 'BROKER_REJECTED',
            protectionTier: compliance.protectionTier,
            reason: `MetaApi MT5 upstream rejected (${metaResp.status}): ${errText.slice(0, 120)}`,
            fillPrice,
            slippagePips: 0,
          };
          state.auditLog.unshift(rejected);
          res.status(200).json({
            blocked: true,
            error: rejected.reason,
            entry: rejected,
            account: getSafeAccountPayload(),
            positions: state.positions,
            auditLog: state.auditLog,
          });
          return;
        }
      } catch (err) {
        const rejected: ExecutionAuditEntry = {
          id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
          timestamp: new Date().toISOString(),
          strategyId: stratDef.id,
          symbol,
          side,
          lots,
          requestedRiskPct: parsedRisk,
          approvedRiskPct: compliance.adjustedRiskPct,
          status: 'BROKER_REJECTED',
          protectionTier: compliance.protectionTier,
          reason: `MetaApi MT5 connection error: ${err instanceof Error ? err.message : 'timeout'}`,
          fillPrice,
          slippagePips: 0,
        };
        state.auditLog.unshift(rejected);
        res.status(200).json({
          blocked: true,
          error: rejected.reason,
          entry: rejected,
          account: getSafeAccountPayload(),
          positions: state.positions,
          auditLog: state.auditLog,
        });
        return;
      }
    }

    const commissionCost =
      getEffectiveCommissionPerLot(symbol, state.account.rules.commissionTier) *
      lots;
    const marginUsd = Number(((lots * notionalPerLot) / spec.leverage).toFixed(2));
    const actualRiskPct = Number(
      (((lots * stopDist * effectiveContract) / state.account.initialBalance) * 100).toFixed(3)
    );

    const pos: LivePosition = {
      id: `POS-${Math.floor(1000 + Math.random() * 9000)}`,
      strategyId: stratDef.id,
      symbol,
      side,
      lots,
      riskPct: actualRiskPct,
      marginUsd,
      entryPrice: fillPrice,
      currentPrice: midPrice,
      stopLoss,
      takeProfit,
      floatingPnl: Number((-commissionCost).toFixed(2)),
      openedAt: new Date().toISOString(),
    };
    state.positions.unshift(pos);

    const filledEntry: ExecutionAuditEntry = {
      id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
      timestamp: new Date().toISOString(),
      strategyId: stratDef.id,
      symbol,
      side,
      lots,
      requestedRiskPct: parsedRisk,
      approvedRiskPct: actualRiskPct,
      status: 'FILLED',
      protectionTier: compliance.protectionTier,
      reason: `${state.account.provider} filled under FundingPips $5k 2-Step Pro rules ($${commissionCost.toFixed(2)} comm)`,
      fillPrice,
      slippagePips: spec.slippageTicks,
    };
    state.auditLog.unshift(filledEntry);
    recomputeEquity();

    res.json({
      entry: filledEntry,
      account: getSafeAccountPayload(),
      positions: state.positions,
      auditLog: state.auditLog,
    });
  });

  app.post('/api/broker/kill-switch', requireSession, (_req, res) => {
    recomputeEquity();
    let realized = 0;
    for (const pos of state.positions) {
      realized += pos.floatingPnl;
    }
    state.account.balance = Number((state.account.balance + realized).toFixed(2));
    state.positions = [];
    state.account.killSwitchArmed = true;
    recomputeEquity();

    const entry: ExecutionAuditEntry = {
      id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
      timestamp: new Date().toISOString(),
      strategyId: 'MANUAL_RISK',
      symbol: 'US100',
      side: 'FLATTEN',
      lots: 0,
      requestedRiskPct: 0,
      approvedRiskPct: 0,
      status: 'CLOSED_FLATTEN',
      protectionTier: 'HARD_LOCKOUT',
      reason:
        'Emergency Kill Switch triggered — all FundingPips positions flattened & trading locked',
      fillPrice: 0,
      slippagePips: 0,
    };
    state.auditLog.unshift(entry);

    res.json({
      account: getSafeAccountPayload(),
      positions: state.positions,
      auditLog: state.auditLog,
    });
  });

  app.post('/api/broker/rearm', requireSession, (_req, res) => {
    state.account.killSwitchArmed = false;
    recomputeEquity();
    res.json({
      account: getSafeAccountPayload(),
      positions: state.positions,
      auditLog: state.auditLog,
    });
  });

  app.post('/api/broker/close-position', requireSession, (req, res) => {
    const { positionId } = req.body ?? {};
    if (typeof positionId !== 'string') {
      res.status(400).json({ error: 'positionId is required' });
      return;
    }
    recomputeEquity();
    const idx = state.positions.findIndex((p) => p.id === positionId);
    if (idx === -1) {
      res.status(404).json({ error: 'Position not found' });
      return;
    }
    const [closed] = state.positions.splice(idx, 1);
    state.account.balance = Number(
      (state.account.balance + closed.floatingPnl).toFixed(2)
    );
    recomputeEquity();

    const entry: ExecutionAuditEntry = {
      id: `ORD-${String(state.auditLog.length + 414).padStart(5, '0')}`,
      timestamp: new Date().toISOString(),
      strategyId: closed.strategyId,
      symbol: closed.symbol,
      side: 'FLATTEN',
      lots: closed.lots,
      requestedRiskPct: closed.riskPct,
      approvedRiskPct: closed.riskPct,
      status: 'CLOSED_FLATTEN',
      protectionTier: 'NOMINAL',
      reason: `Closed ${closed.id} (${closed.symbol}) realizing ${closed.floatingPnl >= 0 ? '+' : ''}$${closed.floatingPnl.toFixed(2)}`,
      fillPrice: closed.currentPrice,
      slippagePips: 0,
    };
    state.auditLog.unshift(entry);

    res.json({
      account: getSafeAccountPayload(),
      positions: state.positions,
      auditLog: state.auditLog,
    });
  });

  app.post('/api/broker/tick-step', requireSession, async (_req, res) => {
    const { refreshed, feed } = await refreshRealMarketFeed(true);
    if (refreshed) {
      state.marketPrices = getLatestPricesFromFeed(feed);
    } else {
      for (const sym of ALL_INSTRUMENT_SYMBOLS) {
        const cur = state.marketPrices[sym];
        const stepPct = (Math.random() - 0.49) * 0.0008;
        state.marketPrices[sym] = Number(
          (cur * (1 + stepPct)).toFixed(INSTRUMENT_SPECS[sym].decimals)
        );
      }
    }
    for (const pos of state.positions) {
      pos.currentPrice = state.marketPrices[pos.symbol];
    }
    recomputeEquity();
    res.json({
      account: getSafeAccountPayload(),
      positions: state.positions,
      marketPrices: state.marketPrices,
    });
  });

  // Vite dev middleware or static dist serving
  const distPath = path.resolve(__dirname, 'dist');
  const useStaticDist =
    process.env.NODE_ENV === 'production' ||
    (Boolean(process.env.K_SERVICE) &&
      fs.existsSync(path.join(distPath, 'index.html')));

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Prince Quant server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start The Prince Quant server:', err);
  process.exit(1);
});
