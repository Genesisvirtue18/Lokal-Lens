import React, { useEffect, useRef, useState } from 'react';
import { cx } from '@/components/ds';

// Small chart pieces for the owner dashboard. Plain SVG, no chart library. Colours sit next to the site blue (#002fa7).
export const CHART = {
  blue: '#002fa7', sky: '#5b8def', green: '#3aa655', lime: '#9ccc3d', amber: '#f2a93b', coral: '#ef6a5b', violet: '#7c5cdb', track: '#ecebe7',
};

export type Slice = { label: string; value: number; colour: string };

const niceMax = (value: number) => {
  if (value <= 6) return Math.max(4, Math.ceil(value));
  if (value <= 24) return Math.ceil(value / 4) * 4;
  const raw = value / 4; const power = 10 ** Math.floor(Math.log10(raw));
  return 4 * ([1, 2, 2.5, 5, 10].find((m) => m * power >= raw) || 10) * power;
};
const short = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Ring chart with the total in the middle, and a legend with each value and its share. */
export function Donut({ slices, centreLabel, emptyText, centreValue, stacked = false }: { slices: Slice[]; centreLabel: string; emptyText: string; centreValue?: string; stacked?: boolean }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const [hover, setHover] = useState<number | null>(null);
  let used = 0;
  const shown = hover !== null ? slices[hover] : null;
  return (
    <div className={stacked ? 'flex flex-col items-center gap-4' : 'flex items-center gap-4'}>
      <div className={stacked ? 'dash-pop relative h-[150px] w-[150px] shrink-0' : 'dash-pop relative h-[116px] w-[116px] shrink-0'}>
        <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90" role="img" aria-label={`${centreLabel}: ${slices.map((slice) => `${slice.label} ${slice.value}`).join(', ')}`}>
          <circle cx="21" cy="21" r="15.9155" fill="none" stroke={CHART.track} strokeWidth="5.5" />
          {total > 0 && slices.map((slice, index) => {
            if (!slice.value) return null;
            const part = (slice.value / total) * 100;
            const gap = slices.filter((item) => item.value).length > 1 ? 0.9 : 0;
            const offset = 100 - used;
            used += part;
            return <circle key={slice.label} className="ring-seg" cx="21" cy="21" r="15.9155" fill="none" stroke={slice.colour} strokeWidth={hover === index ? 7 : 5.5} strokeDasharray={`${Math.max(part - gap, 0.1)} ${100 - Math.max(part - gap, 0.1)}`} strokeDashoffset={offset} strokeLinecap="butt" onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)} style={{ transition: 'stroke-width .15s' }} />;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div><p className="text-[20px] font-semibold leading-6 tracking-[-0.02em] tabular-nums">{shown ? shown.value.toLocaleString('en-IN') : (centreValue ?? total.toLocaleString('en-IN'))}</p><p className="max-w-[64px] text-[10px] leading-3 text-[#6e7079]">{shown ? shown.label : centreLabel}</p></div>
        </div>
      </div>
      <ul className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
        {slices.map((slice, index) => (
          <li key={slice.label} onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)} className="grid grid-cols-[10px_minmax(0,1fr)_auto_36px] items-center gap-2 text-[13px]">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: slice.colour }} aria-hidden="true" />
            <span className="truncate text-[#4a4c55]">{slice.label}</span>
            <span className="font-semibold tabular-nums">{slice.value.toLocaleString('en-IN')}</span>
            <span className="text-right text-[12px] tabular-nums text-[#6e7079]">{total ? `${Math.round((slice.value / total) * 100)}%` : '0%'}</span>
          </li>
        ))}
        {total === 0 && <li className="text-[12px] leading-4 text-[#6e7079]">{emptyText}</li>}
      </ul>
    </div>
  );
}

