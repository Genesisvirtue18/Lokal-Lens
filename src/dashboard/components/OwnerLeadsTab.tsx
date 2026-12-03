import React, { useEffect, useMemo, useRef, useState } from 'react';
import { whatsappLink } from '../contact';
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Download, Inbox, Mail, MessageCircle, Eye, Phone, Search } from 'lucide-react';
import { cx } from '@/components/ds';
import { BusinessListing, Lead } from '../types';
import { ListingPicker } from './ListingPicker';
import { CHART, Donut, StackedBars, StackKey } from './charts';

interface OwnerLeadsTabProps {
  leads: Lead[];
  /** The owner's listings, so the listing filter can show photo, name and address like the Overview page. */
  businesses?: BusinessListing[];
  onSelectLead: (lead: Lead) => void;
  onBackToDashboard?: () => void;
  onStatusChange?: (leadId: string, status: Lead['status']) => void;
}

type SortKey = 'smart' | 'received' | 'status' | 'customer' | 'listing';
const PER_PAGE = 10;
const OVERDUE_DAYS = 2;
const STATUSES = ['New', 'Contacted', 'Converted'] as const;
const RANK: Record<Lead['status'], number> = { New: 0, Contacted: 1, Converted: 2 };
const dot: Record<Lead['status'], string> = { New: CHART.blue, Contacted: CHART.amber, Converted: CHART.green };
const pill: Record<Lead['status'], string> = { New: 'border-[#c9d4f0] bg-[#e6ebf7] text-[#002fa7]', Contacted: 'border-[#f0dcae] bg-[#fbf0d9] text-[#8a5a00]', Converted: 'border-[#c5e3c1] bg-[#e7f4e5] text-[#2b7a26]' };
const STATUS_KEYS: StackKey[] = STATUSES.map((status) => ({ id: status, label: status, colour: dot[status] }));
const dayOf = (date: Date) => date.toLocaleDateString('en-CA');
const shortDate = (value?: string) => (value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
const time = (lead: Lead) => (lead.createdAt ? new Date(lead.createdAt).getTime() : 0);
// A new inquiry nobody has answered for more than two days.
const isOverdue = (lead: Lead) => lead.status === 'New' && !lead.withdrawn && Boolean(lead.createdAt) && Date.now() - time(lead) > OVERDUE_DAYS * 86400000;

// Status picker for a table row. Its list is drawn above the table (fixed), so the table's scroll box never cuts it off.
function StatusMenu({ lead, onChange }: { lead: Lead; onChange: (status: Lead['status']) => void }) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!pos) return undefined;
    const close = () => setPos(null);
    const outside = (event: MouseEvent) => { if (!(event.target as HTMLElement).closest('[data-status-menu]')) close(); };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', key);
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', key); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [pos]);
  function toggle() {
    if (pos) { setPos(null); return; }
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const height = STATUSES.length * 38 + 12;
    const below = window.innerHeight - rect.bottom > height + 8;
    setPos({ top: below ? rect.bottom + 4 : rect.top - height - 4, left: rect.left, width: Math.max(rect.width, 150) });
  }
  return (
    <>
      <button ref={button} type="button" data-status-menu onClick={toggle} aria-haspopup="listbox" aria-expanded={Boolean(pos)} aria-label={`Status for ${lead.name}: ${lead.status}`} className={cx('flex h-8 w-full items-center justify-between gap-1 rounded-full border px-2.5 text-[12px] font-semibold', pill[lead.status])}>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: dot[lead.status] }} aria-hidden="true" />{lead.status}</span>
        <ChevronDown size={14} className={cx('transition-transform', pos && 'rotate-180')} aria-hidden="true" />
      </button>
      {pos && (
        <ul data-status-menu role="listbox" aria-label="Status" style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }} className="z-[60] flex flex-col gap-0.5 rounded-[12px] border border-[#dcdbd5] bg-white p-1.5 shadow-[0_8px_24px_rgba(16,17,21,.16)]">
          {STATUSES.map((status) => (
            <li key={status} role="option" aria-selected={lead.status === status}>
              <button type="button" onClick={() => { setPos(null); if (status !== lead.status) onChange(status); }} className={cx('flex h-8 w-full items-center gap-2 rounded-[8px] px-2.5 text-left font-display text-[13px] font-medium text-[#101115] hover:bg-[#f1f1ee]', lead.status === status && 'bg-[#f7f7f4]')}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: dot[status] }} aria-hidden="true" />
                <span className="flex-1">{status}</span>
                {lead.status === status && <Check size={14} className="text-[#002fa7]" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// The inbox of customer inquiries: a chart of what came in, then a table you can filter, sort, search and page through, with a side panel for one inquiry.
export const OwnerLeadsTab: React.FC<OwnerLeadsTabProps> = ({ leads, businesses: listings = [], onSelectLead, onStatusChange }) => {
  const [filter, setFilter] = useState<'All' | Lead['status']>('All');
  const [search, setSearch] = useState('');
  const [business, setBusiness] = useState('all');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'smart', dir: 'desc' });
  const businesses = useMemo(() => { const seen = new Map<string, string>(); leads.forEach((lead) => { const key = lead.businessId || lead.targetBusiness; if (!seen.has(key)) seen.set(key, lead.targetBusiness); }); return [...seen.entries()]; }, [leads]);
  const ofBusiness = useMemo(() => leads.filter((lead) => business === 'all' || (lead.businessId || lead.targetBusiness) === business), [leads, business]);
  const counts = useMemo(() => ({ All: ofBusiness.length, New: ofBusiness.filter((l) => l.status === 'New').length, Contacted: ofBusiness.filter((l) => l.status === 'Contacted').length, Converted: ofBusiness.filter((l) => l.status === 'Converted').length }), [ofBusiness]);
  const overdue = ofBusiness.filter(isOverdue).length;
  const term = search.trim().toLowerCase();
  const filtered = ofBusiness.filter((lead) => (filter === 'All' || lead.status === filter) && (!term || [lead.name, lead.message, lead.phone, lead.email || '', lead.service || '', lead.targetBusiness].some((value) => value.toLowerCase().includes(term))));
  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    // Default: unanswered inquiries first, newest on top.
    if (sort.key === 'smart') return RANK[a.status] - RANK[b.status] || time(b) - time(a);
    let result = 0;
    if (sort.key === 'received') result = time(a) - time(b);
    else if (sort.key === 'status') result = RANK[a.status] - RANK[b.status] || time(b) - time(a);
    else if (sort.key === 'customer') result = a.name.localeCompare(b.name);
    else result = a.targetBusiness.localeCompare(b.targetBusiness);
    return sort.dir === 'asc' ? result : -result;
  }), [filtered, sort]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const shown = sorted.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  function sortBy(key: SortKey) {
    setPage(1);
    setSort((current) => (current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'received' ? 'desc' : 'asc' }));
  }

  // Inquiries per day for the last 30 days, split by status.
  const series = useMemo(() => {
    const days: { day: string; New: number; Contacted: number; Converted: number }[] = [];
    for (let n = 29; n >= 0; n -= 1) { const d = new Date(); d.setDate(d.getDate() - n); days.push({ day: dayOf(d), New: 0, Contacted: 0, Converted: 0 }); }
    const index = new Map(days.map((entry) => [entry.day, entry]));
    ofBusiness.forEach((lead) => { if (!lead.createdAt) return; const entry = index.get(dayOf(new Date(lead.createdAt))); if (entry) entry[lead.status] += 1; });
    return days;
  }, [ofBusiness]);
  const last30 = series.reduce((sum, entry) => sum + entry.New + entry.Contacted + entry.Converted, 0);
  const answered = ofBusiness.filter((lead) => lead.status !== 'New').length;
  const rate = ofBusiness.length ? Math.round((answered / ofBusiness.length) * 100) : 0;

  // Opens in Excel. Cells that start with = + - @ are prefixed so a customer can't plant a formula.
  const exportCsv = () => {
    const cell = (value: unknown) => { let text = String(value ?? '').replace(/\r?\n/g, ' '); if (/^[=+\-@\t]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g, '""')}"`; };
    const header = ['Date', 'Business', 'Name', 'Phone', 'Email', 'Service', 'Message', 'Status'];
    const rows = sorted.map((lead) => [lead.createdAt ? new Date(lead.createdAt).toLocaleString('en-IN') : lead.timestamp, lead.targetBusiness, lead.name, lead.phone, lead.email || '', lead.service || '', lead.message, lead.status]);
    const csv = '﻿' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `inquiries-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  const icon = 'grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white text-[#4a4c55] hover:border-[#101115] hover:text-[#101115]';
  const th = 'px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e7079]';
  const sortHead = (key: SortKey, label: string, className?: string) => {
    const on = sort.key === key;
    return (
      <th scope="col" aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cx(th, className)}>
        <button type="button" onClick={() => sortBy(key)} className={cx('inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-[#101115]', on && 'text-[#002fa7]')}>{label}{on ? (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />) : <ChevronsUpDown size={12} className="opacity-50" aria-hidden="true" />}</button>
      </th>
    );
  };
  type Tag = { key: string; label: string; className: string; title?: string };
  const tagList = (lead: Lead): Tag[] => [
    ...(isOverdue(lead) ? [{ key: 'late', label: 'Reply pending', className: 'bg-[#fdecea] text-[#b42318]', title: `Nobody has answered this for more than ${OVERDUE_DAYS} days` }] : []),
    ...(lead.quote ? [{ key: 'quote', label: 'Quote', className: 'bg-[#f3e8ff] text-[#6b3fb3]', title: 'The customer also sent this to other businesses, so reply quickly' }] : []),
    ...(!lead.withdrawn && (lead.replies?.length || 0) > 0 ? [{ key: 'replied', label: 'Replied', className: 'bg-[#e7f4e5] text-[#2b7a26]' }] : []),
    ...(lead.withdrawn ? [{ key: 'withdrawn', label: 'Withdrawn', className: 'bg-[#f1f1ee] text-[#6e7079]' }] : []),
  ];
  const renderTag = (tag: Tag) => <span key={tag.key} title={tag.title} className={cx('shrink-0 rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold leading-4', tag.className)}>{tag.label}</span>;
  // In the table, only the first two tags fit. The rest are counted ("+1") and shown in the side panel.
  const tags = (lead: Lead, limit = 99) => {
    const all = tagList(lead);
    const rest = all.slice(limit);
    return <>{all.slice(0, limit).map(renderTag)}{rest.length > 0 && <span className="shrink-0 rounded-[6px] bg-[#f1f1ee] px-1.5 py-0.5 text-[11px] font-semibold leading-4 text-[#4a4c55]" title={rest.map((tag) => tag.label).join(', ')}>+{rest.length}</span>}</>;
  };
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pb-24 pt-6 md:px-8 lg:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[22px]">Customer inquiries</h1><p className="text-[13px] leading-5 text-[#6e7079]">Reply fast. Customers usually contact two or three businesses.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {listings.length > 1
            ? <ListingPicker businesses={listings} value={business === 'all' ? '' : business} onChange={(id) => { setBusiness(id || 'all'); setPage(1); }} allLabel={`All listings (${listings.length})`} label="Show inquiries for" />
            : businesses.length > 1 && <select aria-label="Business" value={business} onChange={(event) => { setBusiness(event.target.value); setPage(1); }} className="h-9 max-w-[220px] rounded-[10px] border border-[#dcdbd5] bg-white px-3 text-[13px]"><option value="all">All listings</option>{businesses.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>}
          <button type="button" onClick={exportCsv} disabled={!sorted.length} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#dcdbd5] bg-white px-3 font-display text-[13px] font-medium hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-50"><Download size={15} aria-hidden="true" />Export CSV</button>
        </div>
      </div>

      {overdue > 0 && (
        <button type="button" onClick={() => { setFilter('New'); setSort({ key: 'received', dir: 'asc' }); setPage(1); }} className="flex items-center gap-3 rounded-[12px] border border-[#f1c9c4] bg-[#fff6f5] px-4 py-2.5 text-left hover:bg-[#fde8e5]">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#b42318] text-[12px] font-semibold text-white">{overdue}</span>
          <span className="text-[13px] leading-5 text-[#8c1d13]"><span className="font-semibold">{overdue === 1 ? '1 inquiry has' : `${overdue} inquiries have`} been waiting more than {OVERDUE_DAYS} days.</span> Tap to see the oldest first. Quick replies win customers.</span>
        </button>
      )}

      <section aria-label="Inquiry charts" className="dash-stagger grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Inquiries over time</h2><p className="text-[12px] leading-4 text-[#6e7079]">Last 30 days, by status</p></div>
            <div className="flex items-end gap-4 text-right"><div><p className="text-[22px] font-semibold leading-6 tabular-nums">{last30}</p><p className="text-[11px] leading-4 text-[#6e7079]">in 30 days</p></div><div><p className="text-[22px] font-semibold leading-6 tabular-nums">{rate}%</p><p className="text-[11px] leading-4 text-[#6e7079]">followed up</p></div></div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">{STATUS_KEYS.map((key) => <span key={key.id} className="inline-flex items-center gap-1.5 text-[12px] text-[#4a4c55]"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: key.colour }} aria-hidden="true" />{key.label}</span>)}</div>
          <StackedBars key={`${business}-${leads.length}`} series={series} keys={STATUS_KEYS} valueOf={(entry, key) => entry[key as 'New' | 'Contacted' | 'Converted']} />
        </article>
        <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">By status</h2><p className="text-[12px] leading-4 text-[#6e7079]">All time · {business === 'all' ? 'all listings' : (businesses.find(([key]) => key === business)?.[1] || '')}</p></div>
          <div className="flex flex-1 flex-col justify-center"><Donut stacked slices={STATUSES.map((status) => ({ label: status, value: counts[status], colour: dot[status] }))} centreLabel="Inquiries" emptyText="No inquiries yet." /></div>
        </article>
      </section>

      <section className="overflow-hidden rounded-[16px] border border-[#dcdbd5] bg-white" aria-label="Inquiries table">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#ecebe7] p-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
            {(['All', ...STATUSES] as const).map((status) => <button key={status} type="button" onClick={() => { setFilter(status); setPage(1); }} aria-pressed={filter === status} className={cx('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-display text-[13px] font-medium', filter === status ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] hover:border-[#101115]')}>{status !== 'All' && <span className="h-2 w-2 rounded-full" style={{ background: dot[status] }} aria-hidden="true" />}{status}<span className="tabular-nums text-[#6e7079]">{counts[status]}</span></button>)}
          </div>
          <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-[10px] border border-[#dcdbd5] bg-white px-3 focus-within:border-[#002fa7] sm:w-72"><Search size={15} className="shrink-0 text-[#6e7079]" aria-hidden="true" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name, phone, message" aria-label="Search inquiries" className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#9a9ba3]" /></label>
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-[#ecebe7] bg-[#fafaf8] px-4 py-1.5 text-[12px] text-[#6e7079]">
          <span>{sort.key === 'smart' ? 'Unanswered first, newest on top. Click a column title to sort.' : 'Sorted by your choice.'}</span>
          {sort.key !== 'smart' && <button type="button" onClick={() => { setSort({ key: 'smart', dir: 'desc' }); setPage(1); }} className="font-display font-medium text-[#002fa7] hover:underline">Back to unanswered first</button>}
        </div>

        {sorted.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Inbox size={20} aria-hidden="true" /></span><p className="text-[15px] font-semibold">{leads.length ? 'No inquiries match this filter' : 'No inquiries yet'}</p><p className="max-w-[420px] text-[13px] leading-5 text-[#6e7079]">{leads.length ? 'Try another status or search.' : 'When a customer fills the inquiry form on your live profile, it shows up here and we email you.'}</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-[13px]">
              <colgroup><col className="w-[190px]" /><col className="w-[160px]" /><col /><col className="w-[110px]" /><col className="w-[128px]" /><col className="w-[160px]" /></colgroup>
              <thead className="bg-[#f7f7f4]">
                <tr>{sortHead('customer', 'Customer')}{sortHead('listing', 'Listing')}<th scope="col" className={th}>Inquiry</th>{sortHead('received', 'Received')}{sortHead('status', 'Status')}<th scope="col" className={cx(th, 'text-right')}>Contact</th></tr>
              </thead>
              <tbody>
                {shown.map((lead) => (
                  <tr key={lead.id} onClick={() => onSelectLead(lead)} className="h-[60px] cursor-pointer border-t border-[#ecebe7] transition-colors hover:bg-[#fafaf8]">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fbe6ec] font-display text-[13px] font-semibold text-[#7a2842]">{(lead.name || '?')[0].toUpperCase()}</span>
                        <div className="min-w-0"><p className={cx('truncate font-display text-[13px] leading-4', lead.status === 'New' ? 'font-bold' : 'font-semibold')}>{lead.name}{lead.status === 'New' && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-[#002fa7] align-middle" title="New" aria-label="New" />}</p><p className="truncate text-[12px] leading-4 text-[#6e7079]">{lead.email || lead.service || 'Phone inquiry'}</p></div>
                      </div>
                    </td>
                    <td className="px-4 py-2"><p className="truncate text-[13px] leading-4" title={lead.targetBusiness}>{lead.targetBusiness}</p></td>
                    <td className="px-4 py-2">
                      <span className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                        {lead.service && <span className="min-w-0 max-w-[130px] truncate rounded-[6px] bg-[#e6ebf7] px-1.5 py-0.5 text-[11px] font-semibold leading-4 text-[#002fa7]" title={lead.service}>{lead.service}</span>}
                        {tags(lead, 2)}
                      </span>
                      <span className="mt-1 block truncate text-[13px] leading-4 text-[#4a4c55]" title={lead.message}>{lead.message}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2"><p className="text-[13px] leading-4">{shortDate(lead.createdAt) || lead.timestamp}</p><p className="text-[12px] leading-4 text-[#6e7079]">{lead.timestamp}</p></td>
                    <td className="px-4 py-2" onClick={stop}>
                      {onStatusChange
                        ? <StatusMenu lead={lead} onChange={(status) => onStatusChange(lead.id, status)} />
                        : <span className={cx('inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] font-semibold', pill[lead.status])}>{lead.status}</span>}
                    </td>
                    <td className="px-4 py-2" onClick={stop}>
                      <div className="ml-auto grid w-[128px] grid-cols-4 gap-1.5">
                        {lead.phone ? <a href={`tel:${lead.phone}`} onClick={() => { if (lead.status === 'New' && onStatusChange) onStatusChange(lead.id, 'Contacted'); }} title="Call customer" aria-label={`Call ${lead.name}`} className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#002fa7] text-white hover:bg-[#00248a]"><Phone size={15} aria-hidden="true" /></a> : <span />}
                        {lead.phone ? <a href={whatsappLink(lead)} onClick={() => { if (lead.status === 'New' && onStatusChange) onStatusChange(lead.id, 'Contacted'); }} target="_blank" rel="noreferrer" title="WhatsApp" aria-label={`WhatsApp ${lead.name}`} className={icon}><MessageCircle size={15} aria-hidden="true" /></a> : <span />}
                        {lead.email ? <a href={`mailto:${lead.email}`} title="Email" aria-label={`Email ${lead.name}`} className={icon}><Mail size={15} aria-hidden="true" /></a> : <span />}
                        <button type="button" onClick={() => onSelectLead(lead)} title="Open inquiry" aria-label={`Open inquiry from ${lead.name}`} className={icon}><Eye size={15} aria-hidden="true" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sorted.length > PER_PAGE && (
          <nav aria-label="Inquiry pages" className="flex items-center justify-between gap-3 border-t border-[#ecebe7] px-4 py-2.5">
            <p className="text-[12px] text-[#6e7079]">{(currentPage - 1) * PER_PAGE + 1}–{Math.min(currentPage * PER_PAGE, sorted.length)} of {sorted.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} aria-hidden="true" /></button>
              <span className="px-2 text-[13px] font-medium">Page {currentPage} of {pageCount}</span>
              <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} aria-hidden="true" /></button>
            </div>
          </nav>
        )}
      </section>

    </main>
  );
};
