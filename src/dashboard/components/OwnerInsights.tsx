import React, { useEffect, useMemo, useState } from 'react';
import { Analytics, AnalyticsDay, loadAnalytics } from '../api';
import { BusinessListing, Lead, Review } from '../types';
import { CHART, Donut, Gauge, RowBars, StackedBars, StackKey } from './charts';

export const ACTION_KEYS: StackKey[] = [
  { id: 'calls', label: 'Calls', colour: CHART.blue },
  { id: 'whatsapp', label: 'WhatsApp', colour: CHART.green },
  { id: 'directions', label: 'Directions', colour: CHART.amber },
  { id: 'website', label: 'Website clicks', colour: CHART.violet },
];
const valueOf = (day: AnalyticsDay, key: string) => day[key as keyof Omit<AnalyticsDay, 'day'>] || 0;
const actionsOf = (day: AnalyticsDay) => day.calls + day.whatsapp + day.directions + day.website;

function Card({ title, note, children, className = '', center = false }: { title: string; note?: string; children: React.ReactNode; className?: string; center?: boolean }) {
  return (
    <article className={`flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4 ${className}`}>
      <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">{title}</h2>{note && <p className="text-[12px] leading-4 text-[#6e7079]">{note}</p>}</div>
      <div className={`flex flex-1 flex-col ${center ? 'justify-center' : 'justify-start'}`}>{children}</div>
    </article>
  );
}

interface Props { leads: Lead[]; reviews: Review[]; businesses: BusinessListing[]; scopeId: string; scopeName: string; profilePercent: number }

/** Colourful charts for the owner overview: activity over time, what customers did, profile strength, ratings and inquiries. */
export const OwnerInsights: React.FC<Props> = ({ leads, reviews, businesses, scopeId, scopeName, profilePercent }) => {
  const [days, setDays] = useState<7 | 30>(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    loadAnalytics(days, scopeId || undefined).then((result) => { if (live) setData(result); }).catch(() => { if (live) setData(null); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [days, scopeId]);

  const totals = data?.totals; const before = data?.previous;
  const actions = totals ? actionsOf(totals) : 0;
  const change = before && actionsOf(before) ? Math.round(((actions - actionsOf(before)) / actionsOf(before)) * 100) : null;
  const empty = !totals || actions === 0;
  const actionSlices = useMemo(() => ACTION_KEYS.map((key) => ({ label: key.label, value: totals ? valueOf(totals, key.id) : 0, colour: key.colour })), [totals]);
  const leadSlices = useMemo(() => [
    { label: 'New', value: leads.filter((lead) => lead.status === 'New').length, colour: CHART.blue },
    { label: 'Contacted', value: leads.filter((lead) => lead.status === 'Contacted').length, colour: CHART.amber },
    { label: 'Converted', value: leads.filter((lead) => lead.status === 'Converted').length, colour: CHART.green },
  ], [leads]);
  const viewSlices = useMemo(() => {
    const palette = [CHART.blue, CHART.green, CHART.amber, CHART.violet, CHART.coral];
    const sorted = [...businesses].sort((a, b) => (b.views || 0) - (a.views || 0));
    const top = sorted.slice(0, 5).map((business, index) => ({ label: business.name, value: business.views || 0, colour: palette[index] }));
    const rest = sorted.slice(5).reduce((sum, business) => sum + (business.views || 0), 0);
    return rest ? [...top, { label: 'Other listings', value: rest, colour: CHART.sky }] : top;
  }, [businesses]);
  const starRows = useMemo(() => [5, 4, 3, 2, 1].map((star) => ({ label: `${star} ★`, value: reviews.filter((review) => Math.round(review.rating) === star).length, colour: star >= 4 ? CHART.green : star === 3 ? CHART.amber : CHART.coral })), [reviews]);

  return (
    <section aria-label="Performance charts" className="flex flex-col gap-3">
      <div className="dash-stagger grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <Card title="Customer activity" note={`${scopeName} · calls, WhatsApp, directions and website clicks`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-end gap-3"><p className="text-[24px] font-semibold leading-7 tracking-[-0.02em] tabular-nums">{actions.toLocaleString('en-IN')}</p>{change !== null && <p className={`pb-0.5 text-[12px] font-medium ${change >= 0 ? 'text-[#2b7a26]' : 'text-[#b42318]'}`}>{change >= 0 ? '▲' : '▼'} {Math.abs(change)}% vs previous {days} days</p>}</div>
            <div className="flex gap-1 rounded-[10px] border border-[#dcdbd5] bg-white p-0.5" role="group" aria-label="Time range">{([7, 30] as const).map((value) => <button key={value} type="button" onClick={() => setDays(value)} aria-pressed={days === value} className={`h-7 rounded-[8px] px-2.5 font-display text-[12px] font-medium ${days === value ? 'bg-[#002fa7] text-white' : 'hover:bg-[#f1f1ee]'}`}>{value} days</button>)}</div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">{ACTION_KEYS.map((key) => <span key={key.id} className="inline-flex items-center gap-1.5 text-[12px] text-[#4a4c55]"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: key.colour }} aria-hidden="true" />{key.label}</span>)}</div>
          {loading && !data ? <div className="skeleton h-[190px] rounded-[12px]" /> : data ? <div className={`transition-opacity duration-300 ${loading ? 'opacity-40' : 'opacity-100'}`}><StackedBars key={`${days}-${scopeId}-${actions}`} series={data.series} keys={ACTION_KEYS} valueOf={valueOf} /></div> : <p className="grid h-[190px] place-items-center rounded-[12px] bg-[#f7f7f4] text-[14px] text-[#4a4c55]">Activity could not be loaded right now.</p>}
          {!loading && data && empty && <p className="rounded-[10px] bg-[#f7f7f4] px-3 py-2 text-[12px] leading-4 text-[#4a4c55]">No activity in the last {days} days yet. It fills up as customers call, message or ask for directions from your live profile.</p>}
        </Card>

        <Card title="What customers did" note={`${scopeName} · last ${days} days`}>
          <Donut key={`${days}-${scopeId}-${actions}`} stacked slices={actionSlices} centreLabel="Customer actions" emptyText="Nothing yet. Taps on your Call, WhatsApp, Directions and Website buttons will show here." />
        </Card>
      </div>

      <div className="dash-stagger grid gap-3 md:grid-cols-3">
        {scopeId ? (
          <Card center title="Profile strength" note={scopeName}><Gauge percent={profilePercent} label="of this profile is complete" /></Card>
        ) : (
          <Card center title="Views by listing" note={`All time · ${scopeName}`}><Donut slices={viewSlices} centreLabel="Profile views" emptyText="No views yet." /></Card>
        )}
        <Card center title="Inquiries" note={`${scopeName} · by status`}>
          <Donut slices={leadSlices} centreLabel="Inquiries" emptyText="No inquiries yet." />
        </Card>
        <Card center title="Reviews" note={`${scopeName} · ${reviews.length ? `${reviews.length} review${reviews.length === 1 ? '' : 's'}` : 'no reviews yet'}`}>
          <RowBars rows={starRows} />
        </Card>
      </div>
    </section>
  );
};
