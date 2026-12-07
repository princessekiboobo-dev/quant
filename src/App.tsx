import { useCallback, useEffect, useMemo, useState } from 'react';
import { BacktestView } from './components/BacktestView';
import {
  ExecutionAuditPayload,
  ExecutionView,
  LiveAccountPayload,
  LivePositionPayload,
} from './components/ExecutionView';
import { MonteCarloView } from './components/MonteCarloView';
import { OverviewView } from './components/OverviewView';
import { StrategiesView } from './components/StrategiesView';
import { TopBar, WorkspaceTab } from './components/TopBar';
import { runPortfolioBacktest } from './quant/backtester';
import { buildRealMarketDataset } from './quant/marketData';
import { runOutOfSampleMonteCarlo } from './quant/monteCarlo';
import { PROP_FIRM_PRESETS } from './quant/propFirmRisk';
import { STRATEGY_DEFINITIONS } from './quant/strategies';
import {
  CandleTimeframe,
  CompactMarketFeed,
  InstrumentSymbol,
  MonteCarloConfig,
  PropFirmPresetId,
  StrategyId,
} from './quant/types';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [timeframe, setTimeframe] = useState<CandleTimeframe>('1m');
  const [selectedCandleSymbol, setSelectedCandleSymbol] =
    useState<InstrumentSymbol>('EURUSD');

  // Real OHLCV dataset loaded from server (/api/market-data/real + M1 feed)
  const [rawFeed, setRawFeed] = useState<CompactMarketFeed | null>(null);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState<boolean>(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Strategy & Backtest state (exclusively FundingPips 2-Step Pro $5,000)
  const [activeStrategies, setActiveStrategies] = useState<StrategyId[]>(() =>
    STRATEGY_DEFINITIONS.map((s) => s.id)
  );
  const [strategyRiskPct, setStrategyRiskPct] = useState<Record<StrategyId, number>>(
    () =>
      Object.fromEntries(
        STRATEGY_DEFINITIONS.map((s) => [s.id, s.defaultRiskPct])
      ) as Record<StrategyId, number>
  );
  const [selectedPreset, setSelectedPreset] = useState<PropFirmPresetId>(
    'fundingpips_pro_5k_sprint_zero'
  );
  const [inSampleRatio, setInSampleRatio] = useState<number>(0.6);
  const [spreadStressMultiplier, setSpreadStressMultiplier] = useState<number>(1.0);
  const [enableContiProtection, setEnableContiProtection] = useState<boolean>(true);

  const propFirmRules = PROP_FIRM_PRESETS[selectedPreset];

  const loadRealMarketFeed = useCallback(
    async (forceRefresh = false, tf: CandleTimeframe = timeframe) => {
      setIsRefreshingFeed(true);
      setFeedError(null);
      try {
        const url = forceRefresh
          ? `/api/market-data/real?refresh=true&timeframe=${tf}`
          : `/api/market-data/real?timeframe=${tf}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Failed to load real market feed');
        const data = await res.json();
        if (data.feed) {
          setRawFeed(data.feed as CompactMarketFeed);
        }
        if (forceRefresh) {
          const stateRes = await fetch('/api/broker/state');
          if (stateRes.ok) {
            const st = await stateRes.json();
            if (st.account) setLiveAccount(st.account);
            if (Array.isArray(st.positions)) setLivePositions(st.positions);
            if (Array.isArray(st.auditLog)) setLiveAuditLog(st.auditLog);
          }
        }
      } catch (err) {
        setFeedError(
          err instanceof Error ? err.message : 'Unable to reach market data API'
        );
      } finally {
        setIsRefreshingFeed(false);
      }
    },
    [timeframe]
  );

  useEffect(() => {
    void loadRealMarketFeed(false, timeframe);
  }, [loadRealMarketFeed, timeframe]);

  const handleSelectTimeframe = (tf: CandleTimeframe) => {
    setTimeframe(tf);
    void loadRealMarketFeed(false, tf);
  };

  const marketData = useMemo(() => {
    if (!rawFeed) return null;
    return buildRealMarketDataset(rawFeed, propFirmRules.commissionTier, timeframe);
  }, [rawFeed, propFirmRules.commissionTier, timeframe]);

  const backtestResult = useMemo(() => {
    if (!marketData) return null;
    return runPortfolioBacktest(marketData, {
      activeStrategies,
      strategyRiskPct,
      inSampleRatio,
      spreadStressMultiplier,
      enableContiProtection,
      propFirmRules,
    });
  }, [
    marketData,
    activeStrategies,
    strategyRiskPct,
    inSampleRatio,
    spreadStressMultiplier,
    enableContiProtection,
    propFirmRules,
  ]);

  // Monte Carlo state (runs strictly on Out-of-Sample trades)
  const [mcConfig, setMcConfig] = useState<MonteCarloConfig>({
    iterations: 5000,
    method: 'block_slippage_stress',
    blockSize: 6,
    slippageShockProb: 0.08,
    riskScaleMultiplier: 1.0,
    horizonTrades: 250,
    seed: 1337,
  });

  const oosTrades = useMemo(
    () =>
      backtestResult
        ? backtestResult.allTrades.filter((t) => t.samplePhase === 'OOS')
        : [],
    [backtestResult]
  );

  const monteCarloResult = useMemo(() => {
    return runOutOfSampleMonteCarlo(oosTrades, propFirmRules, mcConfig);
  }, [oosTrades, propFirmRules, mcConfig]);

  // Live Prop Execution Bridge state (in-memory Bearer token, never localStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [liveAccount, setLiveAccount] = useState<LiveAccountPayload | null>(null);
  const [livePositions, setLivePositions] = useState<LivePositionPayload[]>([]);
  const [liveAuditLog, setLiveAuditLog] = useState<ExecutionAuditPayload[]>([]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/session', { method: 'POST' })
      .then((res) => res.json())
      .then((data) => {
        if (!mounted) return;
        setSessionToken(data.sessionToken ?? null);
        if (data.account) setLiveAccount(data.account);
        if (Array.isArray(data.positions)) setLivePositions(data.positions);
        if (Array.isArray(data.auditLog)) setLiveAuditLog(data.auditLog);
      })
      .catch(() => {
        // Fallback retry handled on execution tab
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleChangePreset = (preset: PropFirmPresetId) => {
    setSelectedPreset(preset);
    if (sessionToken) {
      fetch('/api/broker/rules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ presetId: preset }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.account) setLiveAccount(data.account);
        })
        .catch(() => {});
    }
  };

  const handleToggleStrategy = (id: StrategyId) => {
    setActiveStrategies((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleChangeRiskPct = (id: StrategyId, risk: number) => {
    setStrategyRiskPct((prev) => ({ ...prev, [id]: risk }));
  };

  const handleApplyOptimalRisk = (optimalRiskPct: number) => {
    const next = { ...strategyRiskPct };
    for (const id of activeStrategies) {
      next[id] = optimalRiskPct;
    }
    setStrategyRiskPct(next);
    setMcConfig((prev) => ({ ...prev, riskScaleMultiplier: 1.0 }));
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <TopBar
        activeTab={activeTab}
        timeframe={timeframe}
        isFundingPipsDirect={Boolean(marketData?.meta.isFundingPipsDirect)}
        onSelectTab={setActiveTab}
        onSelectTimeframe={handleSelectTimeframe}
        onRunStressTest={() => {
          setMcConfig((prev) => ({ ...prev, seed: prev.seed + 1 }));
          setActiveTab('montecarlo');
        }}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
        {!backtestResult || !marketData ? (
          <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-12 text-center space-y-3">
            {feedError ? (
              <>
                <p className="text-sm font-medium text-red-400">{feedError}</p>
                <button
                  type="button"
                  onClick={() => void loadRealMarketFeed(false, timeframe)}
                  className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Retry Loading Market Feed
                </button>
              </>
            ) : (
              <>
                <p className="font-display text-base font-semibold text-slate-100">
                  Loading Real Historical OHLCV Market Feed &amp; Running FundingPips $5k Backtest...
                </p>
                <p className="text-xs text-slate-400">
                  Synchronizing 1-minute and hourly bars across 13 FundingPips CFDs (FX, US/EU Indices, Metals &amp; WTI Crude).
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                backtest={backtestResult}
                monteCarlo={monteCarloResult}
                marketData={marketData}
                marketMeta={marketData.meta}
                selectedPreset={selectedPreset}
                timeframe={timeframe}
                selectedCandleSymbol={selectedCandleSymbol}
                isRefreshingFeed={isRefreshingFeed}
                onRefreshFeed={() => void loadRealMarketFeed(true, timeframe)}
                onChangePreset={handleChangePreset}
                onSelectCandleSymbol={setSelectedCandleSymbol}
                onSelectTimeframe={handleSelectTimeframe}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'strategies' && (
              <StrategiesView
                backtest={backtestResult}
                activeStrategies={activeStrategies}
                strategyRiskPct={strategyRiskPct}
                propFirmRules={propFirmRules}
                onToggleStrategy={handleToggleStrategy}
                onChangeRiskPct={handleChangeRiskPct}
              />
            )}

            {activeTab === 'backtest' && (
              <BacktestView
                backtest={backtestResult}
                marketMeta={marketData.meta}
                inSampleRatio={inSampleRatio}
                spreadStressMultiplier={spreadStressMultiplier}
                enableContiProtection={enableContiProtection}
                isRefreshingFeed={isRefreshingFeed}
                onRefreshFeed={() => void loadRealMarketFeed(true)}
                onChangeInSampleRatio={setInSampleRatio}
                onChangeSpreadStress={setSpreadStressMultiplier}
                onToggleContiProtection={setEnableContiProtection}
              />
            )}

            {activeTab === 'montecarlo' && (
              <MonteCarloView
                result={monteCarloResult}
                config={mcConfig}
                rules={propFirmRules}
                onUpdateConfig={(partial) =>
                  setMcConfig((prev) => ({ ...prev, ...partial }))
                }
                onApplyOptimalRisk={handleApplyOptimalRisk}
              />
            )}

            {activeTab === 'execution' && (
              <ExecutionView
                sessionToken={sessionToken}
                account={liveAccount}
                positions={livePositions}
                auditLog={liveAuditLog}
                activeStrategies={activeStrategies}
                strategyRiskPct={strategyRiskPct}
                isRefreshingFeed={isRefreshingFeed}
                onRefreshLiveQuotes={() => void loadRealMarketFeed(true)}
                onRefreshState={({ account, positions, auditLog }) => {
                  setLiveAccount(account);
                  if (positions) setLivePositions(positions);
                  if (auditLog) setLiveAuditLog(auditLog);
                }}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
