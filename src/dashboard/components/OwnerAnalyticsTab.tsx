import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { ArrowDownRight, ArrowUpRight, Eye, MessageSquare, Minus, MousePointerClick, Percent, Store } from 'lucide-react';
import { cx } from '@/components/ds';
import { Analytics, AnalyticsDay, loadAnalytics } from '../api';
import { BusinessListing } from '../types';
import { CHART, Donut, LineChart, Sparkline, StackedBars, StackKey } from './charts';
import { ListingPicker } from './ListingPicker';

type Metric = keyof Omit<AnalyticsDay, 'day'>;
const ACTIONS: { id: Metric; label: string; colour: string }[] = [
  { id: 'calls', label: 'Calls', colour: CHART.blue },
  { id: 'whatsapp', label: 'WhatsApp', colour: CHART.green },
  { id: 'directions', label: 'Directions', colour: CHART.amber },
  { id: 'website', label: 'Website clicks', colour: CHART.violet },
];
const ACTION_KEYS: StackKey[] = ACTIONS.map(({ id, label, colour }) => ({ id, label, colour }));
const LINES = [
  { id: 'views', label: 'Profile views', colour: CHART.blue, area: true },
  { id: 'actions', label: 'Customer actions', colour: CHART.green },
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const actionsOf = (day: AnalyticsDay) => day.calls + day.whatsapp + day.directions + day.website;
const rateOf = (day?: AnalyticsDay) => (day && day.views ? (actionsOf(day) / day.views) * 100 : 0);
const value = (day: AnalyticsDay, key: string) => (key === 'actions' ? actionsOf(day) : day[key as Metric] || 0);

function Delta({ now, before, unit = '%' }: { now: number; before: number; unit?: '%' | 'pts' }) {
  if (unit === 'pts') {
    const diff = Math.round((now - before) * 10) / 10;
    if (!diff) return <span className="inline-flex items-center gap-1 text-[12px] text-[#6e7079]"><Minus size={13} aria-hidden="true" />Same as before</span>;
    return <span className={cx('inline-flex items-center gap-1 text-[12px] font-medium', diff > 0 ? 'text-[#2b7a26]' : 'text-[#b42318]')}>{diff > 0 ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}{Math.abs(diff)} pts vs previous</span>;
  }
  if (!before && !now) return <span className="inline-flex items-center gap-1 text-[12px] text-[#6e7079]"><Minus size={13} aria-hidden="true" />No change</span>;
  if (!before) return <span className="text-[12px] font-medium text-[#2b7a26]">New this period</span>;
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return <span className="inline-flex items-center gap-1 text-[12px] text-[#6e7079]"><Minus size={13} aria-hidden="true" />Same as before</span>;
  return <span className={cx('inline-flex items-center gap-1 text-[12px] font-medium', change > 0 ? 'text-[#2b7a26]' : 'text-[#b42318]')}>{change > 0 ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}{Math.abs(change)}% vs previous</span>;
}

function Kpi({ icon: Icon, label, valueText, colour, delta, trend }: { icon: React.ComponentType<{ size?: number }>; label: string; valueText: string; colour: string; delta: React.ReactNode; trend?: number[] }) {
  return (
    <article className="flex flex-col gap-1 rounded-[16px] border border-[#dcdbd5] bg-white p-3.5">
      <div className="flex items-center justify-between gap-3"><p className="font-display text-[13px] font-medium leading-5 text-[#4a4c55]">{label}</p><span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px]" style={{ background: `${colour}1f`, color: colour }}><Icon size={16} /></span></div>
      <p className="text-[24px] font-semibold leading-8 tracking-[-0.02em] tabular-nums">{valueText}</p>
      <div className="flex items-end justify-between gap-3"><div className="shrink-0">{delta}</div>{trend && trend.length > 1 && <div className="w-[96px]"><Sparkline values={trend} colour={colour} /></div>}</div>
    </article>
  );
}

function Card({ title, note, children, className = '' }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <article className={cx('flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4', className)}>
      <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">{title}</h2>{note && <p className="text-[12px] leading-4 text-[#6e7079]">{note}</p>}</div>
      {children}
    </article>
  );
}

interface Props { businesses: BusinessListing[] }

