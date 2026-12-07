import React, { useState } from 'react';
import { INSTRUMENT_SPECS } from '../quant/marketData';
import { PROP_FIRM_PRESETS } from '../quant/propFirmRisk';
import {
  generateMql5ExpertAdvisor,
  STRATEGY_DEFINITIONS,
  STRATEGY_MAP,
} from '../quant/strategies';
import {
  InstrumentSymbol,
  PropFirmPresetId,
  PropFirmRules,
  StrategyId,
} from '../quant/types';

export interface LiveAccountPayload {
  id: string;
  label: string;
  provider: 'MetaApi MT5' | 'cTrader OpenAPI' | 'TradeLocker REST' | 'Paper Bridge';
  endpointHost: string;
  accountNumber: string;
  maskedToken: string;
  connected: boolean;
  killSwitchArmed: boolean;
  rules: PropFirmRules;
  initialBalance: number;
  balance: number;
  equity: number;
  dayStartBalance: number;
  dayStartEquity?: number;
  highWaterMark: number;
  dailyFloor: number;
  maxFloor: number;
  openRiskPct: number;
  usedMarginUsd?: number;
  protectionTier:
    | 'NOMINAL'
    | 'CUSHION_BOOST'
    | 'DELEVERAGED'
    | 'DAILY_HALT'
    | 'CONSISTENCY_LOCK'
    | 'HARD_LOCKOUT';
  dailyLossUsedPct: number;
  maxDdUsedPct: number;
  lastUpdated: string;
}

export interface LivePositionPayload {
  id: string;
  strategyId: StrategyId;
  symbol: InstrumentSymbol;
  side: 'LONG' | 'SHORT';
  lots: number;
  riskPct: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  floatingPnl: number;
  openedAt: string;
}

export interface ExecutionAuditPayload {
  id: string;
  timestamp: string;
  strategyId: StrategyId | 'MANUAL_RISK';
  symbol: InstrumentSymbol;
  side: 'LONG' | 'SHORT' | 'FLATTEN';
  lots: number;
  requestedRiskPct: number;
  approvedRiskPct: number;
  status:
    | 'FILLED'
    | 'BLOCKED_BY_PROTECTION'
    | 'CLOSED_FLATTEN'
    | 'BROKER_REJECTED';
  protectionTier: string;
  reason: string;
  fillPrice: number;
  slippagePips: number;
}

interface ExecutionViewProps {
  sessionToken: string | null;
  account: LiveAccountPayload | null;
  positions: LivePositionPayload[];
  auditLog: ExecutionAuditPayload[];
  activeStrategies: StrategyId[];
  strategyRiskPct: Record<StrategyId, number>;
  isRefreshingFeed: boolean;
  onRefreshLiveQuotes: () => void;
  onRefreshState: (data: {
    account: LiveAccountPayload;
    positions?: LivePositionPayload[];
    auditLog?: ExecutionAuditPayload[];
  }) => void;
}

const PROVIDER_ENDPOINTS: Record<LiveAccountPayload['provider'], string> = {
  'Paper Bridge': 'https://paper-bridge.local',
  'MetaApi MT5': 'https://mt-client-api-v1.agiliumtrade.agiliumtrade.ai',
  'cTrader OpenAPI': 'https://openapi.ctrader.com',
  'TradeLocker REST': 'https://api.tradelocker.com',
};

