import React from 'react';
import {
  generateMql5ExpertAdvisor,
  STRATEGY_DEFINITIONS,
} from '../quant/strategies';
import {
  PortfolioBacktestResult,
  PropFirmRules,
  StrategyId,
} from '../quant/types';

interface StrategiesViewProps {
  backtest: PortfolioBacktestResult;
  activeStrategies: StrategyId[];
  strategyRiskPct: Record<StrategyId, number>;
  propFirmRules: PropFirmRules;
  onToggleStrategy: (id: StrategyId) => void;
  onChangeRiskPct: (id: StrategyId, risk: number) => void;
}

export const StrategiesView: React.FC<StrategiesViewProps> = ({
  backtest,
  activeStrategies,
  strategyRiskPct,
  propFirmRules,
  onToggleStrategy,
  onChangeRiskPct,
}) => {
  const summaryMap = new Map(
    backtest.strategySummaries.map((s) => [s.strategyId, s])
  );

  const handleDownloadMq5 = () => {
    const code = generateMql5ExpertAdvisor(
      activeStrategies,
      strategyRiskPct,
      propFirmRules
    );
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'PrinceQuant_FundingPips_5k_Sprint.mq5';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-blue-400">
            Academic Literature Synthesis · Real-Data Calibrated for FundingPips $5k Pro
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-50">
            Uncorrelated Quantitative Strategy Catalog
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            16 orthogonal intraday models spanning FX Majors &amp; Crosses, US Indices, EU
            Equities, Precious Metals, and WTI Crude—empirically verified positive in both
            In-Sample and Out-of-Sample real hourly bars with 0.01-lot FundingPips sizing.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadMq5}
          className="whitespace-nowrap shrink-0 rounded-md border border-blue-500/40 bg-blue-600/20 px-4 py-2 text-xs font-semibold text-blue-300 transition-colors hover:bg-blue-600/30"
        >
          Download MT5 EA (.mq5)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {STRATEGY_DEFINITIONS.map((strat, index) => {
          const isActive = activeStrategies.includes(strat.id);
          const summary = summaryMap.get(strat.id);
          const riskVal = strategyRiskPct[strat.id] ?? strat.defaultRiskPct;

          return (
            <article
              key={strat.id}
              className={`flex flex-col justify-between rounded-lg border p-6 transition-colors ${
                isActive
                  ? 'border-slate-700/90 bg-[#121824]'
                  : 'border-slate-800/60 bg-[#0F141E]/70 opacity-75'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-400">
                      {String(index + 1).padStart(2, '0')}. {strat.symbol} · {strat.archetype} · {strat.sessionWindow}
                    </div>
                    <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
                      {strat.name}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleStrategy(strat.id)}
                    disabled={isActive && activeStrategies.length <= 1}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    } disabled:opacity-40`}
                  >
                    {isActive ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-slate-300">{strat.summary}</p>

                <div className="border-t border-slate-800/80 pt-3 text-xs space-y-2">
                  <div>
                    <span className="font-medium text-slate-400">Signal Formulation: </span>
                    <span className="font-mono text-slate-200">{strat.mathematicalRule}</span>
                  </div>
                  <div>
                    <span className="font-medium text-slate-400">Decorrelation Thesis: </span>
                    <span className="text-slate-300">{strat.uncorrelatedThesis}</span>
                  </div>
                </div>

                {/* Citations */}
                <div className="border-t border-slate-800/80 pt-3">
                  <p className="text-xs font-medium text-slate-400">
                    Academic Citations
                  </p>
                  <ul className="mt-2 space-y-2 text-xs text-slate-300">
                    {strat.citations.map((c) => (
                      <li key={c.title} className="leading-snug">
                        <span className="font-semibold text-slate-200">
                          {c.authors} ({c.year})
                        </span>{' '}
                        — <em>“{c.title}”</em>,{' '}
                        <span className="text-slate-400">{c.journal}.</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 border-t border-slate-800/80 pt-4 space-y-4">
                {summary ? (
                  <div className="grid grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">IS Expectancy</div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          summary.inSample.expectancyR >= 0
                            ? 'text-blue-400'
                            : 'text-red-400'
                        }`}
                      >
                        {summary.inSample.expectancyR >= 0 ? '+' : ''}
                        {summary.inSample.expectancyR.toFixed(3)}R
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">OOS Expectancy</div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          summary.outOfSample.expectancyR >= 0
                            ? 'text-emerald-400'
                            : 'text-red-400'
                        }`}
                      >
                        {summary.outOfSample.expectancyR >= 0 ? '+' : ''}
                        {summary.outOfSample.expectancyR.toFixed(3)}R
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">OOS Profit Factor</div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {summary.outOfSample.profitFactor.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">OOS Trades</div>
                      <div className="mt-0.5 font-semibold text-slate-200">
                        {summary.outOfSample.tradeCount}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Enable strategy to compute In-Sample and Out-of-Sample real bar metrics.
                  </p>
                )}

                <div className="flex items-center justify-between gap-4">
                  <label
                    htmlFor={`risk-${strat.id}`}
                    className="text-xs font-medium text-slate-400"
                  >
                    Risk Allocation per Trade ($5k)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      id={`risk-${strat.id}`}
                      type="range"
                      min="0.15"
                      max="1.2"
                      step="0.05"
                      value={riskVal}
                      onChange={(e) =>
                        onChangeRiskPct(strat.id, Number(e.target.value))
                      }
                      className="w-32 accent-blue-500"
                    />
                    <span className="w-12 text-right font-mono text-xs font-semibold tabular-nums text-slate-100">
                      {riskVal.toFixed(2)}%
                    </span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