export const OwnerAnalyticsTab: React.FC<Props> = ({ businesses }) => {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [business, setBusiness] = useState('');
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true); setError('');
    loadAnalytics(days, business || undefined).then((result) => { if (live) setData(result); }).catch((reason) => { if (live) setError(reason instanceof Error ? reason.message : 'Unable to load analytics.'); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [days, business]);

  const totals = data?.totals; const before = data?.previous; const series = useMemo(() => data?.series || [], [data]);
  const actionsNow = totals ? actionsOf(totals) : 0; const actionsBefore = before ? actionsOf(before) : 0;
  const rateNow = rateOf(totals); const rateBefore = rateOf(before);
  const empty = Boolean(totals) && Object.values({ ...totals, day: 0 }).every((item) => !item);
  const hasLive = businesses.some((item) => item.status === 'Active');
  const scopeName = business ? (businesses.find((item) => item.id === business)?.name || '') : businesses.length > 1 ? `All ${businesses.length} listings` : (businesses[0]?.name || '');

  // Which day of the week gets the most attention.
  const weekdays = useMemo(() => {
    const rows = WEEKDAYS.map((name) => ({ name, views: 0, actions: 0 }));
    series.forEach((day) => { const row = rows[new Date(`${day.day}T12:00:00`).getDay()]; row.views += day.views; row.actions += actionsOf(day); });
    return [...rows.slice(1), rows[0]];
  }, [series]);
  const bestDay = weekdays.reduce((best, row) => (row.views > best.views ? row : best), weekdays[0]);
  const weekMax = Math.max(1, ...weekdays.map((row) => row.views));
  const funnel = [
    { label: 'Saw your profile', value: totals?.views || 0, colour: CHART.blue },
    { label: 'Took an action', value: actionsNow, colour: CHART.green },
    { label: 'Sent an inquiry', value: totals?.inquiries || 0, colour: CHART.coral },
  ];
  const funnelMax = Math.max(1, ...funnel.map((row) => row.value));
  const top = !business ? (data?.top || []) : [];
  const topMax = Math.max(1, ...top.map((item) => item.views));
  const viewsTotal = weekdays.reduce((sum, row) => sum + row.views, 0);
  const avgDay = viewsTotal / 7;
  const lift = avgDay ? Math.round(((bestDay.views - avgDay) / avgDay) * 100) : 0;
  const weekendShare = viewsTotal ? Math.round(((weekdays[5].views + weekdays[6].views) / viewsTotal) * 100) : 0;
  const PLOT = 150;
  const key = `${days}-${business}-${totals?.views}-${actionsNow}`;

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pb-24 pt-6 md:px-8 lg:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[22px]">Analytics</h1><p className="text-[13px] leading-5 text-[#6e7079]">How customers find you and what they do next.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {businesses.length > 1 && <ListingPicker businesses={businesses} value={business} onChange={setBusiness} allLabel={`All listings (${businesses.length})`} label="Show analytics for" />}
          <div className="flex gap-1 rounded-[12px] border border-[#dcdbd5] bg-white p-1" role="group" aria-label="Time range">{([7, 30, 90] as const).map((item) => <button key={item} type="button" onClick={() => setDays(item)} aria-pressed={days === item} className={cx('h-8 rounded-[8px] px-3 font-display text-[13px] font-medium', days === item ? 'bg-[#002fa7] text-white' : 'hover:bg-[#f1f1ee]')}>{item} days</button>)}</div>
        </div>
      </div>

      {error && <p role="alert" className="rounded-[10px] bg-[#fce9e7] px-4 py-3 text-[13px] text-[#b42318]">{error}</p>}
      {!hasLive && <p className="rounded-[10px] bg-[#fbf0d9] px-4 py-3 text-[13px] leading-5 text-[#8a5a00]">Your listing isn’t live yet, so nothing is counted. Views and clicks start as soon as it’s approved.</p>}

      <section className="dash-stagger grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Totals" aria-busy={loading}>
        <Kpi icon={Eye} label="Profile views" colour={CHART.blue} valueText={(totals?.views || 0).toLocaleString('en-IN')} delta={<Delta now={totals?.views || 0} before={before?.views || 0} />} trend={series.map((day) => day.views)} />
        <Kpi icon={MousePointerClick} label="Customer actions" colour={CHART.green} valueText={actionsNow.toLocaleString('en-IN')} delta={<Delta now={actionsNow} before={actionsBefore} />} trend={series.map(actionsOf)} />
        <Kpi icon={MessageSquare} label="Inquiries" colour={CHART.coral} valueText={(totals?.inquiries || 0).toLocaleString('en-IN')} delta={<Delta now={totals?.inquiries || 0} before={before?.inquiries || 0} />} trend={series.map((day) => day.inquiries)} />
        <Kpi icon={Percent} label="Action rate" colour={CHART.violet} valueText={`${rateNow.toFixed(1)}%`} delta={<Delta now={rateNow} before={rateBefore} unit="pts" />} />
      </section>

      <section className="dash-stagger grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]" aria-label="Trend">
        <Card title="Views and actions" note={`${scopeName} · last ${days} days`}>
          <div className="flex flex-wrap gap-x-4 gap-y-1">{LINES.map((line) => <span key={line.id} className="inline-flex items-center gap-1.5 text-[12px] text-[#4a4c55]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: line.colour }} aria-hidden="true" />{line.label}</span>)}</div>
          {loading && !data ? <div className="skeleton h-[230px] rounded-[12px]" /> : empty ? <p className="grid h-[230px] place-items-center rounded-[12px] bg-[#f7f7f4] px-6 text-center text-[13px] leading-5 text-[#4a4c55]">No activity in the last {days} days yet.<br />Views and clicks from your live profile will appear here.</p> : data ? <div className={cx('transition-opacity duration-300', loading && 'opacity-40')}><LineChart key={key} series={series} lines={LINES} valueOf={value} height={230} /></div> : null}
        </Card>
        <Card title="What customers did" note={`${scopeName} · last ${days} days`}>
          <div className="flex flex-1 flex-col justify-center"><Donut key={key} stacked slices={ACTIONS.map((item) => ({ label: item.label, value: totals ? totals[item.id] : 0, colour: item.colour }))} centreLabel="Customer actions" emptyText="Nothing yet in this period." /></div>
        </Card>
      </section>

      <section className="dash-stagger grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]" aria-label="Actions">
        <Card title="Customer actions per day" note="Calls, WhatsApp, directions and website clicks">
          <div className="flex flex-wrap gap-x-4 gap-y-1">{ACTION_KEYS.map((item) => <span key={item.id} className="inline-flex items-center gap-1.5 text-[12px] text-[#4a4c55]"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: item.colour }} aria-hidden="true" />{item.label}</span>)}</div>
          {loading && !data ? <div className="skeleton h-[210px] rounded-[12px]" /> : data ? <div className={cx('transition-opacity duration-300', loading && 'opacity-40')}><StackedBars key={key} series={series} keys={ACTION_KEYS} valueOf={(day, k) => day[k as Metric] || 0} height={210} /></div> : null}
        </Card>
        <Card title="From view to inquiry" note="Of everyone who saw your profile">
          <ul className="flex flex-1 flex-col justify-center gap-4">
            {funnel.map((row, index) => (
              <li key={row.label} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[13px]"><span className="text-[#4a4c55]">{row.label}</span><span><strong className="font-semibold tabular-nums">{row.value.toLocaleString('en-IN')}</strong>{index > 0 && <span className="ml-1.5 text-[12px] text-[#6e7079]">{funnel[0].value ? ((row.value / funnel[0].value) * 100).toFixed(1) : '0.0'}%</span>}</span></div>
                <div className="h-3 overflow-hidden rounded-full bg-[#ecebe7]"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(row.value / funnelMax) * 100}%`, background: row.colour }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section className="dash-stagger grid gap-3 lg:grid-cols-2" aria-label="Patterns">
        <Card title="Busiest days of the week" note={bestDay.views ? `${bestDay.name} brings the most views` : 'Fills up as views come in'}>
          <div className="relative mt-1">
            <div className="relative flex items-end gap-2" style={{ height: PLOT + 40 }}>
              {avgDay > 0 && <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#9a9ba3]" style={{ bottom: Math.round((avgDay / weekMax) * PLOT) }}><span className="absolute -top-4 right-0 rounded bg-white px-1 text-[10px] font-medium text-[#6e7079]">daily average</span></div>}
              {weekdays.map((row) => {
                const best = row.name === bestDay.name && bestDay.views > 0;
                return (
                  <div key={row.name} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${row.name}: ${row.views.toLocaleString('en-IN')} views, ${row.actions.toLocaleString('en-IN')} actions`}>
                    {best && <span className="rounded-full bg-[#002fa7] px-1.5 py-0.5 text-[10px] font-semibold leading-3 text-white">Peak</span>}
                    <span className={cx('text-[11px] tabular-nums', best ? 'font-bold text-[#002fa7]' : 'font-semibold text-[#4a4c55]')}>{row.views.toLocaleString('en-IN')}</span>
                    <div className="grow-y w-full max-w-[46px] rounded-t-[10px]" style={{ height: Math.max(4, Math.round((row.views / weekMax) * PLOT)), background: best ? `linear-gradient(180deg, ${CHART.blue}, #3d63d1)` : `linear-gradient(180deg, ${CHART.sky}, #a9c2f5)` }} />
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-2">{weekdays.map((row) => <span key={row.name} className={cx('flex-1 text-center text-[12px]', row.name === bestDay.name && bestDay.views > 0 ? 'font-semibold text-[#101115]' : 'text-[#6e7079]')}>{row.name.slice(0, 3)}</span>)}</div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[['Best day', bestDay.views ? bestDay.name : '–'], ['Above average', bestDay.views ? `${lift > 0 ? '+' : ''}${lift}%` : '–'], ['Weekend share', viewsTotal ? `${weekendShare}%` : '–']].map(([label, text]) => <div key={label} className="rounded-[10px] bg-[#f7f7f4] px-3 py-2"><p className="text-[11px] leading-4 text-[#6e7079]">{label}</p><p className="truncate font-display text-[14px] font-semibold leading-5">{text}</p></div>)}
          </div>
        </Card>
        {top.length > 1 ? (
          <Card title="Top listings" note={`Most views in the last ${days} days`}>
            <ul className="flex flex-1 flex-col justify-between gap-2.5">
              {top.slice(0, 6).map((item, index) => {
                const match = businesses.find((candidate) => candidate.id === item.id);
                const image = match?.images?.[0] || match?.logo || '';
                const medal = index === 0 ? 'bg-[#f6cf6b] text-[#5c3d00]' : index === 1 ? 'bg-[#d6d8de] text-[#3a3c44]' : index === 2 ? 'bg-[#e8b88f] text-[#5a3314]' : 'bg-[#ecebe7] text-[#6e7079]';
                return (
                  <li key={item.id} className="flex items-center gap-3">
                    <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold', medal)}>{index + 1}</span>
                    <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-[8px] bg-[#f1f1ee]">{image ? <Image src={image} alt="" unoptimized fill sizes="36px" className="object-cover" /> : <span className="grid h-full place-items-center text-[#6e7079]"><Store size={16} aria-hidden="true" /></span>}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2"><span className="truncate font-display text-[13px] font-semibold leading-4" title={item.name}>{item.name}</span><span className="shrink-0 text-[13px] font-semibold tabular-nums">{item.views.toLocaleString('en-IN')}</span></span>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[#ecebe7]"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(item.views / topMax) * 100}%`, background: index === 0 ? `linear-gradient(90deg, ${CHART.blue}, ${CHART.sky})` : [CHART.green, CHART.amber, CHART.violet, CHART.coral, CHART.sky][(index - 1) % 5] }} /></span>
                      <span className="mt-0.5 flex justify-between text-[11px] leading-4 text-[#6e7079]"><span className="truncate">{match?.location || ''}</span><span className="shrink-0">{item.actions.toLocaleString('en-IN')} actions{totals?.views ? ` · ${Math.round((item.views / totals.views) * 100)}% of views` : ''}</span></span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <Card title="How to read this" note="Plain meanings">
            <ul className="flex flex-1 flex-col justify-center gap-2.5 text-[13px] leading-5 text-[#4a4c55]">
              <li><strong className="font-semibold text-[#101115]">Profile views:</strong> how many times your listing was opened.</li>
              <li><strong className="font-semibold text-[#101115]">Customer actions:</strong> taps on Call, WhatsApp, Directions and Website.</li>
              <li><strong className="font-semibold text-[#101115]">Action rate:</strong> actions out of every 100 views. Higher means your profile convinces people.</li>
            </ul>
          </Card>
        )}
      </section>
      <p className="text-[12px] leading-4 text-[#6e7079]">Counts are anonymous. We never store who clicked. Calls and WhatsApp are taps on your buttons, so they show interest, not completed calls.</p>
    </main>
  );
};
