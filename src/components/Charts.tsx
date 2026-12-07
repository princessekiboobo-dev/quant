import React, { useMemo, useState } from 'react';
import { INSTRUMENT_SPECS } from '../quant/marketData';
import { STRATEGY_MAP } from '../quant/strategies';
import {
  EquityPoint,
  InstrumentSymbol,
  MonteCarloFanStep,
  MonteCarloHistogramBin,
  StrategyId,
  TickBar,
} from '../quant/types';

interface EquityCurveChartProps {
  points: EquityPoint[];
  initialBalance: number;
  height?: number;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  points,
  initialBalance,
  height = 290,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const sampled = useMemo(() => {
    if (points.length <= 220) return points;
    const step = Math.ceil(points.length / 220);
    const arr: EquityPoint[] = [];
    for (let i = 0; i < points.length; i += step) arr.push(points[i]);
    if (arr[arr.length - 1] !== points[points.length - 1]) {
      arr.push(points[points.length - 1]);
    }
    return arr;
  }, [points]);

  const width = 920;
  const padL = 68;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const staticFloorVal = initialBalance * 0.94;
  const targetVal = initialBalance * 1.06;

  const minEq = useMemo(
    () => Math.min(initialBalance * 0.935, ...sampled.map((p) => p.equity)),
    [sampled, initialBalance]
  );
  const maxEq = useMemo(
    () => Math.max(initialBalance * 1.07, ...sampled.map((p) => p.equity)),
    [sampled, initialBalance]
  );
  const eqRange = Math.max(100, maxEq - minEq);

  const formatYLabel = (val: number) => {
    if (initialBalance < 20_000) {
      return `$${Math.round(val).toLocaleString('en-US')}`;
    }
    return `$${(val / 1000).toFixed(1)}k`;
  };

  const toX = (i: number) =>
    padL + (i / Math.max(1, sampled.length - 1)) * plotW;
  const toY = (val: number) =>
    padT + plotH - ((val - minEq) / eqRange) * plotH;

