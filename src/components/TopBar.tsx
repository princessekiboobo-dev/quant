import React from 'react';
import type { CandleTimeframe } from '../quant/types';

export type WorkspaceTab =
  | 'overview'
  | 'strategies'
  | 'backtest'
  | 'montecarlo'
  | 'execution';

interface TopBarProps {
  activeTab: WorkspaceTab;
  timeframe: CandleTimeframe;
  isFundingPipsDirect?: boolean;
  onSelectTab: (tab: WorkspaceTab) => void;
  onSelectTimeframe: (tf: CandleTimeframe) => void;
  onRunStressTest: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'strategies', label: 'Strategies' },
  { id: 'backtest', label: 'IS/OOS Backtest' },
  { id: 'montecarlo', label: 'Monte Carlo' },
  { id: 'execution', label: 'Prop Execution' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  timeframe,
  isFundingPipsDirect = false,
  onSelectTab,
  onSelectTimeframe,
  onRunStressTest,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F17]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-4 py-3 sm:px-6">
        {/* Zone 1: Wordmark + Live 1M Feed Indicator */}
        <div className="flex items-center gap-3">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('overview');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            The Prince Quant
          </a>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono font-medium text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {isFundingPipsDirect ? 'FundingPips Direct M1' : `${timeframe.toUpperCase()} Live Feed`}
          </span>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded ${
                  isActive
                    ? 'text-slate-50 border-b-2 border-blue-500 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Timeframe Resolution Toggle + Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center rounded-md border border-slate-700/80 bg-[#121824] p-0.5 text-xs font-mono">
            {(['1m', '5m', '15m', '1h'] as CandleTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onSelectTimeframe(tf)}
                className={`rounded px-2 py-1 font-semibold transition-colors ${
                  timeframe === tf
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRunStressTest}
            className="whitespace-nowrap shrink-0 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Run Stress Test
          </button>
        </div>
      </div>

      {/* Mobile navigation row */}
      <nav
        aria-label="Mobile Navigation"
        className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-slate-800/70 px-4 py-2 text-xs"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 font-medium transition-colors ${
                isActive ? 'text-blue-400 border-b border-blue-500' : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
