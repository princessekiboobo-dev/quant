import React, { useState } from 'react';
import { ALL_INSTRUMENT_SYMBOLS, type ParsedRealMarketData } from '../quant/marketData';
import { PROP_FIRM_PRESETS } from '../quant/propFirmRisk';
import { STRATEGY_MAP } from '../quant/strategies';
import {
  CandleTimeframe,
  InstrumentSymbol,
  MonteCarloResult,
  PortfolioBacktestResult,
  PropFirmPresetId,
  RealMarketDatasetMeta,
} from '../quant/types';
import { CandlestickChart, CorrelationHeatmap, EquityCurveChart } from './Charts';

interface OverviewViewProps {
  backtest: PortfolioBacktestResult;
  monteCarlo: MonteCarloResult;
  marketData: ParsedRealMarketData;
  marketMeta: RealMarketDatasetMeta;
  selectedPreset: PropFirmPresetId;
  timeframe: CandleTimeframe;
  selectedCandleSymbol: InstrumentSymbol;
  isRefreshingFeed: boolean;
  onRefreshFeed: () => void;
  onChangePreset: (preset: PropFirmPresetId) => void;
  onSelectCandleSymbol: (sym: InstrumentSymbol) => void;
  onSelectTimeframe: (tf: CandleTimeframe) => void;
  onNavigateTab: (tab: 'strategies' | 'backtest' | 'montecarlo' | 'execution') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  backtest,
  monteCarlo,
  marketData,
  marketMeta,
  selectedPreset,
  timeframe,
  selectedCandleSymbol,
  isRefreshingFeed,
  onRefreshFeed,
  onChangePreset,
  onSelectCandleSymbol,
  onSelectTimeframe,
  onNavigateTab,
}) => {
  const [chartMode, setChartMode] = useState<'candlestick' | 'equity'>('candlestick');
  const { outOfSampleMetrics: oos, inSampleMetrics: isM, correlationMatrix, config } =
    backtest;
  const rules = config.propFirmRules;

  const dailyUsagePct = Math.min(
    100,
    (oos.maxDailyDrawdownPct / rules.dailyDrawdownLimitPct) * 100
  );
  const staticDdUsagePct = Math.min(
    100,
    (oos.staticDrawdownPct / rules.maxDrawdownLimitPct) * 100
  );
  const staticFloorDollar = rules.accountSize * (1 - rules.maxDrawdownLimitPct / 100);

  return (
    <div className="space-y-8">
      {/* Hero Header + Exclusive FundingPips 2-Step Pro ($5k) Selector */}
      <section className="flex flex-col gap-6 border-b border-slate-800/80 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl space-y-2">
          <p className="text-xs font-medium text-blue-400">
            FundingPips 2-Step Pro ($5,000 Exclusive) · Real Yahoo 1H OHLCV ({marketMeta.startDate} to {marketMeta.endDate})
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
            FundingPips $5k Pro Quantitative Desk
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Validated across {marketMeta.totalSymbolBars.toLocaleString('en-US')} real hourly bars
            across 13 CFDs (2024–2026) with conservative SL-first fills, 00:00 UTC+3 dynamic daily
            limits, and {rules.stageLabel}.
          </p>
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-end gap-2.5 lg:w-auto lg:flex-nowrap">
          <div className="w-full min-w-0 max-w-full space-y-1.5 sm:w-auto">
            <label
              htmlFor="prop-preset-select"
              className="block text-xs font-medium text-slate-400"
            >
              FundingPips 2-Step Pro Tier ($5,000)
            </label>
            <select
              id="prop-preset-select"
              value={selectedPreset}
              onChange={(e) => onChangePreset(e.target.value as PropFirmPresetId)}
              className="w-full max-w-[calc(100vw-2rem)] truncate rounded-md border border-slate-700 bg-[#121824] px-3 py-2 text-sm font-medium text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:w-[330px]"
            >
              {Object.values(PROP_FIRM_PRESETS).map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={isRefreshingFeed}
            onClick={onRefreshFeed}
            className="whitespace-nowrap shrink-0 rounded-md border border-slate-700 bg-[#121824] px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white disabled:opacity-50"
          >
            {isRefreshingFeed ? 'Syncing Feed...' : 'Sync Live Market Feed'}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('execution')}
            className="whitespace-nowrap shrink-0 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            MT5 Execution Bridge
          </button>
        </div>
      </section>

      {/* 4-Column FundingPips $5k KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">OOS Net Return ($5k Alloc)</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-400">
            +{oos.netReturnPct.toFixed(2)}%
            <span className="ml-2 text-sm font-normal text-slate-300">
              (+${oos.netPnl.toFixed(0)})
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            IS: +{isM.netReturnPct.toFixed(1)}% · {oos.tradeCount} OOS trades
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">1-Mo Both-Steps Pass (&le;22d)</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {monteCarlo.oneMonthBothStepsPassPct.toFixed(1)}%
            <span className="ml-2 text-sm font-normal text-emerald-400">
              (Med {monteCarlo.medianDaysBothSteps}d)
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            Real 22d: {backtest.evalSprintStats.bothStepsPassPct.toFixed(1)}% ({backtest.evalSprintStats.medianDaysBothSteps}d) · P1: {monteCarlo.oneMonthPhase1PassPct.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">OOS Static DD vs $4,700 Floor</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {oos.staticDrawdownPct.toFixed(2)}%
            <span className="ml-2 text-sm font-normal text-amber-300">
              (Peak {oos.maxDrawdownPct.toFixed(2)}%)
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            6.0% Static Floor (${staticFloorDollar.toLocaleString('en-US')}) · 3% Daily
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">Master Consistency & |Corr|</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-400">
            {oos.consistencyRatioPct.toFixed(1)}%
            <span className="ml-2 text-sm font-normal text-slate-400">
              (Cap 35%)
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            {oos.profitableDaysCount} days &ge;$25 · Mean |r| {correlationMatrix.avgAbsOffDiagonal.toFixed(3)}
          </p>
        </div>
      </section>

      {/* Main Chart (Live 1-Minute Candlesticks or Equity Trajectory) + Matteo Conti 4-Layer Guard */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  {chartMode === 'candlestick'
                    ? `FundingPips ${selectedCandleSymbol} Live ${timeframe.toUpperCase()} Candlestick Feed`
                    : 'Real-Data Multi-Strategy Equity Curve (IS & OOS · $5,000)'}
                </h2>
                {chartMode === 'candlestick' && (
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-400">
                    {marketMeta.isFundingPipsDirect ? 'FUNDINGPIPS M1 DIRECT' : 'LIVE 1M ECN'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {chartMode === 'candlestick'
                  ? `Real-time OHLCV wicks, spread drag, and volume bars across ${selectedCandleSymbol} FundingPips CFD`
                  : `FundingPips ${rules.commissionTier === 'zero' ? 'Zero ($7/lot FX/Gold)' : 'Standard ($5/lot FX/Gold)'} · 0.01-lot stepped sizing`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {chartMode === 'candlestick' && (
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Select CFD symbol for 1-minute candlestick chart"
                    value={selectedCandleSymbol}
                    onChange={(e) =>
                      onSelectCandleSymbol(e.target.value as InstrumentSymbol)
                    }
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono font-semibold text-slate-100"
                  >
                    {ALL_INSTRUMENT_SYMBOLS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center rounded bg-slate-900 p-0.5 text-[11px] font-mono">
                    {(['1m', '5m', '15m', '1h'] as CandleTimeframe[]).map((tf) => (
                      <button
                        key={tf}
                        type="button"
                        onClick={() => onSelectTimeframe(tf)}
                        className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                          timeframe === tf
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tf.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center rounded border border-slate-700 bg-slate-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setChartMode('candlestick')}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    chartMode === 'candlestick'
                      ? 'bg-slate-700 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  1M Candles
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('equity')}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    chartMode === 'equity'
                      ? 'bg-slate-700 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  $5k Equity Curve
                </button>
              </div>
            </div>
          </div>

          {chartMode === 'candlestick' ? (
            <CandlestickChart
              symbol={selectedCandleSymbol}
              bars={marketData.barsBySymbol[selectedCandleSymbol] ?? []}
              height={290}
              maxBars={70}
            />
          ) : (
            <EquityCurveChart
              points={backtest.equityCurve}
              initialBalance={rules.accountSize}
            />
          )}
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#121824] p-5 lg:col-span-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-100">
                FundingPips 4-Layer Guard
              </h2>
              <span
                className={`font-mono text-xs font-semibold ${
                  oos.breachedDailyLimit || oos.breachedMaxLimit
                    ? 'text-red-400'
                    : 'text-emerald-400'
                }`}
              >
                {oos.breachedDailyLimit || oos.breachedMaxLimit
                  ? 'BREACH DETECTED'
                  : 'COMPLIANT'}
              </span>
            </div>

            <div className="space-y-3 border-t border-slate-800/80 pt-3 text-xs">
              <div>
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-slate-300">Max Daily Loss (UTC+3)</span>
                  <span className="text-slate-100">
                    {oos.maxDailyDrawdownPct.toFixed(2)}% / {rules.dailyDrawdownLimitPct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      dailyUsagePct > 80 ? 'bg-red-500' : dailyUsagePct > 60 ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${dailyUsagePct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between font-mono tabular-nums">
                  <span className="text-slate-300">Static DD vs $4,700 Floor</span>
                  <span className="text-slate-100">
                    {oos.staticDrawdownPct.toFixed(2)}% / {rules.maxDrawdownLimitPct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      staticDdUsagePct > 80 ? 'bg-red-500' : staticDdUsagePct > 55 ? 'bg-amber-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${staticDdUsagePct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-800/70 border-t border-slate-800/80 text-xs">
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-400">01. Sprint / Master Sizing</span>
                <span className="font-mono text-slate-200">
                  {rules.baseRiskMultiplier.toFixed(2)}x Base ·{' '}
                  {rules.evalCushionBoostRatio > 1
                    ? `${rules.evalCushionBoostRatio}x ≥+${rules.evalCushionTriggerPct}%`
                    : 'Cushion OFF'}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-400">02. Soft Daily Circuit Breaker</span>
                <span className="font-mono text-slate-200">
                  Halt -{(rules.dailyDrawdownLimitPct * rules.softDailyStopRatio).toFixed(2)}% (-$
                  {Math.round(
                    (rules.accountSize *
                      rules.dailyDrawdownLimitPct *
                      rules.softDailyStopRatio) /
                      100
                  )}
                  )
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-400">03. Drawdown De-Leveraging</span>
                <span className="font-mono text-slate-200">
                  0.5x at -{(rules.maxDrawdownLimitPct * rules.deleveragingRatio).toFixed(2)}% ($
                  {Math.round(
                    rules.accountSize *
                      (1 - (rules.maxDrawdownLimitPct * rules.deleveragingRatio) / 100)
                  ).toLocaleString('en-US')}
                  )
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <span className="text-slate-400">04. Hard Lock &amp; Master Gate</span>
                <span className="font-mono text-slate-200">
                  $
                  {Math.round(
                    rules.accountSize *
                      (1 - (rules.maxDrawdownLimitPct * rules.hardEquityLockRatio) / 100)
                  ).toLocaleString('en-US')}
                  {rules.restrictMacroNews ? ' · ±5m News + 35% Cap' : ' · News Allowed'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('montecarlo')}
            className="mt-4 w-full rounded-md bg-slate-800 py-2.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-700"
          >
            Stress-Test OOS on $5k 2-Step Pro →
          </button>
        </div>
      </section>

      {/* Correlation Heatmap + Active Strategy Performance Table */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Pairwise Daily Return Correlation Matrix
              </h2>
              <p className="text-xs text-slate-400">
                Empirical |r| = {correlationMatrix.avgAbsOffDiagonal.toFixed(3)} across independent sessions & asset classes
              </p>
            </div>
          </div>
          <CorrelationHeatmap
            strategyIds={correlationMatrix.strategyIds}
            matrix={correlationMatrix.matrix}
          />
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Active Strategy OOS Performance
              </h2>
              <p className="text-xs text-slate-400">
                Real out-of-sample expectancy, profit factor, and trade count
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('strategies')}
              className="whitespace-nowrap shrink-0 text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Papers & MT5 EA →
            </button>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#121824]">
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Strategy</th>
                  <th className="py-2 px-2 text-right font-medium">Trades</th>
                  <th className="py-2 px-2 text-right font-medium">Win %</th>
                  <th className="py-2 px-2 text-right font-medium">PF</th>
                  <th className="py-2 pl-2 text-right font-medium">Exp (R)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {backtest.strategySummaries.map((s) => {
                  const def = STRATEGY_MAP[s.strategyId];
                  return (
                    <tr key={s.strategyId} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-sans">
                        <div className="font-medium text-slate-100">{def.shortName}</div>
                        <div className="text-[11px] text-slate-500">
                          {def.archetype} · {def.symbol}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-300">
                        {s.outOfSample.tradeCount}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-300">
                        {s.outOfSample.winRatePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-100">
                        {s.outOfSample.profitFactor.toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-semibold ${
                          s.outOfSample.expectancyR >= 0
                            ? 'text-emerald-400'
                            : 'text-red-400'
                        }`}
                      >
                        {s.outOfSample.expectancyR >= 0 ? '+' : ''}
                        {s.outOfSample.expectancyR.toFixed(3)}R
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