  const equityPath = useMemo(() => {
    return sampled
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(p.equity).toFixed(1)}`)
      .join(' ');
  }, [sampled, minEq, eqRange]);

  const areaPath = useMemo(() => {
    if (sampled.length === 0) return '';
    return `${equityPath} L${toX(sampled.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${padL},${(padT + plotH).toFixed(1)} Z`;
  }, [equityPath, sampled.length]);

  const splitIndex = sampled.findIndex((p) => p.samplePhase === 'OOS');
  const splitX = splitIndex >= 0 ? toX(splitIndex) : null;

  const activePoint =
    hoverIdx !== null && sampled[hoverIdx]
      ? sampled[hoverIdx]
      : sampled[sampled.length - 1];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minEq + t * eqRange);

  return (
    <div className="w-full" data-testid="equity-curve-chart">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span>
            Date: <strong className="font-mono text-slate-200">{activePoint?.date ?? '—'}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Phase:{' '}
            <strong className={activePoint?.samplePhase === 'OOS' ? 'text-emerald-400 font-mono' : 'text-blue-400 font-mono'}>
              {activePoint?.samplePhase === 'OOS' ? 'Out-of-Sample' : 'In-Sample'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Equity:{' '}
            <strong className="font-mono tabular-nums text-slate-100">
              ${(activePoint ? activePoint.equity : initialBalance).toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            DD:{' '}
            <strong className="font-mono tabular-nums text-amber-400">
              {activePoint ? activePoint.drawdownPct.toFixed(2) : '0.00'}%
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="text-blue-400">In-Sample (Training)</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-400">Out-of-Sample (Validation)</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const idx = Math.round(((relX - padL) / plotW) * (sampled.length - 1));
          if (idx >= 0 && idx < sampled.length) setHoverIdx(idx);
        }}
      >
        <defs>
          <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((val, idx) => {
          const y = toY(val);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="#1E293B"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {formatYLabel(val)}
              </text>
            </g>
          );
        })}

        {/* FundingPips $4,700 (-6% Static Floor) & $5,300 (+6% Eval Target) */}
        <line
          x1={padL}
          x2={width - padR}
          y1={toY(staticFloorVal)}
          y2={toY(staticFloorVal)}
          stroke="#EF4444"
          strokeOpacity="0.55"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text
          x={width - padR - 4}
          y={toY(staticFloorVal) - 4}
          textAnchor="end"
          className="fill-red-400/80 text-[9px] font-mono"
        >
          -6% Static Floor (${Math.round(staticFloorVal).toLocaleString('en-US')})
        </text>
        <line
          x1={padL}
          x2={width - padR}
          y1={toY(targetVal)}
          y2={toY(targetVal)}
          stroke="#10B981"
          strokeOpacity="0.4"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <text
          x={width - padR - 4}
          y={toY(targetVal) - 4}
          textAnchor="end"
          className="fill-emerald-400/80 text-[9px] font-mono"
        >
          +6% Phase Target (${Math.round(targetVal).toLocaleString('en-US')})
        </text>

        {splitX !== null && (
          <g>
            <rect
              x={splitX}
              y={padT}
              width={width - padR - splitX}
              height={plotH}
              fill="#10B981"
              fillOpacity="0.04"
            />
            <line
              x1={splitX}
              x2={splitX}
              y1={padT}
              y2={padT + plotH}
              stroke="#34D399"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <text
              x={splitX + 6}
              y={padT + 14}
              className="fill-emerald-400 text-[10px] font-mono"
            >
              OOS Split
            </text>
          </g>
        )}

        <path d={areaPath} fill="url(#eqFill)" />
        <path
          d={equityPath}
          fill="none"
          stroke="#10B981"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {hoverIdx !== null && sampled[hoverIdx] && (
          <g>
            <line
              x1={toX(hoverIdx)}
              x2={toX(hoverIdx)}
              y1={padT}
              y2={padT + plotH}
              stroke="#475569"
              strokeWidth="1"
            />
            <circle
              cx={toX(hoverIdx)}
              cy={toY(sampled[hoverIdx].equity)}
              r="4"
              fill="#10B981"
              stroke="#0B0F17"
              strokeWidth="2"
            />
          </g>
        )}

        {sampled.length > 0 && (
          <>
            <text
              x={padL}
              y={height - 8}
              className="fill-slate-500 text-[10px] font-mono"
            >
              {sampled[0].date}
            </text>
            <text
              x={width - padR}
              y={height - 8}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-mono"
            >
              {sampled[sampled.length - 1].date}
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

interface CandlestickChartProps {
  symbol: InstrumentSymbol;
  bars: TickBar[];
  height?: number;
  maxBars?: number;
}

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  symbol,
  bars,
  height = 290,
  maxBars = 60,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const spec = INSTRUMENT_SPECS[symbol];
  const decimals = spec?.decimals ?? 4;

  const displayBars = useMemo(() => {
    if (bars.length <= maxBars) return bars;
    return bars.slice(-maxBars);
  }, [bars, maxBars]);

  const width = 920;
  const padL = 68;
  const padR = 64;
  const padT = 20;
  const padB = 40;
  const volH = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB - volH;

  const minPrice = useMemo(() => {
    if (displayBars.length === 0) return 1;
    return Math.min(...displayBars.map((b) => b.low));
  }, [displayBars]);

  const maxPrice = useMemo(() => {
    if (displayBars.length === 0) return 2;
    return Math.max(...displayBars.map((b) => b.high));
  }, [displayBars]);

  const priceRange = Math.max(minPrice * 0.0005, maxPrice - minPrice);
  const maxVol = useMemo(() => {
    if (displayBars.length === 0) return 1;
    return Math.max(1, ...displayBars.map((b) => b.volume));
  }, [displayBars]);

  const toX = (i: number) =>
    padL + (i / Math.max(1, displayBars.length - 1)) * plotW;
  const toY = (val: number) =>
    padT + plotH - ((val - minPrice) / priceRange) * plotH;
  const toVolH = (v: number) => (v / maxVol) * volH;

  const candleW = Math.max(2.5, Math.min(12, (plotW / Math.max(1, displayBars.length)) * 0.72));

  const activeBar =
    hoverIdx !== null && displayBars[hoverIdx]
      ? displayBars[hoverIdx]
      : displayBars[displayBars.length - 1];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minPrice + t * priceRange);

  if (displayBars.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Waiting for {symbol} 1-minute bars from feed...
      </div>
    );
  }

  return (
    <div className="w-full" data-testid="candlestick-chart">
      {/* Telemetry info header */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 font-mono text-slate-300">
          <span className="font-sans font-bold text-slate-100">{symbol} 1M</span>
          <span className="text-slate-500">·</span>
          <span>
            Time: <strong className="text-slate-200">{activeBar?.timestamp ?? '—'}</strong>
          </span>
          <span className="text-slate-500">·</span>
          <span>
            O:{' '}
            <strong className="text-slate-200">
              {activeBar?.open.toFixed(decimals)}
            </strong>
          </span>
          <span>
            H:{' '}
            <strong className="text-emerald-400">
              {activeBar?.high.toFixed(decimals)}
            </strong>
          </span>
          <span>
            L:{' '}
            <strong className="text-red-400">
              {activeBar?.low.toFixed(decimals)}
            </strong>
          </span>
          <span>
            C:{' '}
            <strong
              className={
                activeBar && activeBar.close >= activeBar.open
                  ? 'text-emerald-400'
                  : 'text-red-400'
              }
            >
              {activeBar?.close.toFixed(decimals)}
            </strong>
          </span>
          <span className="text-slate-500">·</span>
          <span>
            Sprd:{' '}
            <strong className="text-amber-400">
              {(activeBar ? activeBar.spread / spec.pipSize : 0).toFixed(1)}p
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-sans">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
          <span>Real-time 1M Feed</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible select-none"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const idx = Math.round(((relX - padL) / plotW) * (displayBars.length - 1));
          if (idx >= 0 && idx < displayBars.length) setHoverIdx(idx);
        }}
      >
        {/* Horizontal Price Grid Lines */}
        {yTicks.map((val, idx) => {
          const y = toY(val);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="#1E293B"
                strokeWidth="1"
              />
              <text
                x={width - padR + 6}
                y={y + 3.5}
                textAnchor="start"
                className="fill-slate-500 text-[9px] font-mono"
              >
                {val.toFixed(decimals)}
              </text>
            </g>
          );
        })}

        {/* Volume Sub-chart baseline */}
        <line
          x1={padL}
          x2={width - padR}
          y1={padT + plotH + 8}
          y2={padT + plotH + 8}
          stroke="#1E293B"
          strokeWidth="1"
          strokeDasharray="2 2"
        />

        {/* Candlesticks & Volume Bars */}
        {displayBars.map((b, i) => {
          const cx = toX(i);
          const isBull = b.close >= b.open;
          const color = isBull ? '#10B981' : '#EF4444';
          const yHigh = toY(b.high);
          const yLow = toY(b.low);
          const yOpen = toY(b.open);
          const yClose = toY(b.close);
          const bodyY = Math.min(yOpen, yClose);
          const bodyH = Math.max(1.8, Math.abs(yClose - yOpen));

          const vH = toVolH(b.volume);
          const vY = padT + plotH + volH - vH;

          return (
            <g key={b.timestampSec}>
              {/* Volume Bar */}
              <rect
                x={cx - candleW / 2}
                y={vY}
                width={candleW}
                height={Math.max(1, vH)}
                fill={color}
                fillOpacity={hoverIdx === i ? 0.6 : 0.22}
              />

              {/* Upper & Lower Wick */}
              <line
                x1={cx}
                x2={cx}
                y1={yHigh}
                y2={yLow}
                stroke={color}
                strokeWidth="1.2"
              />

              {/* Candle Body */}
              <rect
                x={cx - candleW / 2}
                y={bodyY}
                width={candleW}
                height={bodyH}
                fill={isBull ? color : color}
                stroke={color}
                strokeWidth="0.8"
                rx="0.5"
              />
            </g>
          );
        })}

        {/* Hover Crosshair */}
        {hoverIdx !== null && displayBars[hoverIdx] && (
          <g>
            <line
              x1={toX(hoverIdx)}
              x2={toX(hoverIdx)}
              y1={padT}
              y2={padT + plotH + volH}
              stroke="#64748B"
              strokeWidth="0.8"
              strokeDasharray="3 3"
            />
            <line
              x1={padL}
              x2={width - padR}
              y1={toY(displayBars[hoverIdx].close)}
              y2={toY(displayBars[hoverIdx].close)}
              stroke="#64748B"
              strokeWidth="0.8"
              strokeDasharray="3 3"
            />
            {/* Price badge on axis */}
            <rect
              x={width - padR + 2}
              y={toY(displayBars[hoverIdx].close) - 8}
              width={56}
              height={16}
              fill="#1E293B"
              rx="2"
            />
            <text
              x={width - padR + 6}
              y={toY(displayBars[hoverIdx].close) + 3.5}
              className="fill-slate-100 text-[9px] font-mono"
            >
              {displayBars[hoverIdx].close.toFixed(decimals)}
            </text>
          </g>
        )}

        {/* Time X-axis labels */}
        {displayBars.length > 0 && (
          <>
            <text
              x={padL}
              y={height - 6}
              className="fill-slate-500 text-[9px] font-mono"
            >
              {displayBars[0].timestamp.slice(11)} UTC
            </text>
            <text
              x={width - padR}
              y={height - 6}
              textAnchor="end"
              className="fill-slate-500 text-[9px] font-mono"
            >
              {displayBars[displayBars.length - 1].timestamp.slice(11)} UTC (Live M1)
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

interface CorrelationHeatmapProps {
  strategyIds: StrategyId[];
  matrix: number[][];
}

export const CorrelationHeatmap: React.FC<CorrelationHeatmapProps> = ({
  strategyIds,
  matrix,
}) => {
  const getCellStyle = (val: number, isDiag: boolean) => {
    if (isDiag) return 'bg-slate-800/80 text-slate-400';
    const abs = Math.abs(val);
    if (abs < 0.08) return 'bg-emerald-950/50 text-emerald-300';
    if (abs < 0.18) return 'bg-slate-800/40 text-slate-200';
    if (abs < 0.35) return 'bg-amber-950/50 text-amber-300';
    return 'bg-red-950/60 text-red-300';
  };

  return (
    <div className="overflow-x-auto max-h-[420px]" data-testid="correlation-matrix">
      <table className="w-full border-collapse text-[10px] font-mono tabular-nums">
        <thead className="sticky top-0 z-10 bg-[#121824]">
          <tr>
            <th className="sticky left-0 z-20 bg-[#121824] py-1.5 pr-2 text-left font-sans text-[11px] font-medium text-slate-400">
              Strategy
            </th>
            {strategyIds.map((id, idx) => (
              <th
                key={id}
                title={`${STRATEGY_MAP[id].shortName} (${STRATEGY_MAP[id].symbol})`}
                className="px-1 py-1.5 text-center font-medium text-slate-300 whitespace-nowrap"
              >
                <div>S{String(idx + 1).padStart(2, '0')}</div>
                <div className="text-[9px] text-slate-500">{STRATEGY_MAP[id].symbol}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60">
          {strategyIds.map((rowId, r) => (
            <tr key={rowId}>
              <td
                title={STRATEGY_MAP[rowId].name}
                className="sticky left-0 z-10 bg-[#121824] py-1 pr-2 font-sans text-[11px] font-medium text-slate-200 whitespace-nowrap"
              >
                <span className="font-mono text-[10px] text-slate-500 mr-1">
                  S{String(r + 1).padStart(2, '0')}
                </span>
                {STRATEGY_MAP[rowId].shortName}
              </td>
              {strategyIds.map((colId, c) => {
                const val = matrix[r]?.[c] ?? 0;
                const isDiag = r === c;
                return (
                  <td key={colId} className="p-0.5 text-center">
                    <div
                      title={`${STRATEGY_MAP[rowId].shortName} vs ${STRATEGY_MAP[colId].shortName}: ${val.toFixed(3)}`}
                      className={`rounded px-1 py-1 font-mono text-[10px] ${getCellStyle(
                        val,
                        isDiag
                      )}`}
                    >
                      {isDiag ? '1.0' : val.toFixed(2)}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

interface MonteCarloFanChartProps {
  fanSeries: MonteCarloFanStep[];
  samplePaths: number[][];
  profitTargetPct: number;
  maxDrawdownLimitPct: number;
}

export const MonteCarloFanChart: React.FC<MonteCarloFanChartProps> = ({
  fanSeries,
  samplePaths,
  profitTargetPct,
  maxDrawdownLimitPct,
}) => {
  if (fanSeries.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-400">
        No Out-of-Sample trades available for Monte Carlo simulation.
      </div>
    );
  }

  const width = 900;
  const height = 280;
  const padL = 56;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const targetVal = 100 + profitTargetPct;
  const floorVal = 100 - maxDrawdownLimitPct;

  const allVals = fanSeries.flatMap((s) => [s.p5, s.p95]);
  const minV = Math.min(floorVal - 2, ...allVals);
  const maxV = Math.max(targetVal + 5, ...allVals);
  const range = Math.max(10, maxV - minV);

  const toX = (idx: number, total: number) =>
    padL + (idx / Math.max(1, total - 1)) * plotW;
  const toY = (val: number) =>
    padT + plotH - ((val - minV) / range) * plotH;

  const buildBand = (upperKey: 'p95' | 'p75', lowerKey: 'p5' | 'p25') => {
    const top = fanSeries
      .map((s, i) => `${i === 0 ? 'M' : 'L'}${toX(i, fanSeries.length).toFixed(1)},${toY(s[upperKey]).toFixed(1)}`)
      .join(' ');
    const bot = [...fanSeries]
      .reverse()
      .map((s, i) => `L${toX(fanSeries.length - 1 - i, fanSeries.length).toFixed(1)},${toY(s[lowerKey]).toFixed(1)}`)
      .join(' ');
    return `${top} ${bot} Z`;
  };

  const medianPath = fanSeries
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${toX(i, fanSeries.length).toFixed(1)},${toY(s.p50).toFixed(1)}`)
    .join(' ');

  return (
    <div data-testid="monte-carlo-fan">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        {/* Grid */}
        {[floorVal, 100, targetVal].map((val, idx) => {
          const y = toY(val);
          const color =
            idx === 0 ? '#EF4444' : idx === 2 ? '#10B981' : '#334155';
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke={color}
                strokeWidth={idx === 1 ? '1' : '1.2'}
                strokeDasharray={idx === 1 ? undefined : '5 4'}
                strokeOpacity={idx === 1 ? 0.5 : 0.8}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {val.toFixed(0)}%
              </text>
            </g>
          );
        })}

        {/* P5-P95 outer band */}
        <path d={buildBand('p95', 'p5')} fill="#3B82F6" fillOpacity="0.12" />
        {/* P25-P75 inner band */}
        <path d={buildBand('p75', 'p25')} fill="#3B82F6" fillOpacity="0.22" />

        {/* Individual sample trajectories */}
        {samplePaths.slice(0, 14).map((pathArr, pIdx) => {
          const d = pathArr
            .map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i, pathArr.length).toFixed(1)},${toY(v).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={pIdx}
              d={d}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="0.7"
              strokeOpacity="0.24"
            />
          );
        })}

