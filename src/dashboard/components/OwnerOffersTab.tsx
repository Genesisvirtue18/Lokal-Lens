import { useConfirm } from '@/components/ConfirmProvider';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Copy, Pause, Play, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { Field, cx, fieldClass } from '@/components/ds';
import { checkOffer, clean } from '@/lib/business-validation';
import { updateOwnerBusiness } from '../api';
import { BusinessListing } from '../types';
import { CHART, Donut } from './charts';
import { ListingPicker } from './ListingPicker';

interface Props { businesses: BusinessListing[]; onChanged: () => Promise<void> | void; showToast: (message: string) => void }
type Offer = NonNullable<BusinessListing['offers']>[number];
type Status = 'live' | 'paused' | 'expired';
type SortKey = 'smart' | 'offer' | 'until' | 'status';

const PER_PAGE = 10;
const SOON_DAYS = 7;
const RANK: Record<Status, number> = { live: 0, paused: 1, expired: 2 };
const LOOK: Record<Status, { label: string; dot: string; pill: string }> = {
  live: { label: 'Live', dot: CHART.green, pill: 'border-[#c5e3c1] bg-[#e7f4e5] text-[#2b7a26]' },
  paused: { label: 'Paused', dot: CHART.amber, pill: 'border-[#f0dcae] bg-[#fbf0d9] text-[#8a5a00]' },
  expired: { label: 'Expired', dot: '#9a9ba3', pill: 'border-[#dcdbd5] bg-[#f1f1ee] text-[#6e7079]' },
};
const today = () => new Date().toISOString().slice(0, 10);
const when = (value?: string) => { try { return new Date(value || '').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
const state = (offer: Offer): Status => (offer.isActive === false ? 'paused' : offer.validUntil && new Date(offer.validUntil) < new Date() ? 'expired' : 'live');
// Whole days from now until the offer ends (negative once it has ended). Module level, so the render stays pure.
const daysLeft = (offer: Offer) => (offer.validUntil ? Math.ceil((new Date(offer.validUntil).getTime() - Date.now()) / 86400000) : 9999);
const endsText = (offer: Offer) => { const days = daysLeft(offer); return days < 0 ? `Ended ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago` : days === 0 ? 'Ends today' : days === 1 ? 'Ends tomorrow' : `${days} days left`; };
const payload = (offers: Offer[]) => offers.map((offer) => ({ title: offer.title, ...(offer.description ? { description: offer.description } : {}), ...(offer.code ? { code: offer.code } : {}), ...(offer.occasion ? { occasion: offer.occasion } : {}), ...(offer.howToAvail ? { howToAvail: offer.howToAvail } : {}), ...(offer.validUntil ? { validUntil: new Date(offer.validUntil).toISOString() } : {}), isActive: offer.isActive }));

// Offers across all listings. Live offers appear on the profile and on the public Offers page.
export const OwnerOffersTab: React.FC<Props> = ({ businesses, onChanged, showToast }) => {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState(businesses[0]?.id || '');
  const [draft, setDraft] = useState({ title: '', occasion: '', validUntil: '', code: '', description: '', howToAvail: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [scope, setScope] = useState('');
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'smart', dir: 'asc' });

  useEffect(() => {
    if (!adding) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setAdding(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [adding]);

  const all = useMemo(() => businesses.flatMap((business) => (business.offers || []).map((offer) => ({ business, offer, status: state(offer) }))), [businesses]);
  const scoped = all.filter((row) => !scope || row.business.id === scope);
  const counts = { all: scoped.length, live: scoped.filter((r) => r.status === 'live').length, paused: scoped.filter((r) => r.status === 'paused').length, expired: scoped.filter((r) => r.status === 'expired').length };
  const liveAll = all.filter((r) => r.status === 'live').length;
  const soon = scoped.filter((r) => r.status === 'live' && daysLeft(r.offer) <= SOON_DAYS).sort((a, b) => daysLeft(a.offer) - daysLeft(b.offer));
  const term = search.trim().toLowerCase();
  const filtered = scoped.filter((r) => (filter === 'all' || r.status === filter) && (!term || [r.offer.title, r.offer.code || '', r.offer.occasion || '', r.business.name].some((v) => v.toLowerCase().includes(term))));
  const sorted = [...filtered].sort((a, b) => {
    // Default: live first, then the ones ending soonest.
    if (sort.key === 'smart') return RANK[a.status] - RANK[b.status] || (a.status === 'expired' ? daysLeft(b.offer) - daysLeft(a.offer) : daysLeft(a.offer) - daysLeft(b.offer));
    let result = 0;
    if (sort.key === 'offer') result = a.offer.title.localeCompare(b.offer.title);
    else if (sort.key === 'until') result = daysLeft(a.offer) - daysLeft(b.offer);
    else result = RANK[a.status] - RANK[b.status];
    return sort.dir === 'asc' ? result : -result;
  });
  const pageCount = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const shown = sorted.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  async function save(business: BusinessListing, offers: Offer[], message: string) {
    setBusy(business.id); setError('');
    try { await updateOwnerBusiness(business.id, { offers: payload(offers) }); await onChanged(); showToast(message); return true; }
    catch (reason) { const text = reason instanceof Error ? reason.message : 'Unable to save the offer.'; setError(text); showToast(text); return false; }
    finally { setBusy(''); }
  }
  async function add() {
    const business = businesses.find((item) => item.id === target);
    if (!business) { setError('Choose a listing.'); return; }
    const existing = business.offers || [];
    const message = checkOffer(draft, existing.map((offer) => ({ title: offer.title })) as never);
    if (message) { setError(message); return; }
    const next: Offer = { id: '', title: draft.title.trim(), description: draft.description.trim(), code: draft.code.toUpperCase(), occasion: draft.occasion.trim(), howToAvail: draft.howToAvail.trim(), validUntil: `${draft.validUntil}T23:59:59`, isActive: true };
    if (await save(business, [...existing, next], business.status === 'Active' ? 'Offer added. It’s live now.' : 'Offer added. It goes live when your listing is approved.')) { setAdding(false); setDraft({ title: '', occasion: '', validUntil: '', code: '', description: '', howToAvail: '' }); }
  }
  const toggle = (business: BusinessListing, offer: Offer) => save(business, (business.offers || []).map((item) => (item.id === offer.id ? { ...item, isActive: !item.isActive } : item)), offer.isActive ? 'Offer paused.' : 'Offer is live again.');
  const remove = async (business: BusinessListing, offer: Offer) => { if (await confirm({ title: `Delete “${offer.title}”?`, message: 'Customers will no longer see this offer.', confirmLabel: 'Delete offer', tone: 'danger' })) save(business, (business.offers || []).filter((item) => item.id !== offer.id), 'Offer deleted.'); };
  const copy = async (code: string) => { try { await navigator.clipboard.writeText(code); showToast(`Code ${code} copied.`); } catch { showToast('Could not copy the code.'); } };
  function sortBy(key: SortKey) { setPage(1); setSort((current) => (current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })); }
  function openAdd() { setTarget(scope || businesses[0]?.id || ''); setError(''); setAdding(true); }

  const th = 'px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e7079]';
  const sortHead = (key: SortKey, title: string, className?: string) => {
    const on = sort.key === key;
    return (
      <th scope="col" aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cx(th, className)}>
        <button type="button" onClick={() => sortBy(key)} className={cx('inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-[#101115]', on && 'text-[#002fa7]')}>{title}{on ? (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />) : <ChevronsUpDown size={12} className="opacity-50" aria-hidden="true" />}</button>
      </th>
    );
  };
  const scopeName = scope ? (businesses.find((item) => item.id === scope)?.name || '') : businesses.length > 1 ? `All ${businesses.length} listings` : (businesses[0]?.name || '');
  const iconBtn = 'grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white text-[#4a4c55] hover:border-[#101115] hover:text-[#101115] disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pb-24 pt-6 md:px-8 lg:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[22px]">Offers and deals</h1><p className="text-[13px] leading-5 text-[#6e7079]">{liveAll} live now. Live offers show on your profile and on the Offers page.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {businesses.length > 1 && <ListingPicker businesses={businesses} value={scope} onChange={(id) => { setScope(id); setPage(1); }} allLabel={`All listings (${businesses.length})`} label="Show offers for" />}
          {businesses.length > 0 && <button type="button" onClick={openAdd} className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#002fa7] px-4 font-display text-[13px] font-medium text-white hover:bg-[#00248a]"><Plus size={16} aria-hidden="true" />Add an offer</button>}
        </div>
      </div>
      {!adding && error && <p role="alert" className="rounded-[10px] bg-[#fce9e7] px-4 py-3 text-[13px] text-[#b42318]">{error}</p>}

      {all.length > 0 && (
        <section aria-label="Offer summary" className="dash-stagger grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
            <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Offers by status</h2><p className="text-[12px] leading-4 text-[#6e7079]">{scopeName}</p></div>
            <div className="flex flex-1 flex-col justify-center"><Donut slices={(['live', 'paused', 'expired'] as const).map((s) => ({ label: LOOK[s].label, value: counts[s], colour: LOOK[s].dot }))} centreLabel="Offers" emptyText="No offers yet." /></div>
          </article>
          <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
            <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Ending soon</h2><p className="text-[12px] leading-4 text-[#6e7079]">Live offers that end in the next {SOON_DAYS} days</p></div>
            {soon.length ? (
              <ul className="flex flex-1 flex-col divide-y divide-[#ecebe7]">
                {soon.slice(0, 5).map(({ business, offer }) => (
                  <li key={`${business.id}-${offer.id || offer.title}`} className="flex items-center gap-3 py-2 first:pt-0">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#fbf0d9] text-[#8a5a00]"><Tag size={15} aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-display text-[13px] font-semibold leading-4">{offer.title}</span><span className="block truncate text-[12px] leading-4 text-[#6e7079]">{business.name}</span></span>
                    <span className="shrink-0 rounded-full bg-[#fbf0d9] px-2 py-0.5 text-[11px] font-semibold text-[#8a5a00]">{endsText(offer)}</span>
                  </li>
                ))}
              </ul>
            ) : <div className="flex flex-1 flex-col items-center justify-center gap-1 rounded-[12px] bg-[#f7f7f4] px-4 py-8 text-center"><p className="text-[14px] font-semibold">Nothing ends soon</p><p className="text-[12px] text-[#6e7079]">You will see offers here a week before they end.</p></div>}
          </article>
        </section>
      )}

      {all.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-[#bdbcb5] bg-white px-6 py-14 text-center"><span className="grid h-12 w-12 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Tag size={22} aria-hidden="true" /></span><p className="text-[16px] font-medium">No offers yet</p><p className="max-w-[420px] text-[14px] text-[#4a4c55]">Festival and seasonal offers bring in customers who are ready to buy. Add your first one.</p>{businesses.length > 0 && <button type="button" onClick={openAdd} className="inline-flex h-10 items-center gap-1.5 rounded-[12px] bg-[#002fa7] px-4 font-display text-[13px] font-medium text-white hover:bg-[#00248a]"><Plus size={16} aria-hidden="true" />Add an offer</button>}</div>
      ) : (
        <section className="overflow-hidden rounded-[16px] border border-[#dcdbd5] bg-white" aria-label="Offers table">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#ecebe7] p-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
              {(['all', 'live', 'paused', 'expired'] as const).map((id) => <button key={id} type="button" onClick={() => { setFilter(id); setPage(1); }} aria-pressed={filter === id} className={cx('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-display text-[13px] font-medium', filter === id ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] hover:border-[#101115]')}>{id !== 'all' && <span className="h-2 w-2 rounded-full" style={{ background: LOOK[id].dot }} aria-hidden="true" />}{id === 'all' ? 'All' : LOOK[id].label}<span className="tabular-nums text-[#6e7079]">{counts[id]}</span></button>)}
            </div>
            <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-[10px] border border-[#dcdbd5] bg-white px-3 focus-within:border-[#002fa7] sm:w-72"><Search size={15} className="shrink-0 text-[#6e7079]" aria-hidden="true" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search offer, code or listing" aria-label="Search offers" className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#9a9ba3]" /></label>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-[#ecebe7] bg-[#fafaf8] px-4 py-1.5 text-[12px] text-[#6e7079]">
            <span>{sort.key === 'smart' ? 'Live first, ending soonest on top. Click a column title to sort.' : 'Sorted by your choice.'}</span>
            {sort.key !== 'smart' && <button type="button" onClick={() => { setSort({ key: 'smart', dir: 'asc' }); setPage(1); }} className="font-display font-medium text-[#002fa7] hover:underline">Back to live first</button>}
          </div>

          {sorted.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Tag size={20} aria-hidden="true" /></span><p className="text-[15px] font-semibold">No offers match this filter</p><p className="text-[13px] text-[#6e7079]">Try another status or search.</p></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] table-fixed border-collapse text-left text-[13px]">
                <colgroup><col /><col className="w-[170px]" /><col className="w-[130px]" /><col className="w-[150px]" /><col className="w-[120px]" /><col className="w-[116px]" /></colgroup>
                <thead className="bg-[#f7f7f4]">
                  <tr>{sortHead('offer', 'Offer')}<th scope="col" className={th}>Listing</th><th scope="col" className={th}>Code</th>{sortHead('until', 'Valid till')}{sortHead('status', 'Status')}<th scope="col" className={cx(th, 'text-right')}>Action</th></tr>
                </thead>
                <tbody>
                  {shown.map(({ business, offer, status }) => (
                    <tr key={`${business.id}-${offer.id || offer.title}`} className={cx('h-[60px] border-t border-[#ecebe7] transition-colors hover:bg-[#fafaf8]', status === 'expired' && 'text-[#6e7079]')}>
                      <td className="px-4 py-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={cx('truncate font-display text-[13px] font-semibold leading-4', status === 'expired' && 'font-medium')} title={offer.title}>{offer.title}</span>
                          {offer.occasion && <span className="shrink-0 rounded-[6px] bg-[#fbe6ec] px-1.5 py-0.5 text-[11px] font-semibold leading-4 text-[#7a2842]">{offer.occasion}</span>}
                        </span>
                        <span className="mt-1 block truncate text-[12px] leading-4 text-[#6e7079]" title={offer.description}>{business.status !== 'Active' ? 'Not visible yet. Your listing isn’t live.' : offer.description || offer.howToAvail || ' '}</span>
                      </td>
                      <td className="px-4 py-2"><p className="truncate text-[13px] leading-4" title={business.name}>{business.name}</p></td>
                      <td className="px-4 py-2">
                        {offer.code ? <button type="button" onClick={() => copy(offer.code as string)} title="Copy code" className="inline-flex max-w-full items-center gap-1.5 rounded-[8px] border border-dashed border-[#bdbcb5] bg-[#f7f7f4] px-2 py-1 font-mono text-[12px] font-semibold text-[#101115] hover:border-[#002fa7] hover:text-[#002fa7]"><span className="truncate">{offer.code}</span><Copy size={12} className="shrink-0" aria-hidden="true" /></button> : <span className="text-[#9a9ba3]">No code</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2"><p className="text-[13px] leading-4">{when(offer.validUntil)}</p><p className={cx('text-[12px] leading-4', status === 'live' && daysLeft(offer) <= SOON_DAYS ? 'font-medium text-[#8a5a00]' : 'text-[#6e7079]')}>{endsText(offer)}</p></td>
                      <td className="px-4 py-2"><span className={cx('inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-semibold', LOOK[status].pill)}><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: LOOK[status].dot }} aria-hidden="true" />{LOOK[status].label}</span></td>
                      <td className="px-4 py-2">
                        <div className="ml-auto grid w-[72px] grid-cols-2 gap-1.5">
                          {status !== 'expired' ? <button type="button" onClick={() => toggle(business, offer)} disabled={busy === business.id} title={offer.isActive ? 'Pause this offer' : 'Make it live again'} aria-label={`${offer.isActive ? 'Pause' : 'Resume'} ${offer.title}`} className={iconBtn}>{offer.isActive ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}</button> : <span />}
                          <button type="button" onClick={() => remove(business, offer)} disabled={busy === business.id} title="Delete" aria-label={`Delete ${offer.title}`} className={cx(iconBtn, 'hover:border-[#b42318] hover:text-[#b42318]')}><Trash2 size={14} aria-hidden="true" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {sorted.length > PER_PAGE && (
            <nav aria-label="Offer pages" className="flex items-center justify-between gap-3 border-t border-[#ecebe7] px-4 py-2.5">
              <p className="text-[12px] text-[#6e7079]">{(currentPage - 1) * PER_PAGE + 1}–{Math.min(currentPage * PER_PAGE, sorted.length)} of {sorted.length}</p>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} aria-hidden="true" /></button>
                <span className="px-2 text-[13px] font-medium">Page {currentPage} of {pageCount}</span>
                <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} aria-hidden="true" /></button>
              </div>
            </nav>
          )}
        </section>
      )}

      {adding && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#101115]/50 p-3 sm:p-6" onClick={() => setAdding(false)}>
          <div role="dialog" aria-modal="true" aria-label="New offer" onClick={(event) => event.stopPropagation()} className="dash-pop flex max-h-[92vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_24px_64px_rgba(16,17,21,.28)]">
            <header className="flex items-center gap-3 border-b border-[#ecebe7] px-4 py-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Tag size={18} aria-hidden="true" /></span>
              <div className="min-w-0 flex-1"><h2 className="text-[17px] font-semibold leading-6 tracking-[-0.01em]">Add an offer</h2><p className="text-[13px] leading-4 text-[#6e7079]">It shows on your profile and on the Offers page while it is live.</p></div>
              <button type="button" onClick={() => setAdding(false)} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-[#4a4c55] hover:bg-[#f1f1ee]"><X size={18} aria-hidden="true" /></button>
            </header>
            <div className="grid flex-1 gap-4 overflow-y-auto p-4 sm:grid-cols-2">
              {businesses.length > 1 && <div className="sm:col-span-2"><span className="mb-1.5 block font-display text-[14px] font-medium">Listing</span><ListingPicker businesses={businesses} value={target} onChange={setTarget} align="left" label="Choose the listing for this offer" /></div>}
              <Field label="Offer title" required className="sm:col-span-2"><input autoFocus value={draft.title} onChange={(event) => { setDraft({ ...draft, title: clean.text(event.target.value, 80) }); setError(''); }} maxLength={80} placeholder="e.g. 20% off Diwali party packages" className={fieldClass} /></Field>
              <Field label="Occasion" optional><input value={draft.occasion} onChange={(event) => setDraft({ ...draft, occasion: clean.place(event.target.value).slice(0, 30) })} maxLength={30} placeholder="e.g. Diwali" className={fieldClass} /></Field>
              <Field label="Valid until" required><input type="date" min={today()} value={draft.validUntil} onChange={(event) => { setDraft({ ...draft, validUntil: event.target.value }); setError(''); }} className={fieldClass} /></Field>
              <Field label="Coupon code" optional><input value={draft.code} onChange={(event) => { setDraft({ ...draft, code: event.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20) }); setError(''); }} maxLength={20} placeholder="e.g. DIWALI20" className={fieldClass} /></Field>
              <Field label="Details" optional><input value={draft.description} onChange={(event) => setDraft({ ...draft, description: clean.text(event.target.value, 200) })} maxLength={200} placeholder="Conditions, who it’s for…" className={fieldClass} /></Field>
              <Field label="How to get this offer" optional className="sm:col-span-2"><input value={draft.howToAvail} onChange={(event) => setDraft({ ...draft, howToAvail: clean.text(event.target.value, 160) })} maxLength={160} placeholder="e.g. Show this code at the shop" className={fieldClass} /><span className="mt-2 flex flex-wrap gap-1.5">{['Show this code at the shop', 'Use this code when you order online', 'Mention this offer when you call'].map((text) => <button key={text} type="button" onClick={() => setDraft({ ...draft, howToAvail: text })} className="rounded-full border border-[#bdbcb5] bg-white px-3 py-1 font-display text-[12px] font-medium text-[#4a4c55] hover:border-[#002fa7] hover:text-[#002fa7]">{text}</button>)}</span></Field>
              {error && <p role="alert" className="text-[13px] leading-5 text-[#b42318] sm:col-span-2">{error}</p>}
            </div>
            <footer className="flex items-center justify-end gap-2 border-t border-[#ecebe7] bg-[#fafaf8] px-4 py-2.5">
              <button type="button" onClick={() => { setAdding(false); setError(''); }} className="inline-flex h-9 items-center rounded-[10px] border border-[#dcdbd5] bg-white px-3.5 font-display text-[13px] font-medium hover:border-[#101115]">Cancel</button>
              <button type="button" onClick={add} disabled={Boolean(busy)} className="inline-flex h-9 items-center rounded-[10px] bg-[#002fa7] px-4 font-display text-[13px] font-medium text-white hover:bg-[#00248a] disabled:opacity-50">{busy ? 'Saving…' : 'Add offer'}</button>
            </footer>
          </div>
        </div>
      )}
    </main>
  );
};
