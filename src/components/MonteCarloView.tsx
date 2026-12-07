import React from 'react';
import {
  MonteCarloConfig,
  MonteCarloMethod,
  MonteCarloResult,
  PropFirmRules,
} from '../quant/types';
import { DrawdownHistogram, MonteCarloFanChart } from './Charts';

interface MonteCarloViewProps {
  result: MonteCarloResult;
  config: MonteCarloConfig;
  rules: PropFirmRules;
  onUpdateConfig: (partial: Partial<MonteCarloConfig>) => void;
  onApplyOptimalRisk: (optimalRiskPct: number) => void;
}

export const MonteCarloView: React.FC<MonteCarloViewProps> = ({
  result,
  config,
  rules,
  onUpdateConfig,
  onApplyOptimalRisk,
}) => {
  const safeThreshold = rules.maxDrawdownLimitPct * rules.hardEquityLockRatio;
  const isP99Safe = result.p99MaxDdPct <= safeThreshold;
  const targetDollars = rules.accountSize * (rules.profitTargetPct / 100);
  const staticFloorDollars = rules.accountSize * (1 - rules.maxDrawdownLimitPct / 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-blue-400">
            FundingPips 2-Step Pro ($5,000) · Strictly Out-of-Sample Real Trades Only
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-50">
            FundingPips $5k Pro Monte Carlo Stress Testing
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Resamples {result.sourceTradeCount} unseen OOS real-data trades across{' '}
            {config.iterations.toLocaleString('en-US')} paths testing Phase 1 &amp; Phase 2 (+6% /
            +${targetDollars} targets), 3% dynamic daily loss, 6% static floor ($
            {staticFloorDollars.toLocaleString('en-US')}), and the 35% Master consistency cap.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label
              htmlFor="mc-iterations"
              className="block text-xs font-medium text-slate-400"
            >
              Simulations
            </label>
            <select
              id="mc-iterations"
              value={config.iterations}
              onChange={(e) =>
                onUpdateConfig({ iterations: Number(e.target.value) })
              }
              className="rounded-md border border-slate-700 bg-[#121824] px-3 py-2 text-xs font-medium text-slate-100"
            >
              <option value={1000}>1,000 Paths</option>
              <option value={5000}>5,000 Paths</option>
              <option value={10000}>10,000 Paths</option>
              <option value={20000}>20,000 Paths</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="mc-horizon"
              className="block text-xs font-medium text-slate-400"
            >
              Path Horizon
            </label>
            <select
              id="mc-horizon"
              value={config.horizonTrades ?? 250}
              onChange={(e) =>
                onUpdateConfig({ horizonTrades: Number(e.target.value) })
              }
              className="rounded-md border border-slate-700 bg-[#121824] px-3 py-2 text-xs font-medium text-slate-100"
            >
              <option value={250}>250 Trades (Eval Window)</option>
              <option value={500}>500 Trades (Full OOS Horizon)</option>
              <option value={0}>Full OOS Sample ({result.sourceTradeCount})</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="mc-method"
              className="block text-xs font-medium text-slate-400"
            >
              Resampling Mode
            </label>
            <select
              id="mc-method"
              value={config.method}
              onChange={(e) =>
                onUpdateConfig({ method: e.target.value as MonteCarloMethod })
              }
              className="rounded-md border border-slate-700 bg-[#121824] px-3 py-2 text-xs font-medium text-slate-100"
            >
              <option value="permutation">Trade Permutation (Shuffle)</option>
              <option value="bootstrap">Bootstrap (With Replacement)</option>
              <option value="block_slippage_stress">
                Block Bootstrap + Slippage Shock
              </option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="mc-risk-scale"
              className="block text-xs font-medium text-slate-400"
            >
              Risk Scale ({config.riskScaleMultiplier.toFixed(2)}x)
            </label>
            <input
              id="mc-risk-scale"
              type="range"
              min="0.5"
              max="2.5"
              step="0.1"
              value={config.riskScaleMultiplier}
              onChange={(e) =>
                onUpdateConfig({ riskScaleMultiplier: Number(e.target.value) })
              }
              className="h-9 w-32 accent-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={() => onUpdateConfig({ seed: config.seed + 1 })}
            className="whitespace-nowrap shrink-0 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            Re-Seed Simulation
          </button>
        </div>
      </div>

      {/* 4-Column FundingPips 2-Step Pro Tail Risk KPI Strip */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">1-Mo Both-Steps Pass (&le;22d)</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-400">
            {result.oneMonthBothStepsPassPct.toFixed(1)}%
            <span className="ml-2 text-sm font-normal text-slate-300">
              (Med {result.medianDaysBothSteps}d · Avg {result.avgDaysBothSteps.toFixed(1)}d)
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono">
            1-Mo P1: {result.oneMonthPhase1PassPct.toFixed(1)}% (Med {result.medianDaysPhase1}d) · P1&times;P2 Full: {result.twoStepPassProbabilityPct.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">FundingPips Ruin Probability</p>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              result.ruinProbabilityPct <= 2
                ? 'text-emerald-400'
                : result.ruinProbabilityPct <= 10
                  ? 'text-amber-400'
                  : 'text-red-400'
            }`}
          >
            {result.ruinProbabilityPct.toFixed(2)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono">
            3% Daily breach: {result.dailyBreachProbabilityPct.toFixed(2)}% · Static ${staticFloorDollars.toLocaleString('en-US')}
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">95th / 99th Percentile Static DD</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-50">
            {result.p95MaxDdPct.toFixed(2)}%
            <span
              className={`ml-2 text-base ${
                isP99Safe ? 'text-blue-400' : 'text-red-400'
              }`}
            >
              / {result.p99MaxDdPct.toFixed(2)}%
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono">
            Conti Ceiling: {safeThreshold.toFixed(1)}% (Limit {rules.maxDrawdownLimitPct}% Static)
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5">
          <p className="text-xs text-slate-400">Optimal Risk &amp; 35% Consistency</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-400">
            {result.optimalContiRiskPct.toFixed(2)}%
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              / trade · {result.consistencyPassPct.toFixed(0)}% cons.
            </span>
          </p>
          <button
            type="button"
            onClick={() => onApplyOptimalRisk(result.optimalContiRiskPct)}
            className="mt-2 text-xs font-semibold text-blue-400 hover:text-blue-300"
          >
            Apply Optimal Sizing to Portfolio →
          </button>
        </div>
      </section>

      {/* Equity Fan & Drawdown Distribution */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                OOS Monte Carlo Equity Percentile Fan (P5–P95)
              </h2>
              <p className="text-xs text-slate-400">
                Green dashed: +{rules.profitTargetPct}% (+${targetDollars}) Phase Target · Red dashed: -
                {rules.maxDrawdownLimitPct}% Static Floor (${staticFloorDollars.toLocaleString('en-US')})
              </p>
            </div>
            <div className="font-mono text-xs text-slate-300 tabular-nums">
              Median Return: +{result.medianReturnPct.toFixed(1)}%
            </div>
          </div>
          <MonteCarloFanChart
            fanSeries={result.fanSeries}
            samplePaths={result.samplePaths}
            profitTargetPct={rules.profitTargetPct}
            maxDrawdownLimitPct={rules.maxDrawdownLimitPct}
          />
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-[#121824] p-5 lg:col-span-5">
          <div className="mb-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Static Drawdown Tail Distribution
            </h2>
            <p className="text-xs text-slate-400">
              Max excursion below $5,000 across{' '}
              {config.iterations.toLocaleString('en-US')} runs (Red = breaches $4,700)
            </p>
          </div>
          <DrawdownHistogram
            bins={result.drawdownHistogram}
            maxLimitPct={rules.maxDrawdownLimitPct}
          />
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800 pt-3 text-xs font-mono tabular-nums">
            <div>
              <span className="font-sans text-slate-500">P50 Static DD: </span>
              <span className="text-slate-200">{result.p50MaxDdPct.toFixed(2)}%</span>
            </div>
            <div>
              <span className="font-sans text-slate-500">P75 Static DD: </span>
              <span className="text-slate-200">{result.p75MaxDdPct.toFixed(2)}%</span>
            </div>
            <div>
              <span className="font-sans text-slate-500">P99 Static DD: </span>
              <span className={isP99Safe ? 'text-emerald-400' : 'text-red-400'}>
                {result.p99MaxDdPct.toFixed(2)}%
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
