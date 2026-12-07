import React, { useMemo, useState } from 'react';
import { STRATEGY_MAP } from '../quant/strategies';
import {
  PortfolioBacktestResult,
  RealMarketDatasetMeta,
  StrategyId,
} from '../quant/types';
import { EquityCurveChart } from './Charts';

interface BacktestViewProps {
  backtest: PortfolioBacktestResult;
  marketMeta: RealMarketDatasetMeta;
  inSampleRatio: number;
  spreadStressMultiplier: number;
  enableContiProtection: boolean;
  isRefreshingFeed: boolean;
  onRefreshFeed: () => void;
  onChangeInSampleRatio: (ratio: number) => void;
  onChangeSpreadStress: (mult: number) => void;
  onToggleContiProtection: (enabled: boolean) => void;
}

export const BacktestView: React.FC<BacktestViewProps> = ({
  backtest,
  marketMeta,
  inSampleRatio,
  spreadStressMultiplier,
  enableContiProtection,
  isRefreshingFeed,
  onRefreshFeed,
  onChangeInSampleRatio,
  onChangeSpreadStress,
  onToggleContiProtection,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | 'IS' | 'OOS'>('OOS');
  const [strategyFilter, setStrategyFilter] = useState<'ALL' | StrategyId>('ALL');

  const filteredTrades = useMemo(() => {
    return backtest.allTrades
      .filter((t) => (phaseFilter === 'ALL' ? true : t.samplePhase === phaseFilter))
      .filter((t) =>
        strategyFilter === 'ALL' ? true : t.strategyId === strategyFilter
      )
      .slice(-80)
      .reverse();
  }, [backtest.allTrades, phaseFilter, strategyFilter]);

  const { inSampleMetrics: isM, outOfSampleMetrics: oos } = backtest;
  const rules = backtest.config.propFirmRules;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-400">
            Real Yahoo Finance 1H OHLCV ({marketMeta.startDate} to {marketMeta.endDate}) · Conservative SL-First Intra-Bar Fills
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-50">
            In-Sample & Out-of-Sample Real-Data Backtest
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Replays {marketMeta.totalSymbolBars.toLocaleString('en-US')} real hourly bars across 13 CFDs
            on FundingPips $5,000 2-Step Pro ({rules.commissionTier === 'zero' ? 'Zero $7/lot' : 'Standard $5/lot'})
            with rollover widening and slippage drag.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label
              htmlFor="is-split-select"
              className="block text-xs font-medium text-slate-400"
            >
              IS / OOS Split
            </label>
            <select
              id="is-split-select"
              value={inSampleRatio}
              onChange={(e) => onChangeInSampleRatio(Number(e.target.value))}
              className="rounded-md border border-slate-700 bg-[#121824] px-3 py-2 text-xs font-medium text-slate-100"
            >
              <option value={0.5}>50% IS / 50% OOS</option>
              <option value={0.6}>60% IS / 40% OOS</option>
              <option value={0.7}>70% IS / 30% OOS</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="spread-stress-select"
              className="block text-xs font-medium text-slate-400"
            >
              Spread & Slippage Regime
            </label>
            <select
              id="spread-stress-select"
              value={spreadStressMultiplier}
              onChange={(e) => onChangeSpreadStress(Number(e.target.value))}
              className="rounded-md border border-slate-700 bg-[#121824] px-3 py-2 text-xs font-medium text-slate-100"
            >
              <option value={1.0}>1.0x FundingPips Live Spread</option>
              <option value={1.5}>1.5x Elevated Volatility</option>
              <option value={2.0}>2.0x Rollover / News Stress</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => onToggleContiProtection(!enableContiProtection)}
            className={`whitespace-nowrap shrink-0 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
              enableContiProtection
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            4-Layer Guard: {enableContiProtection ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            disabled={isRefreshingFeed}
            onClick={onRefreshFeed}
            className="whitespace-nowrap shrink-0 rounded-md border border-slate-700 bg-[#121824] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-50"
          >
            {isRefreshingFeed ? 'Refreshing...' : 'Refresh Live Bars'}
          </button>
        </div>
      </div>

      {/* IS vs OOS Comparison Table */}
      <section className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-slate-100">
          In-Sample vs Out-of-Sample Statistical Validation ($5,000 FundingPips 2-Step Pro)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 font-sans text-slate-400">
                <th className="py-2 pr-3 font-medium">Sample Phase</th>
                <th className="py-2 px-2 text-right font-medium">Trades</th>
                <th className="py-2 px-2 text-right font-medium">Win %</th>
                <th className="py-2 px-2 text-right font-medium">Net Return</th>
                <th className="py-2 px-2 text-right font-medium">PF</th>
                <th className="py-2 px-2 text-right font-medium">Exp (R)</th>
                <th className="py-2 px-2 text-right font-medium">Sharpe</th>
                <th className="py-2 px-2 text-right font-medium">Static DD</th>
                <th className="py-2 px-2 text-right font-medium">Daily DD</th>
                <th className="py-2 px-2 text-right font-medium">Consistency</th>
                <th className="py-2 px-2 text-right font-medium">Costs ($)</th>
                <th className="py-2 pl-2 text-right font-medium">Prop Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {[
                {
                  label: 'In-Sample (Training)',
                  color: 'text-blue-400',
                  m: isM,
                },
                {
                  label: 'Out-of-Sample (Unseen)',
                  color: 'text-emerald-400',
                  m: oos,
                },
              ].map(({ label, color, m }) => (
                <tr key={label}>
                  <td className={`py-3 pr-3 font-sans font-semibold ${color}`}>
                    {label}
                  </td>
                  <td className="py-3 px-2 text-right">{m.tradeCount}</td>
                  <td className="py-3 px-2 text-right">{m.winRatePct.toFixed(1)}%</td>
                  <td
                    className={`py-3 px-2 text-right ${
                      m.netReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {m.netReturnPct >= 0 ? '+' : ''}
                    {m.netReturnPct.toFixed(2)}%
                  </td>
                  <td className="py-3 px-2 text-right">{m.profitFactor.toFixed(2)}</td>
                  <td
                    className={`py-3 px-2 text-right ${
                      m.expectancyR >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {m.expectancyR >= 0 ? '+' : ''}
                    {m.expectancyR.toFixed(3)}R
                  </td>
                  <td className="py-3 px-2 text-right">{m.sharpeRatio.toFixed(2)}</td>
                  <td className="py-3 px-2 text-right text-amber-300">
                    {m.staticDrawdownPct.toFixed(2)}%
                  </td>
                  <td className="py-3 px-2 text-right text-amber-300">
                    {m.maxDailyDrawdownPct.toFixed(2)}%
                  </td>
                  <td className="py-3 px-2 text-right text-slate-200">
                    {m.consistencyRatioPct.toFixed(1)}%
                  </td>
                  <td className="py-3 px-2 text-right text-slate-400">
                    ${(m.totalCommissions + m.totalSpreadSlippage).toFixed(0)}
                  </td>
                  <td className="py-3 pl-2 text-right font-sans">
                    {m.breachedMaxLimit || m.breachedDailyLimit ? (
                      <span className="text-red-400 font-semibold">BREACHED</span>
                    ) : (
                      <span className="text-emerald-400 font-semibold">PASSED</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real OOS Rolling 22-Trading-Day (1 Calendar Month) Both-Steps Sprint Verification */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-4">
          <p className="text-xs text-slate-400">Real OOS 22d Both-Steps Pass</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-400">
            {backtest.evalSprintStats.bothStepsPassPct.toFixed(1)}%
            <span className="ml-2 text-xs font-normal text-slate-400">
              ({backtest.evalSprintStats.totalRollingWindows} starts)
            </span>
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500">
            Phase 1 +6% inside 22d: {backtest.evalSprintStats.p1PassPct.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-4">
          <p className="text-xs text-slate-400">Real Median Time to Funded</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-50">
            {backtest.evalSprintStats.medianDaysBothSteps} trading days
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500">
            Phase 1 median: {backtest.evalSprintStats.medianDaysPhase1}d · Target &le;22d (1 mo)
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-4">
          <p className="text-xs text-slate-400">Rolling Window Breach Rate</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-amber-300">
            {backtest.evalSprintStats.ruinPct.toFixed(1)}%
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500">
            Tested across chronological unseen OOS starts
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-4">
          <p className="text-xs text-slate-400">Portfolio Trade Cadence (OOS)</p>
          <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-blue-400">
            ~{backtest.evalSprintStats.tradesPerMonth.toFixed(0)} trades / mo
          </p>
          <p className="mt-1 text-[11px] font-mono text-slate-500">
            {backtest.evalSprintStats.tradesPerDay.toFixed(2)} trades / trading day across 16 algos
          </p>
        </div>
      </section>

      {/* Equity Curve */}
      <section className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Real-Bar Equity Trajectory & FundingPips Static Guard
          </h2>
          <span className="font-mono text-xs text-slate-400">
            Protection Layer Triggers (OOS): {oos.protectionTriggers} · Profitable Days &ge;$25: {oos.profitableDaysCount}
          </span>
        </div>
        <EquityCurveChart
          points={backtest.equityCurve}
          initialBalance={rules.accountSize}
          height={260}
        />
      </section>

      {/* Real 2024–2026 Cycle Regime Performance Table */}
      <section className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
        <h2 className="mb-3 font-display text-base font-semibold text-slate-100">
          Real Macro Market Regime Breakdown (2024–2026)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 font-sans text-slate-400">
                <th className="py-2 pr-3 font-medium">Market Regime</th>
                <th className="py-2 px-2 font-medium">Sample</th>
                <th className="py-2 px-2 text-right font-medium">Trades</th>
                <th className="py-2 px-2 text-right font-medium">Win %</th>
                <th className="py-2 px-2 text-right font-medium">PF</th>
                <th className="py-2 px-2 text-right font-medium">Expectancy</th>
                <th className="py-2 px-2 text-right font-medium">Cycle Return</th>
                <th className="py-2 pl-2 text-right font-medium">Cycle Max DD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {backtest.cycleBreakdowns.map((c) => (
                <tr key={c.cycleId} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-sans">
                    <div className="font-medium text-slate-100">{c.label}</div>
                    <div className="text-[11px] text-slate-500">{c.period}</div>
                  </td>
                  <td className="py-2.5 px-2">
                    <span
                      className={
                        c.samplePhase === 'OOS'
                          ? 'text-emerald-400'
                          : c.samplePhase === 'IS'
                            ? 'text-blue-400'
                            : 'text-slate-300'
                      }
                    >
                      {c.samplePhase}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{c.trades}</td>
                  <td className="py-2.5 px-2 text-right text-slate-300">
                    {c.winRatePct.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-100">
                    {c.profitFactor.toFixed(2)}
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right ${
                      c.expectancyR >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {c.expectancyR >= 0 ? '+' : ''}
                    {c.expectancyR.toFixed(3)}R
                  </td>
                  <td
                    className={`py-2.5 px-2 text-right font-semibold ${
                      c.netReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {c.netReturnPct >= 0 ? '+' : ''}
                    {c.netReturnPct.toFixed(2)}%
                  </td>
                  <td className="py-2.5 pl-2 text-right text-amber-300">
                    {c.maxDrawdownPct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Trade Ledger */}
      <section className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Real Historical Execution Ledger (Latest 80 Fills)
            </h2>
            <p className="text-xs text-slate-400">
              Shows exact UTC entry timestamps, 0.01-stepped lots, commission + spread drag, and R-multiple
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-md bg-slate-900 p-1">
              {(['OOS', 'IS', 'ALL'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPhaseFilter(p)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    phaseFilter === p
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <select
              aria-label="Filter trade ledger by strategy"
              value={strategyFilter}
              onChange={(e) =>
                setStrategyFilter(e.target.value as 'ALL' | StrategyId)
              }
              className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="ALL">All Active Strategies</option>
              {backtest.config.activeStrategies.map((id) => (
                <option key={id} value={id}>
                  {STRATEGY_MAP[id].shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead className="sticky top-0 bg-[#121824] border-b border-slate-800 font-sans text-slate-400">
              <tr>
                <th className="py-2 pr-3 font-medium">Trade ID</th>
                <th className="py-2 px-2 font-medium">Strategy</th>
                <th className="py-2 px-2 font-medium">Phase</th>
                <th className="py-2 px-2 font-medium">Side</th>
                <th className="py-2 px-2 font-medium">Entry Time (UTC)</th>
                <th className="py-2 px-2 text-right font-medium">Lots</th>
                <th className="py-2 px-2 text-right font-medium">Costs ($)</th>
                <th className="py-2 px-2 text-right font-medium">R-Mult</th>
                <th className="py-2 px-2 text-right font-medium">Net P&L</th>
                <th className="py-2 pl-2 text-right font-medium">Exit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredTrades.map((t) => (
                <tr key={t.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 text-slate-400">{t.id}</td>
                  <td className="py-2 px-2 font-sans text-slate-200">
                    {STRATEGY_MAP[t.strategyId].shortName}
                  </td>
                  <td className="py-2 px-2">
                    <span
                      className={
                        t.samplePhase === 'OOS' ? 'text-emerald-400' : 'text-blue-400'
                      }
                    >
                      {t.samplePhase}
                    </span>
                  </td>
                  <td
                    className={`py-2 px-2 font-semibold ${
                      t.side === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {t.side}
                  </td>
                  <td className="py-2 px-2 text-slate-400">{t.entryTime}</td>
                  <td className="py-2 px-2 text-right text-slate-300">
                    {t.lots.toFixed(2)}
                  </td>
                  <td className="py-2 px-2 text-right text-slate-400">
                    ${(t.commissionCost + t.spreadAndSlippageCost).toFixed(2)}
                  </td>
                  <td
                    className={`py-2 px-2 text-right ${
                      t.rMultiple >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {t.rMultiple >= 0 ? '+' : ''}
                    {t.rMultiple.toFixed(2)}R
                  </td>
                  <td
                    className={`py-2 px-2 text-right font-semibold ${
                      t.netPnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {t.netPnl >= 0 ? '+' : ''}${t.netPnl.toFixed(2)}
                  </td>
                  <td className="py-2 pl-2 text-right text-slate-400">
                    {t.exitReason}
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