export const ExecutionView: React.FC<ExecutionViewProps> = ({
  sessionToken,
  account,
  positions,
  auditLog,
  activeStrategies,
  strategyRiskPct,
  isRefreshingFeed,
  onRefreshLiveQuotes,
  onRefreshState,
}) => {
  const [provider, setProvider] = useState<LiveAccountPayload['provider']>(
    account?.provider ?? 'Paper Bridge'
  );
  const [endpointUrl, setEndpointUrl] = useState(
    PROVIDER_ENDPOINTS[account?.provider ?? 'Paper Bridge']
  );
  const [accountNumber, setAccountNumber] = useState(
    account?.accountNumber ?? '509849201'
  );
  const [apiToken, setApiToken] = useState('');
  const [label, setLabel] = useState(
    account?.label ?? 'FundingPips 2-Step Pro $5k Eval'
  );
  const [presetId, setPresetId] = useState<PropFirmPresetId>(
    account?.rules.id ?? 'fundingpips_pro_5k_sprint_zero'
  );
  const [connectMessage, setConnectMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [orderStrategy, setOrderStrategy] = useState<StrategyId>('us100_asia_orb');
  const [orderSide, setOrderSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [orderRiskPct, setOrderRiskPct] = useState<number>(0.65);
  const [isMacroNewsWindow, setIsMacroNewsWindow] = useState<boolean>(false);
  const [orderFeedback, setOrderFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // FundingPips M1 Streamer & Account Gateway states
  const [connectorTab, setConnectorTab] = useState<
    'm1_streamer' | 'metaapi_cloud' | 'csv_import' | 'ecn_live'
  >('m1_streamer');
  const [m1UploadSymbol, setM1UploadSymbol] = useState<InstrumentSymbol>('EURUSD');
  const [m1CsvText, setM1CsvText] = useState('');
  const [m1UploadMessage, setM1UploadMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [downloadingEa, setDownloadingEa] = useState(false);
  const [m1Uploading, setM1Uploading] = useState(false);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${sessionToken ?? ''}`,
  });

  const handleDownloadMq5 = () => {
    const rules = account?.rules ?? PROP_FIRM_PRESETS[presetId];
    const code = generateMql5ExpertAdvisor(
      activeStrategies,
      strategyRiskPct,
      rules
    );
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'PrinceQuant_FundingPips_5k.mq5';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadStreamerMq5 = async () => {
    setDownloadingEa(true);
    try {
      const res = await fetch('/api/fundingpips/ea-code');
      const code = await res.text();
      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'FundingPips_M1_Streamer.mq5';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open('/api/fundingpips/ea-code', '_blank');
    } finally {
      setDownloadingEa(false);
    }
  };

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/fundingpips/stream`
      : 'http://localhost:3000/api/fundingpips/stream';

  const handleCopyWebhook = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2200);
    }
  };

  const handleUploadM1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!m1CsvText.trim()) {
      setM1UploadMessage({
        type: 'err',
        text: 'Please paste MT5 M1 CSV data or choose an exported file first.',
      });
      return;
    }
    setM1Uploading(true);
    setM1UploadMessage(null);
    try {
      const res = await fetch('/api/fundingpips/upload-m1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: m1UploadSymbol,
          csvData: m1CsvText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setM1UploadMessage({
          type: 'err',
          text: data.error || 'Failed to parse MT5 M1 data',
        });
      } else {
        setM1UploadMessage({
          type: 'ok',
          text: `Successfully imported ${data.importedBars} M1 bars for ${data.symbol}! Total cached M1 bars: ${data.totalBarsForSymbol}.`,
        });
        setM1CsvText('');
        onRefreshLiveQuotes();
      }
    } catch {
      setM1UploadMessage({
        type: 'err',
        text: 'Network error submitting MT5 M1 data to server',
      });
    } finally {
      setM1Uploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        setM1CsvText(text);
        setM1UploadMessage({
          type: 'ok',
          text: `Loaded file "${file.name}" (${(file.size / 1024).toFixed(1)} KB). Click "Import M1 Candles" to ingest.`,
        });
      }
    };
    reader.readAsText(file);
  };

  const handleConnectBroker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setBusy(true);
    setConnectMessage(null);
    try {
      const res = await fetch('/api/broker/connect', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          provider,
          endpointUrl,
          accountNumber,
          apiToken,
          label,
          presetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConnectMessage({ type: 'err', text: data.error || 'Connection failed' });
      } else {
        setConnectMessage({
          type: 'ok',
          text: `Encrypted vault updated (${data.account.provider} · Token ${data.account.maskedToken})`,
        });
        setApiToken('');
        onRefreshState({ account: data.account });
      }
    } catch {
      setConnectMessage({ type: 'err', text: 'Network error reaching execution server' });
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setBusy(true);
    setOrderFeedback(null);
    try {
      const res = await fetch('/api/broker/orders', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          strategyId: orderStrategy,
          side: orderSide,
          riskPct: orderRiskPct,
          isMacroNewsWindow,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.blocked) {
        setOrderFeedback({
          type: 'err',
          text: data.error || 'Order blocked by FundingPips equity protection',
        });
      } else {
        setOrderFeedback({
          type: 'ok',
          text: `Filled ${data.entry.side} ${data.entry.lots.toFixed(2)} lots ${data.entry.symbol} @ ${data.entry.fillPrice} (${data.entry.approvedRiskPct}% risk)`,
        });
      }
      if (data.account) {
        onRefreshState({
          account: data.account,
          positions: data.positions,
          auditLog: data.auditLog,
        });
      }
    } catch {
      setOrderFeedback({ type: 'err', text: 'Failed to submit order to gateway' });
    } finally {
      setBusy(false);
    }
  };

  const handleClosePosition = async (positionId: string) => {
    if (!sessionToken) return;
    setBusy(true);
    try {
      const res = await fetch('/api/broker/close-position', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ positionId }),
      });
      const data = await res.json();
      if (res.ok && data.account) {
        onRefreshState({
          account: data.account,
          positions: data.positions,
          auditLog: data.auditLog,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleKillSwitch = async () => {
    if (!sessionToken) return;
    setBusy(true);
    setOrderFeedback(null);
    try {
      const endpoint = account?.killSwitchArmed
        ? '/api/broker/rearm'
        : '/api/broker/kill-switch';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.account) {
        onRefreshState({
          account: data.account,
          positions: data.positions,
          auditLog: data.auditLog,
        });
        setOrderFeedback({
          type: data.account.killSwitchArmed ? 'err' : 'ok',
          text: data.account.killSwitchArmed
            ? 'Emergency Kill Switch armed: all open positions flattened and execution locked.'
            : 'Execution bridge re-armed under active FundingPips 4-Layer Equity Protection.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!account) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#121824] p-8 text-center text-sm text-slate-400">
        Connecting to FundingPips $5k encrypted execution gateway...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Live Quote Sync + MT5 EA Export + Kill Switch */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-400">
            FundingPips 2-Step Pro ($5,000) · MetaApi MT5 Cloud Live Routing or MT5 EA (.mq5)
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-50">
            FundingPips MT5 &amp; Live Execution Bridge
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {account.label} · {account.provider} ({account.endpointHost}) · Token{' '}
            <span className="font-mono text-slate-300">{account.maskedToken}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || isRefreshingFeed}
            onClick={onRefreshLiveQuotes}
            className="whitespace-nowrap shrink-0 rounded-md border border-slate-700 bg-[#121824] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-50"
          >
            {isRefreshingFeed ? 'Syncing Quotes...' : 'Sync Live Yahoo Quotes'}
          </button>
          <button
            type="button"
            onClick={handleDownloadMq5}
            className="whitespace-nowrap shrink-0 rounded-md border border-blue-500/40 bg-blue-600/20 px-3.5 py-2 text-xs font-semibold text-blue-300 hover:bg-blue-600/30"
          >
            Download MT5 EA (.mq5)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleKillSwitch}
            className={`whitespace-nowrap shrink-0 rounded-md px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              account.killSwitchArmed
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-red-600 text-white hover:bg-red-500'
            }`}
          >
            {account.killSwitchArmed
              ? 'Re-Arm Execution Bridge'
              : 'Emergency Kill Switch'}
          </button>
        </div>
      </div>

      {/* Live FundingPips $5k Telemetry Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">Live Account Equity ($5k Pro)</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            ${account.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
            Balance ${account.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">FundingPips Hard Floors</p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-amber-300">
            ${account.dailyFloor.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            <span className="ml-1.5 text-xs font-normal text-slate-400">3% Daily (UTC+3)</span>
          </p>
          <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
            Static Floor ${account.maxFloor.toLocaleString('en-US', { minimumFractionDigits: 2 })} (-6.0%)
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">Open Risk &amp; Margin</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-400">
            {account.openRiskPct.toFixed(2)}%
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              / {account.rules.maxConcurrentRiskPct.toFixed(2)}% cap
            </span>
          </p>
          <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
            {positions.length} open · Margin ${(account.usedMarginUsd ?? 0).toFixed(0)}
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">Equity Protection State</p>
          <p
            className={`mt-2 font-mono text-xl font-bold ${
              account.protectionTier === 'NOMINAL'
                ? 'text-emerald-400'
                : account.protectionTier === 'CUSHION_BOOST'
                  ? 'text-cyan-400'
                  : account.protectionTier === 'DELEVERAGED'
                    ? 'text-amber-400'
                    : 'text-red-400'
            }`}
          >
            {account.protectionTier}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-400 tabular-nums">
            Daily DD {account.dailyLossUsedPct.toFixed(2)}% · Static DD {account.maxDdUsedPct.toFixed(2)}%
          </p>
        </div>
      </section>

      {/* FundingPips MT5 Account Connector & 1-Minute Live Data Feed Gateway */}
      <section className="rounded-lg border border-blue-500/30 bg-[#121824] p-5 shadow-lg">
        {/* Banner with direct explanation of MT5 Account vs API Key */}
        <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-300">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
              FundingPips MT5 Data Feed &amp; Gateway
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-slate-50">
              FundingPips 1-Minute Live Data Feed &amp; Account Connectivity
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300 max-w-3xl">
              <strong className="text-white">Why isn&apos;t there a standard web API Key?</strong> FundingPips is a MetaTrader 5 (MT5) proprietary firm (<span className="font-mono text-cyan-300">FundingPips-Server</span>). Unlike crypto exchanges that issue REST API keys, MT5 prop accounts use an Account Login Number, Master Password, and Server Name. To stream authentic 1-minute (M1) candles and execute trades, select your preferred method below:
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={downloadingEa}
              onClick={handleDownloadStreamerMq5}
              className="rounded-md border border-cyan-500/40 bg-cyan-600/20 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-600/30 transition-colors"
            >
              {downloadingEa ? 'Generating...' : 'Download Streamer EA (.mq5)'}
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setConnectorTab('m1_streamer')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              connectorTab === 'm1_streamer'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            1. Direct 1-Minute Candle Feed
          </button>
          <button
            type="button"
            onClick={() => setConnectorTab('metaapi_cloud')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              connectorTab === 'metaapi_cloud'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            2. Bulk Historical M1 Dataset Downloader
          </button>
          <button
            type="button"
            onClick={() => setConnectorTab('csv_import')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              connectorTab === 'csv_import'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            3. Import M1 History File (CSV / JSON)
          </button>
          <button
            type="button"
            onClick={() => setConnectorTab('ecn_live')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              connectorTab === 'ecn_live'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            4. Standalone ECN Feed Status
          </button>
        </div>

        {/* Tab 1: MT5 1-Minute Streamer EA */}
        {connectorTab === 'm1_streamer' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Direct FundingPips MT5 M1 Candle &amp; Telemetry Streamer EA
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                Attach this lightweight MQL5 Expert Advisor to any 1-minute (M1) chart in your FundingPips MT5 terminal. It streams genuine M1 OHLCV candles, real-time bid/ask spreads, and live account equity/balance directly to this platform every 60 seconds via MT5 WebRequest.
              </p>

              <div className="mt-3.5 space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  Target Server Webhook URL (Paste into MT5 WebRequest Allowlist):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={webhookUrl}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-cyan-300"
                  />
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className="shrink-0 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors"
                  >
                    {copiedWebhook ? 'Copied!' : 'Copy URL'}
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-md border border-slate-800 bg-[#0d121d] p-3 text-xs text-slate-300 space-y-2">
                <p className="font-semibold text-white">3-Step Quick MT5 Setup:</p>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                  <li>
                    In MT5, click <span className="font-semibold text-white">Tools &rarr; Options &rarr; Expert Advisors</span>. Check <span className="text-cyan-300">&ldquo;Allow WebRequest for listed URL&rdquo;</span> and add <span className="font-mono text-cyan-300">{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}</span>.
                  </li>
                  <li>
                    Click <span className="font-semibold text-white">&ldquo;Download Streamer EA (.mq5)&rdquo;</span> above, save it into your MT5 <span className="font-mono text-slate-300">MQL5/Experts/</span> folder, press <span className="font-mono text-white">F4</span> (MetaEditor), and click <span className="font-semibold text-white">Compile</span>.
                  </li>
                  <li>
                    Drag <span className="font-mono text-cyan-300">FundingPips_M1_Streamer</span> onto your <span className="font-semibold text-white">EURUSD M1</span> or <span className="font-semibold text-white">US100 M1</span> chart with <span className="font-semibold text-emerald-400">Algo Trading ON</span>. Live FundingPips M1 candles and account equity will immediately stream into your dashboard!
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: MetaApi Cloud MT5 API */}
        {connectorTab === 'metaapi_cloud' && (
          <div className="mt-4 space-y-3">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                MetaApi Cloud MT5 API (24/7 Cloud Automated Execution)
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                If you prefer not to leave your MT5 desktop terminal running on your computer or VPS, you can use MetaApi (<span className="font-mono text-blue-300">metaapi.cloud</span>). MetaApi runs a 24/7 cloud terminal connected to <span className="font-mono text-cyan-300">FundingPips-Server</span>.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded border border-slate-800 bg-[#0d121d] p-3">
                  <span className="font-semibold text-slate-200">1. Sign up on MetaApi</span>
                  <p className="mt-1 text-slate-400">Generate an API Access Token in your MetaApi cloud dashboard.</p>
                </div>
                <div className="rounded border border-slate-800 bg-[#0d121d] p-3">
                  <span className="font-semibold text-slate-200">2. Add FundingPips MT5</span>
                  <p className="mt-1 text-slate-400">Add account with Server <code className="text-cyan-300">FundingPips-Server</code> and your Login ID.</p>
                </div>
                <div className="rounded border border-slate-800 bg-[#0d121d] p-3">
                  <span className="font-semibold text-slate-200">3. Save to Encrypted Vault</span>
                  <p className="mt-1 text-slate-400">Enter your Account ID and token into the Broker API Vault below.</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Scroll down to the <strong className="text-white">&ldquo;FundingPips MT5 / Broker API Vault&rdquo;</strong> section below to encrypt and store your credentials.
              </p>
            </div>
          </div>
        )}

        {/* Tab 3: Import MT5 M1 History (CSV / JSON) */}
        {connectorTab === 'csv_import' && (
          <form onSubmit={handleUploadM1} className="mt-4 space-y-4">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Import FundingPips MT5 M1 History (CSV / JSON)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                To backtest and stress-test your algos on authentic past FundingPips 1-minute bars: in your MT5 terminal, press <span className="font-mono text-white">F2</span> (History Center) &rarr; expand your pair (e.g. <span className="font-semibold text-white">EURUSD</span>) &rarr; select <span className="font-semibold text-cyan-300">1 Minute (M1)</span> &rarr; click <span className="font-semibold text-white">Export</span> &rarr; drop or paste the CSV file here.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="m1-upload-symbol" className="block text-xs font-medium text-slate-300">
                    Target CFD Symbol:
                  </label>
                  <select
                    id="m1-upload-symbol"
                    value={m1UploadSymbol}
                    onChange={(e) => setM1UploadSymbol(e.target.value as InstrumentSymbol)}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
                  >
                    {(Object.keys(INSTRUMENT_SPECS) as InstrumentSymbol[]).map((sym) => (
                      <option key={sym} value={sym}>
                        {sym} ({INSTRUMENT_SPECS[sym].assetClass})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-300">
                    Choose Exported MT5 File (.csv / .txt):
                  </label>
                  <input
                    type="file"
                    accept=".csv,.txt,.json"
                    onChange={handleFileChange}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 file:mr-2.5 file:rounded file:border-0 file:bg-blue-600 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="m1-csv-text" className="block text-xs font-medium text-slate-300">
                  Or Paste MT5 M1 CSV Lines (Date,Time,Open,High,Low,Close,Volume):
                </label>
                <textarea
                  id="m1-csv-text"
                  rows={4}
                  placeholder="2024.08.01,09:30,1.0820,1.0825,1.0818,1.0822,45&#10;2024.08.01,09:31,1.0822,1.0829,1.0820,1.0827,62"
                  value={m1CsvText}
                  onChange={(e) => setM1CsvText(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-blue-500"
                />
              </div>

              {m1UploadMessage && (
                <div
                  role="status"
                  className={`rounded-md border px-3 py-2 text-xs ${
                    m1UploadMessage.type === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                      : 'border-red-500/40 bg-red-950/30 text-red-300'
                  }`}
                >
                  {m1UploadMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={m1Uploading}
                className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
              >
                {m1Uploading ? 'Parsing & Merging...' : `Import M1 Candles for ${m1UploadSymbol}`}
              </button>
            </div>
          </form>
        )}

        {/* Tab 4: Live 1-Minute ECN Engine Status */}
        {connectorTab === 'ecn_live' && (
          <div className="mt-4 space-y-3">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    Built-in Live 1-Minute ECN Feed Active
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    High-resolution 1-minute bars streamed continuously for all 13 FundingPips CFD instruments (EURUSD, USDJPY, US100, US500, XAUUSD, etc.).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isRefreshingFeed}
                  onClick={onRefreshLiveQuotes}
                  className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  {isRefreshingFeed ? 'Refreshing...' : 'Refresh 1M Live Feed'}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs font-mono">
                <div className="rounded border border-slate-800 bg-[#0d121d] p-2.5">
                  <p className="text-slate-400 font-sans">Resolution</p>
                  <p className="text-cyan-300 font-bold mt-0.5">1-Minute (M1)</p>
                </div>
                <div className="rounded border border-slate-800 bg-[#0d121d] p-2.5">
                  <p className="text-slate-400 font-sans">Covered CFDs</p>
                  <p className="text-emerald-400 font-bold mt-0.5">13 Instruments</p>
                </div>
                <div className="rounded border border-slate-800 bg-[#0d121d] p-2.5">
                  <p className="text-slate-400 font-sans">Spread Model</p>
                  <p className="text-amber-400 font-bold mt-0.5">FundingPips Raw ECN</p>
                </div>
                <div className="rounded border border-slate-800 bg-[#0d121d] p-2.5">
                  <p className="text-slate-400 font-sans">Update Interval</p>
                  <p className="text-purple-400 font-bold mt-0.5">Sub-Second / 60s Bar</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Two-Column Execution Gateway + Encrypted API Configuration */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Algorithmic Order Execution Ticket */}
        <form
          onSubmit={handleDispatchOrder}
          className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 space-y-4 lg:col-span-6"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Order Execution &amp; FundingPips Compliance Gate
            </h2>
            <p className="text-xs text-slate-400">
              Paper Bridge fills against live Yahoo Finance quotes; connect MetaApi MT5 Cloud below to
              route live orders directly to your FundingPips MT5 terminal
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="order-strategy"
                className="block text-xs font-medium text-slate-300"
              >
                Strategy &amp; Instrument
              </label>
              <select
                id="order-strategy"
                value={orderStrategy}
                onChange={(e) => setOrderStrategy(e.target.value as StrategyId)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              >
                {STRATEGY_DEFINITIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shortName} ({s.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="order-side"
                className="block text-xs font-medium text-slate-300"
              >
                Order Direction
              </label>
              <select
                id="order-side"
                value={orderSide}
                onChange={(e) => setOrderSide(e.target.value as 'LONG' | 'SHORT')}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              >
                <option value="LONG">LONG (Market Buy)</option>
                <option value="SHORT">SHORT (Market Sell)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="order-risk"
                className="block text-xs font-medium text-slate-300"
              >
                Requested Risk % (Cap {account.rules.maxConcurrentRiskPct}%)
              </label>
              <input
                id="order-risk"
                type="number"
                step="0.05"
                min="0.05"
                max="3.2"
                value={orderRiskPct}
                onChange={(e) => setOrderRiskPct(Number(e.target.value))}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isMacroNewsWindow}
                  onChange={(e) => setIsMacroNewsWindow(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-blue-500"
                />
                <span>
                  ±5m Red-Folder News ({account.rules.restrictMacroNews ? 'Blocked on Master' : 'Allowed in Eval'})
                </span>
              </label>
            </div>
          </div>

          {orderFeedback && (
            <div
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${
                orderFeedback.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                  : 'border-red-500/40 bg-red-950/30 text-red-300'
              }`}
            >
              {orderFeedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-blue-600 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
          >
            Dispatch Order via Equity Guard
          </button>
        </form>

        {/* Encrypted Broker Credential Vault */}
        <form
          onSubmit={handleConnectBroker}
          className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 space-y-4 lg:col-span-6"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              FundingPips MT5 / Broker API Vault
            </h2>
            <p className="text-xs text-slate-400">
              Connect MetaApi MT5 Cloud (Account ID + auth-token) for automated MT5 execution, or
              export the standalone <span className="font-mono text-slate-300">.mq5</span> EA above
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="broker-provider"
                className="block text-xs font-medium text-slate-300"
              >
                Broker API Provider
              </label>
              <select
                id="broker-provider"
                value={provider}
                onChange={(e) => {
                  const next = e.target.value as LiveAccountPayload['provider'];
                  setProvider(next);
                  setEndpointUrl(PROVIDER_ENDPOINTS[next]);
                }}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              >
                <option value="Paper Bridge">Paper Bridge (Live Yahoo Quotes)</option>
                <option value="MetaApi MT5">MetaApi MT5 Cloud (Live MT5)</option>
                <option value="cTrader OpenAPI">cTrader OpenAPI</option>
                <option value="TradeLocker REST">TradeLocker REST</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="broker-preset"
                className="block text-xs font-medium text-slate-300"
              >
                FundingPips $5k Tier
              </label>
              <select
                id="broker-preset"
                value={presetId}
                onChange={(e) => setPresetId(e.target.value as PropFirmPresetId)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              >
                {Object.values(PROP_FIRM_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="broker-account"
                className="block text-xs font-medium text-slate-300"
              >
                MT5 / MetaApi Account ID
              </label>
              <input
                id="broker-account"
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="broker-label"
                className="block text-xs font-medium text-slate-300"
              >
                Account Label
              </label>
              <input
                id="broker-label"
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="broker-endpoint"
                className="block text-xs font-medium text-slate-300"
              >
                Allowlisted Endpoint URL
              </label>
              <input
                id="broker-endpoint"
                type="url"
                required
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="broker-token"
                className="block text-xs font-medium text-slate-300"
              >
                API Access Token (min 8 chars)
              </label>
              <input
                id="broker-token"
                type="password"
                required
                minLength={8}
                placeholder="Enter API token to encrypt"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100"
              />
            </div>
          </div>

          {connectMessage && (
            <div
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${
                connectMessage.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                  : 'border-red-500/40 bg-red-950/30 text-red-300'
              }`}
            >
              {connectMessage.text}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700 disabled:opacity-50"
          >
            Encrypt &amp; Connect FundingPips Account
          </button>
        </form>
      </section>

      {/* Open Positions */}
      <section className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-slate-100">
          Open CFD Positions ({positions.length})
        </h2>
        {positions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No open positions. Dispatch a strategy signal above to execute.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 font-sans text-slate-400">
                  <th className="py-2 pr-3 font-medium">Position</th>
                  <th className="py-2 px-2 font-medium">Strategy</th>
                  <th className="py-2 px-2 font-medium">Side</th>
                  <th className="py-2 px-2 text-right font-medium">Lots</th>
                  <th className="py-2 px-2 text-right font-medium">Risk %</th>
                  <th className="py-2 px-2 text-right font-medium">Entry</th>
                  <th className="py-2 px-2 text-right font-medium">Mark</th>
                  <th className="py-2 px-2 text-right font-medium">SL / TP</th>
                  <th className="py-2 px-2 text-right font-medium">Floating P&amp;L</th>
                  <th className="py-2 pl-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {positions.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 text-slate-300">{p.id}</td>
                    <td className="py-2.5 px-2 font-sans text-slate-200">
                      {STRATEGY_MAP[p.strategyId]?.shortName ?? p.strategyId} · {p.symbol}
                    </td>
                    <td
                      className={`py-2.5 px-2 font-semibold ${
                        p.side === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {p.side}
                    </td>
                    <td className="py-2.5 px-2 text-right">{p.lots.toFixed(2)}</td>
                    <td className="py-2.5 px-2 text-right">{p.riskPct.toFixed(2)}%</td>
                    <td className="py-2.5 px-2 text-right">
                      {p.entryPrice.toFixed(INSTRUMENT_SPECS[p.symbol]?.decimals ?? 2)}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {p.currentPrice.toFixed(INSTRUMENT_SPECS[p.symbol]?.decimals ?? 2)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-400">
                      {p.stopLoss.toFixed(INSTRUMENT_SPECS[p.symbol]?.decimals ?? 2)} /{' '}
                      {p.takeProfit.toFixed(INSTRUMENT_SPECS[p.symbol]?.decimals ?? 2)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-semibold ${
                        p.floatingPnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {p.floatingPnl >= 0 ? '+' : ''}${p.floatingPnl.toFixed(2)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-sans">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleClosePosition(p.id)}
                        className="rounded border border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-50"
                      >
                        Close {p.id}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Execution & Protection Audit Log */}
      <section className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-slate-100">
          Server-Verified Execution &amp; Compliance Log
        </h2>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="sticky top-0 bg-[#121824] border-b border-slate-800 font-sans text-slate-400">
              <tr>
                <th className="py-2 pr-3 font-medium">Order ID</th>
                <th className="py-2 px-2 font-medium">Timestamp</th>
                <th className="py-2 px-2 font-medium">Symbol</th>
                <th className="py-2 px-2 font-medium">Side</th>
                <th className="py-2 px-2 text-right font-medium">Lots</th>
                <th className="py-2 px-2 font-medium">Status</th>
                <th className="py-2 pl-2 font-medium">Risk Gateway Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {auditLog.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2 pr-3 text-slate-400">{entry.id}</td>
                  <td className="py-2 px-2 text-slate-400">
                    {entry.timestamp.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="py-2 px-2 text-slate-200">{entry.symbol}</td>
                  <td className="py-2 px-2 text-slate-200">{entry.side}</td>
                  <td className="py-2 px-2 text-right">{entry.lots.toFixed(2)}</td>
                  <td
                    className={`py-2 px-2 font-semibold ${
                      entry.status === 'FILLED'
                        ? 'text-emerald-400'
                        : entry.status === 'BLOCKED_BY_PROTECTION'
                          ? 'text-amber-400'
                          : 'text-red-400'
                    }`}
                  >
                    {entry.status}
                  </td>
                  <td className="py-2 pl-2 font-sans text-slate-300">
                    {entry.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