        {/* P50 median path */}
        <path
          d={medianPath}
          fill="none"
          stroke="#60A5FA"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        <text x={padL} y={height - 6} className="fill-slate-500 text-[10px] font-mono">
          OOS Trade #0
        </text>
        <text
          x={width - padR}
          y={height - 6}
          textAnchor="end"
          className="fill-slate-500 text-[10px] font-mono"
        >
          OOS Trade #{fanSeries[fanSeries.length - 1].tradeStep}
        </text>
      </svg>
    </div>
  );
};

interface DrawdownHistogramProps {
  bins: MonteCarloHistogramBin[];
  maxLimitPct: number;
}

export const DrawdownHistogram: React.FC<DrawdownHistogramProps> = ({
  bins,
  maxLimitPct,
}) => {
  const maxPct = Math.max(1, ...bins.map((b) => b.pct));

  return (
    <div className="space-y-2" data-testid="drawdown-histogram">
      <div className="flex h-44 items-end gap-2 pt-4">
        {bins.map((bin) => {
          const barH = Math.max(4, (bin.pct / maxPct) * 100);
          const isOverLimit = bin.maxVal > maxLimitPct;
          const isWarning = !isOverLimit && bin.maxVal > maxLimitPct * 0.75;
          const color = isOverLimit
            ? 'bg-red-500/80'
            : isWarning
              ? 'bg-amber-500/80'
              : 'bg-blue-500/80';
          return (
            <div
              key={bin.bucketLabel}
              className="flex flex-1 flex-col items-center justify-end h-full gap-1.5"
            >
              <span className="font-mono text-[10px] tabular-nums text-slate-400">
                {bin.pct >= 1 ? `${bin.pct.toFixed(0)}%` : bin.pct > 0 ? '<1%' : ''}
              </span>
              <div
                className={`w-full rounded-t transition-all duration-200 ${color}`}
                style={{ height: `${barH}%` }}
                title={`${bin.bucketLabel}: ${bin.count} paths (${bin.pct.toFixed(1)}%)`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-2">
        {bins.map((bin, idx) => (
          <span
            key={bin.bucketLabel}
            className="flex-1 text-center font-mono text-[10px] text-slate-500 truncate"
          >
            {idx % 2 === 0 ? `${bin.minVal.toFixed(1)}%` : ''}
          </span>
        ))}
      </div>
    </div>
  );
};