/** Half-circle meter, for a single percentage. */
export function Gauge({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, percent));
  const colour = value >= 100 ? CHART.green : value >= 60 ? CHART.lime : value >= 30 ? CHART.amber : CHART.coral;
  return (
    <div className="relative mx-auto w-full max-w-[190px]">
      <svg viewBox="0 0 120 70" className="h-auto w-full" role="img" aria-label={`${label}: ${value}%`}>
        <path d="M 12 62 A 48 48 0 0 1 108 62" pathLength="100" fill="none" stroke={CHART.track} strokeWidth="11" strokeLinecap="round" />
        {value > 0 && <path className="gauge-fill" d="M 12 62 A 48 48 0 0 1 108 62" pathLength="100" fill="none" stroke={colour} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${value} 100`} />}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center"><p className="text-[22px] font-semibold leading-6 tracking-[-0.02em] tabular-nums">{value}%</p><p className="text-[11px] leading-4 text-[#6e7079]">{label}</p></div>
    </div>
  );
}

export type StackKey = { id: string; label: string; colour: string };

/** Daily stacked bars, one colour per kind of action, with a tooltip listing each value. */
export function StackedBars<T extends { day: string }>({ series, keys, valueOf, height = 200, labelPrefix = '' }: { series: T[]; keys: StackKey[]; valueOf: (day: T, key: string) => number; height?: number; labelPrefix?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at the real width of its card, so the text stays the same size and the bars fill the space.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setW(Math.max(280, Math.round(el.clientWidth)));
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const H = height; const L = 40; const R = 8; const T0 = 12; const B = 28;
  const totals = series.map((day) => keys.reduce((sum, key) => sum + valueOf(day, key.id), 0));
  const max = niceMax(Math.max(...totals, 1));
  const slot = (W - L - R) / Math.max(series.length, 1);
  const bar = Math.max(4, Math.min(44, slot * 0.56));
  const y = (value: number) => T0 + (H - T0 - B) * (1 - value / max);
  const ticks = max <= 6 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, 0.25, 0.5, 0.75, 1].map((part) => Math.round(max * part));
  const labelEvery = Math.ceil(series.length / 8);
  const active = hover !== null ? series[hover] : null;
  return (
    <div ref={box} className="relative w-full" style={{ height: H }}>
      {active && (
        <div className="pointer-events-none absolute right-0 top-0 z-10 min-w-[160px] rounded-[12px] border border-[#dcdbd5] bg-white px-3 py-2 text-[13px] shadow-lg">
          <p className="mb-1 font-semibold">{labelPrefix}{short(active.day)}</p>
          {keys.map((key) => <p key={key.id} className="flex items-center justify-between gap-4"><span className="flex items-center gap-1.5 text-[#4a4c55]"><span className="h-2 w-2 rounded-full" style={{ background: key.colour }} />{key.label}</span><strong className="tabular-nums">{valueOf(active, key.id)}</strong></p>)}
        </div>
      )}
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label="Activity per day" onMouseLeave={() => setHover(null)}>
        {ticks.map((tick) => <g key={tick}><line x1={L} x2={W - R} y1={y(tick)} y2={y(tick)} stroke="#ecebe7" strokeDasharray={tick ? '3 4' : undefined} /><text x={L - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#6e7079">{tick}</text></g>)}
        {series.map((day, index) => {
          const x = L + slot * index + (slot - bar) / 2;
          let base = H - B;
          const parts = keys.map((key) => { const value = valueOf(day, key.id); const height = (H - T0 - B) * (value / max); base -= height; return { key, value, top: base, height }; }).filter((part) => part.value > 0);
          const lastIndex = parts.length - 1;
          return (
            <g key={day.day} onMouseEnter={() => setHover(index)} onFocus={() => setHover(index)}>
              <rect x={L + slot * index} y={T0} width={slot} height={H - T0 - B} fill={hover === index ? '#f1f1ee' : 'transparent'} rx="6" />
              {parts.length === 0 && <rect x={x} y={H - B - 2} width={bar} height={2} rx="1" fill={CHART.track} />}
              {parts.map((part, order) => <rect key={part.key.id} className="chart-bar" style={{ animationDelay: `${index * 14}ms` }} x={x} y={part.top} width={bar} height={Math.max(part.height - (order === 0 && lastIndex > 0 ? 1.5 : 0), 1)} rx={order === lastIndex ? Math.min(5, bar / 2) : 1} fill={part.key.colour} />)}
              {index % labelEvery === 0 && <text x={x + bar / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#6e7079">{short(day.day)}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Horizontal bars for a small set of rows (e.g. 5 to 1 stars). */
export function RowBars({ rows, fill = false, percent = false }: { rows: { label: string; value: number; colour: string }[]; fill?: boolean; percent?: boolean }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <ul className={fill ? 'flex h-full flex-col justify-between gap-2' : 'flex flex-col gap-2'}>
      {rows.map((row) => <li key={row.label} className={cx('grid items-center gap-3 text-[13px]', percent ? 'grid-cols-[34px_1fr_72px]' : 'grid-cols-[36px_1fr_28px]')}><span className="text-[#4a4c55]">{row.label}</span><span className="h-3 overflow-hidden rounded-full bg-[#ecebe7]"><span className="block h-full rounded-full" style={{ width: `${(row.value / max) * 100}%`, background: row.colour }} /></span><span className="text-right tabular-nums"><strong className="font-semibold">{row.value}</strong>{percent && <span className="ml-1.5 text-[12px] text-[#6e7079]">{total ? Math.round((row.value / total) * 100) : 0}%</span>}</span></li>)}
    </ul>
  );
}

export type LineDef = { id: string; label: string; colour: string; area?: boolean };

/** Smooth trend lines over days, with a soft fill under the lines that ask for it and a tooltip on hover. */
export function LineChart<T extends { day: string }>({ series, lines, valueOf, height = 220, labelPrefix = '' }: { series: T[]; lines: LineDef[]; valueOf: (day: T, key: string) => number; height?: number; labelPrefix?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const uid = React.useId().replace(/:/g, '');
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setW(Math.max(280, Math.round(el.clientWidth)));
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const H = height; const L = 40; const R = 12; const T0 = 12; const B = 28;
  const n = series.length;
  const max = niceMax(Math.max(...series.flatMap((day) => lines.map((line) => valueOf(day, line.id))), 1));
  const x = (index: number) => L + (n <= 1 ? 0 : (index / (n - 1)) * (W - L - R));
  const y = (value: number) => T0 + (H - T0 - B) * (1 - value / max);
  const ticks = max <= 6 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, 0.25, 0.5, 0.75, 1].map((part) => Math.round(max * part));
  const labelEvery = Math.ceil(n / 8);
  const path = (line: LineDef) => series.map((day, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)} ${y(valueOf(day, line.id)).toFixed(1)}`).join(' ');
  const active = hover !== null ? series[hover] : null;
  function move(event: React.MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - L) / Math.max(W - L - R, 1);
    setHover(Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1)))));
  }
  return (
    <div ref={box} className="relative w-full" style={{ height: H }}>
      {active && (
        <div className="pointer-events-none absolute right-0 top-0 z-10 min-w-[150px] rounded-[12px] border border-[#dcdbd5] bg-white px-3 py-2 text-[13px] shadow-lg">
          <p className="mb-1 font-semibold">{labelPrefix}{short(active.day)}</p>
          {lines.map((line) => <p key={line.id} className="flex items-center justify-between gap-4"><span className="flex items-center gap-1.5 text-[#4a4c55]"><span className="h-2 w-2 rounded-full" style={{ background: line.colour }} />{line.label}</span><strong className="tabular-nums">{valueOf(active, line.id)}</strong></p>)}
        </div>
      )}
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label="Trend over time" onMouseMove={move} onMouseLeave={() => setHover(null)}>
        <defs>{lines.filter((line) => line.area).map((line) => <linearGradient key={line.id} id={`${uid}-${line.id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={line.colour} stopOpacity=".28" /><stop offset="100%" stopColor={line.colour} stopOpacity="0" /></linearGradient>)}</defs>
        {ticks.map((tick) => <g key={tick}><line x1={L} x2={W - R} y1={y(tick)} y2={y(tick)} stroke="#ecebe7" strokeDasharray={tick ? '3 4' : undefined} /><text x={L - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#6e7079">{tick}</text></g>)}
        {lines.filter((line) => line.area).map((line) => <path key={`a-${line.id}`} className="dash-fade-in" d={`${path(line)} L${x(n - 1).toFixed(1)} ${H - B} L${x(0).toFixed(1)} ${H - B} Z`} fill={`url(#${uid}-${line.id})`} />)}
        {lines.map((line) => <path key={line.id} className="line-draw" pathLength={1} d={path(line)} fill="none" stroke={line.colour} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />)}
        {series.map((day, index) => index % labelEvery === 0 && <text key={day.day} x={x(index)} y={H - 8} textAnchor="middle" fontSize="11" fill="#6e7079">{short(day.day)}</text>)}
        {hover !== null && <g><line x1={x(hover)} x2={x(hover)} y1={T0} y2={H - B} stroke="#9a9ba3" strokeDasharray="3 3" />{lines.map((line) => <circle key={line.id} cx={x(hover)} cy={y(valueOf(series[hover], line.id))} r="4.5" fill="#fff" stroke={line.colour} strokeWidth="2.2" />)}</g>}
      </svg>
    </div>
  );
}

/** A tiny trend line for a stat card. No axes, just the shape. */
export function Sparkline({ values, colour }: { values: number[]; colour: string }) {
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => `${(index / Math.max(values.length - 1, 1)) * 100},${29 - (value / max) * 26}`);
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-8 w-full" aria-hidden="true">
      <polygon points={`0,32 ${points.join(' ')} 100,32`} fill={colour} opacity=".12" />
      <polyline points={points.join(' ')} fill="none" stroke={colour} strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
