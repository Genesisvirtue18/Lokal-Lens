import { useConfirm } from '@/components/ConfirmProvider';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BadgeCheck, ChevronLeft, ChevronRight, ChevronsUpDown, MessageSquareReply, Pencil, Search, Star, Trash2, X } from 'lucide-react';
import { cx } from '@/components/ds';
import { removeReviewReply, replyToReview } from '../api';
import ReportReviewButton from '@/components/ReportReviewButton';
import { BusinessListing, Review } from '../types';
import { CHART, Donut, StackedBars, StackKey } from './charts';
import { ListingPicker } from './ListingPicker';

interface Props {
  reviews: Review[];
  businesses: BusinessListing[];
  onReviewChange: (reviewId: string, reply: { text: string; createdAt: string } | null) => void;
  showToast: (message: string) => void;
}

type SortKey = 'smart' | 'received' | 'rating' | 'customer';
const PER_PAGE = 10;
const MOODS: StackKey[] = [{ id: 'good', label: 'Positive (4–5★)', colour: CHART.green }, { id: 'ok', label: 'Neutral (3★)', colour: CHART.amber }, { id: 'bad', label: 'Negative (1–2★)', colour: CHART.coral }];
const mood = (rating: number) => (rating >= 4 ? 'good' : rating === 3 ? 'ok' : 'bad');
const dayOf = (value: Date) => value.toLocaleDateString('en-CA');
const time = (review: Review) => (review.createdAt ? new Date(review.createdAt).getTime() : 0);
const shortDate = (value?: string) => { try { return value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''; } catch { return ''; } };
const longDate = (value?: string) => { try { return new Date(value || '').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
const Stars = ({ value, size = 14 }: { value: number; size?: number }) => <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= value ? 'fill-[#f2a93b] text-[#f2a93b]' : 'text-[#d3d2cb]'} aria-hidden="true" />)}</span>;
// Module level, so the render stays pure.
const withinDays = (review: Review, days: number) => Boolean(review.createdAt) && Date.now() - new Date(review.createdAt as string).getTime() <= days * 86400000;
const label = 'mb-1.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-[#6e7079]';

export const OwnerReviewsTab: React.FC<Props> = ({ reviews, businesses, onReviewChange, showToast }) => {
  const confirm = useConfirm();
  const [filter, setFilter] = useState<'all' | 'open' | 'replied'>('all');
  const [business, setBusiness] = useState('');
  const [star, setStar] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'smart', dir: 'desc' });
  const [openId, setOpenId] = useState('');
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const open = reviews.find((review) => review.id === openId);

  useEffect(() => {
    if (!openId) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpenId(''); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openId]);

  const scoped = useMemo(() => reviews.filter((review) => !business || review.businessId === business), [reviews, business]);
  const waiting = scoped.filter((review) => !review.reply).length;
  const replied = scoped.length - waiting;
  const average = scoped.length ? scoped.reduce((sum, review) => sum + review.rating, 0) / scoped.length : 0;
  const term = search.trim().toLowerCase();
  const filtered = scoped.filter((review) => (!star || Math.round(review.rating) === star) && (filter === 'all' || (filter === 'open' ? !review.reply : Boolean(review.reply))) && (!term || [review.author, review.comment, review.businessName || ''].some((value) => value.toLowerCase().includes(term))));
  const sorted = useMemo(() => [...filtered].sort((a, b) => {
    // Default: reviews waiting for a reply first, newest on top.
    if (sort.key === 'smart') return Number(Boolean(a.reply)) - Number(Boolean(b.reply)) || time(b) - time(a);
    let result = 0;
    if (sort.key === 'received') result = time(a) - time(b);
    else if (sort.key === 'rating') result = a.rating - b.rating || time(b) - time(a);
    else result = a.author.localeCompare(b.author);
    return sort.dir === 'asc' ? result : -result;
  }), [filtered, sort]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const shown = sorted.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  const stars = useMemo(() => [5, 4, 3, 2, 1].map((n) => ({ star: n, label: `${n} ★`, value: scoped.filter((review) => Math.round(review.rating) === n).length, colour: n === 5 ? CHART.green : n === 4 ? CHART.lime : n === 3 ? CHART.amber : n === 2 ? '#f08a4b' : CHART.coral })), [scoped]);
  const series = useMemo(() => {
    // 12 weeks, each bar is 7 days. The label is the first day of that week.
    const weeks: { day: string; good: number; ok: number; bad: number }[] = [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let w = 11; w >= 0; w -= 1) { const start = new Date(today); start.setDate(start.getDate() - w * 7 - 6); weeks.push({ day: dayOf(start), good: 0, ok: 0, bad: 0 }); }
    scoped.forEach((review) => {
      if (!review.createdAt) return;
      const ago = Math.floor((today.getTime() - new Date(new Date(review.createdAt).setHours(0, 0, 0, 0)).getTime()) / 86400000);
      if (ago < 0 || ago >= 84) return;
      weeks[11 - Math.floor(ago / 7)][mood(review.rating)] += 1;
    });
    return weeks;
  }, [scoped]);
  const last30 = scoped.filter((review) => withinDays(review, 30)).length;

  function pickStar(n: number) { setStar((current) => (current === n ? 0 : n)); setPage(1); }
  function sortBy(key: SortKey) { setPage(1); setSort((current) => (current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'customer' ? 'asc' : 'desc' })); }
  function openReview(review: Review, edit = false) { setOpenId(review.id); setEditing(edit || !review.reply); setText(review.reply || ''); setError(''); }
  async function post(review: Review) {
    const clean = text.trim();
    if (clean.length < 2) { setError('Write at least 2 characters.'); return; }
    if (/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/.test(clean) || /https?:\/\//i.test(clean)) { setError('Please don’t put phone numbers or links in a public reply.'); return; }
    setBusy(true); setError('');
    try { const reply = await replyToReview(review.businessId || '', review.id, clean); onReviewChange(review.id, reply); setEditing(false); showToast('Your reply is now public.'); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to post your reply.'); }
    finally { setBusy(false); }
  }
  async function remove(review: Review) {
    if (!(await confirm({ title: 'Remove your reply?', message: 'Customers will no longer see it. You can write a new one later.', confirmLabel: 'Remove reply', tone: 'warning' }))) return;
    try { await removeReviewReply(review.businessId || '', review.id); onReviewChange(review.id, null); setEditing(true); setText(''); showToast('Reply removed.'); }
    catch (reason) { showToast(reason instanceof Error ? reason.message : 'Unable to remove the reply.'); }
  }

  const th = 'px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e7079]';
  const sortHead = (key: SortKey, title: string, className?: string) => {
    const on = sort.key === key;
    return (
      <th scope="col" aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cx(th, className)}>
        <button type="button" onClick={() => sortBy(key)} className={cx('inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-[#101115]', on && 'text-[#002fa7]')}>{title}{on ? (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />) : <ChevronsUpDown size={12} className="opacity-50" aria-hidden="true" />}</button>
      </th>
    );
  };
  const action = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3.5 font-display text-[13px] font-medium transition-colors';
  const scopeName = business ? (businesses.find((item) => item.id === business)?.name || '') : businesses.length > 1 ? `All ${businesses.length} listings` : (businesses[0]?.name || '');

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 pb-24 pt-6 md:px-8 lg:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[22px]">Customer reviews</h1><p className="text-[13px] leading-5 text-[#6e7079]">Reply in public. A good reply shows future customers you care.</p></div>
        {businesses.length > 1 && <ListingPicker businesses={businesses} value={business} onChange={(id) => { setBusiness(id); setPage(1); }} allLabel={`All listings (${businesses.length})`} label="Show reviews for" />}
      </div>

      <section aria-label="Review charts" className="dash-stagger grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Reviews per week</h2><p className="text-[12px] leading-4 text-[#6e7079]">{scopeName} · last 12 weeks</p></div>
            <div className="flex items-start gap-4 text-right">
              <div><p className="text-[22px] font-semibold leading-6 tabular-nums">{last30}</p><p className="text-[11px] leading-4 text-[#6e7079]">new in 30 days</p></div>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">{MOODS.map((item) => <span key={item.id} className="inline-flex items-center gap-1.5 text-[12px] text-[#4a4c55]"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: item.colour }} aria-hidden="true" />{item.label}</span>)}</div>
          <StackedBars key={`${business}-${reviews.length}`} labelPrefix="Week of " series={series} keys={MOODS} valueOf={(entry, key) => entry[key as 'good' | 'ok' | 'bad']} />
        </article>
        <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Rating breakdown</h2><p className="text-[12px] leading-4 text-[#6e7079]">Tap a row to see only those reviews</p></div>
          <div className="flex items-center gap-3 rounded-[12px] bg-[#f7f7f4] px-3.5 py-2.5">
            <p className="text-[34px] font-semibold leading-9 tracking-[-0.02em] tabular-nums">{average ? average.toFixed(1) : '–'}</p>
            <div className="flex flex-col gap-0.5"><Stars value={Math.round(average)} size={16} /><p className="text-[12px] leading-4 text-[#6e7079]">from {scoped.length} {scoped.length === 1 ? 'review' : 'reviews'}</p></div>
          </div>
          <ul className="flex flex-1 flex-col justify-between gap-1">
            {stars.map((row) => (
              <li key={row.star}>
                <button type="button" onClick={() => pickStar(row.star)} aria-pressed={star === row.star} title={star === row.star ? 'Show all stars again' : `Show only ${row.star} star reviews`} className={cx('grid w-full grid-cols-[30px_1fr_66px] items-center gap-3 rounded-[8px] px-2 py-1 text-left text-[13px] transition-colors hover:bg-[#f7f7f4]', star === row.star && 'bg-[#f3f6fd] ring-1 ring-[#002fa7]/30', star > 0 && star !== row.star && 'opacity-45')}>
                  <span className="text-[#4a4c55]">{row.label}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-[#ecebe7]"><span className="block h-full rounded-full" style={{ width: `${scoped.length ? (row.value / scoped.length) * 100 : 0}%`, background: row.colour }} /></span>
                  <span className="text-right tabular-nums"><strong className="font-semibold">{row.value}</strong><span className="ml-1.5 text-[12px] text-[#6e7079]">{scoped.length ? Math.round((row.value / scoped.length) * 100) : 0}%</span></span>
                </button>
              </li>
            ))}
          </ul>
        </article>
        <article className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Your replies</h2><p className="text-[12px] leading-4 text-[#6e7079]">{scoped.length ? `${Math.round((replied / scoped.length) * 100)}% answered` : 'No reviews yet'}</p></div>
          <div className="flex flex-1 flex-col justify-center"><Donut stacked slices={[{ label: 'Replied', value: replied, colour: CHART.green }, { label: 'Needs reply', value: waiting, colour: CHART.amber }]} centreLabel="Reviews" emptyText="No reviews yet." /></div>
        </article>
      </section>

      <section className="overflow-hidden rounded-[16px] border border-[#dcdbd5] bg-white" aria-label="Reviews table">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#ecebe7] p-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
            {([['all', 'All', scoped.length, ''], ['open', 'Needs reply', waiting, CHART.amber], ['replied', 'Replied', replied, CHART.green]] as const).map(([id, title, count, colour]) => <button key={id} type="button" onClick={() => { setFilter(id); setPage(1); }} aria-pressed={filter === id} className={cx('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-display text-[13px] font-medium', filter === id ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] hover:border-[#101115]')}>{colour && <span className="h-2 w-2 rounded-full" style={{ background: colour }} aria-hidden="true" />}{title}<span className="tabular-nums text-[#6e7079]">{count}</span></button>)}
          </div>
          <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-[10px] border border-[#dcdbd5] bg-white px-3 focus-within:border-[#002fa7] sm:w-72"><Search size={15} className="shrink-0 text-[#6e7079]" aria-hidden="true" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or review" aria-label="Search reviews" className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#9a9ba3]" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#ecebe7] px-3 py-2" role="group" aria-label="Filter by stars">
          <span className="mr-1 text-[12px] font-medium text-[#6e7079]">Stars</span>
          <button type="button" onClick={() => { setStar(0); setPage(1); }} aria-pressed={star === 0} className={cx('inline-flex h-7 items-center rounded-full border px-3 font-display text-[12px] font-medium', star === 0 ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] hover:border-[#101115]')}>All</button>
          {stars.map((row) => <button key={row.star} type="button" onClick={() => pickStar(row.star)} aria-pressed={star === row.star} className={cx('inline-flex h-7 items-center gap-1 rounded-full border px-3 font-display text-[12px] font-medium', star === row.star ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] hover:border-[#101115]')}>{row.star}<Star size={11} className="fill-[#f2a93b] text-[#f2a93b]" aria-hidden="true" /><span className="tabular-nums text-[#6e7079]">{row.value}</span></button>)}
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-[#ecebe7] bg-[#fafaf8] px-4 py-1.5 text-[12px] text-[#6e7079]">
          <span>{sort.key === 'smart' ? 'Needs reply first, newest on top. Click a column title to sort.' : 'Sorted by your choice.'}</span>
          {sort.key !== 'smart' && <button type="button" onClick={() => { setSort({ key: 'smart', dir: 'desc' }); setPage(1); }} className="font-display font-medium text-[#002fa7] hover:underline">Back to needs reply first</button>}
        </div>

        {sorted.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-12 text-center"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Star size={20} aria-hidden="true" /></span><p className="text-[15px] font-semibold">{reviews.length ? 'No reviews match this filter' : 'No reviews yet'}</p><p className="max-w-[420px] text-[13px] leading-5 text-[#6e7079]">{reviews.length ? 'Try another star, status or search.' : 'Once customers review your live listing, you can reply here.'}</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-[13px]">
              <colgroup><col className="w-[210px]" /><col className="w-[160px]" /><col className="w-[116px]" /><col /><col className="w-[100px]" /><col className="w-[140px]" /><col className="w-[100px]" /></colgroup>
              <thead className="bg-[#f7f7f4]">
                <tr>{sortHead('customer', 'Customer')}<th scope="col" className={th}>Listing</th>{sortHead('rating', 'Rating')}<th scope="col" className={th}>Review</th>{sortHead('received', 'Received')}<th scope="col" className={th}>Status</th><th scope="col" className={cx(th, 'text-right')}>Action</th></tr>
              </thead>
              <tbody>
                {shown.map((review) => (
                  <tr key={review.id} onClick={() => openReview(review)} className="h-[60px] cursor-pointer border-t border-[#ecebe7] transition-colors hover:bg-[#fafaf8]">
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fbe6ec] font-display text-[13px] font-semibold text-[#7a2842]">{(review.author || '?')[0].toUpperCase()}</span>
                        <div className="min-w-0"><p className={cx('flex items-center gap-1 truncate font-display text-[13px] leading-4', review.reply ? 'font-semibold' : 'font-bold')}><span className="truncate">{review.author}</span>{!review.reply && <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#f2a93b]" title="Needs a reply" aria-label="Needs a reply" />}</p>{review.verified && <p className="flex items-center gap-1 text-[12px] leading-4 text-[#2b7a26]"><BadgeCheck size={12} aria-hidden="true" />Verified</p>}</div>
                      </div>
                    </td>
                    <td className="px-4 py-2"><p className="truncate text-[13px] leading-4" title={review.businessName}>{review.businessName}</p></td>
                    <td className="px-4 py-2"><Stars value={review.rating} /></td>
                    <td className="px-4 py-2"><p className="truncate text-[13px] leading-4 text-[#4a4c55]" title={review.comment}>{review.comment || <span className="italic text-[#6e7079]">Rated without a comment</span>}</p></td>
                    <td className="whitespace-nowrap px-4 py-2"><p className="text-[13px] leading-4">{shortDate(review.createdAt)}</p><p className="text-[12px] leading-4 text-[#6e7079]">{review.timeAgo}</p></td>
                    <td className="px-4 py-2"><span className={cx('inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-semibold', review.reply ? 'border-[#c5e3c1] bg-[#e7f4e5] text-[#2b7a26]' : 'border-[#f0dcae] bg-[#fbf0d9] text-[#8a5a00]')}><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: review.reply ? CHART.green : CHART.amber }} aria-hidden="true" />{review.reply ? 'Replied' : 'Needs reply'}</span></td>
                    <td className="px-4 py-2 text-right" onClick={(event) => event.stopPropagation()}>
                      <button type="button" onClick={() => openReview(review, !review.reply)} className={cx('inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 font-display text-[12px] font-medium', review.reply ? 'border border-[#dcdbd5] bg-white hover:border-[#101115]' : 'bg-[#002fa7] text-white hover:bg-[#00248a]')}>{review.reply ? <Pencil size={13} aria-hidden="true" /> : <MessageSquareReply size={13} aria-hidden="true" />}{review.reply ? 'View' : 'Reply'}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sorted.length > PER_PAGE && (
          <nav aria-label="Review pages" className="flex items-center justify-between gap-3 border-t border-[#ecebe7] px-4 py-2.5">
            <p className="text-[12px] text-[#6e7079]">{(currentPage - 1) * PER_PAGE + 1}–{Math.min(currentPage * PER_PAGE, sorted.length)} of {sorted.length}</p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} aria-hidden="true" /></button>
              <span className="px-2 text-[13px] font-medium">Page {currentPage} of {pageCount}</span>
              <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} aria-hidden="true" /></button>
            </div>
          </nav>
        )}
      </section>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#101115]/50 p-3 sm:p-6" onClick={() => setOpenId('')}>
          <div role="dialog" aria-modal="true" aria-label={`Review by ${open.author}`} onClick={(event) => event.stopPropagation()} className="dash-pop flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_24px_64px_rgba(16,17,21,.28)]">
            <header className="flex items-center gap-3 border-b border-[#ecebe7] px-4 py-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fbe6ec] font-display text-[16px] font-semibold text-[#7a2842]">{(open.author || '?')[0].toUpperCase()}</span>
              <div className="min-w-0 flex-1"><h2 className="truncate text-[17px] font-semibold leading-6 tracking-[-0.01em]">{open.author}</h2><p className="truncate text-[13px] leading-4 text-[#4a4c55]">{open.businessName}<span className="text-[#6e7079]"> · {longDate(open.createdAt)}</span></p></div>
              <Stars value={open.rating} size={16} />
              <button type="button" onClick={() => setOpenId('')} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-[#4a4c55] hover:bg-[#f1f1ee]"><X size={18} aria-hidden="true" /></button>
            </header>
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
              <section>
                <h3 className={label}>Review</h3>
                {open.comment ? <p className="whitespace-pre-line rounded-[12px] bg-[#f7f7f4] px-3.5 py-3 text-[14px] leading-5">{open.comment}</p> : <p className="rounded-[12px] bg-[#f7f7f4] px-3.5 py-3 text-[14px] italic text-[#6e7079]">Rated without a comment.</p>}
                {open.verified && <p className="mt-1.5 flex items-center gap-1 text-[12px] text-[#2b7a26]"><BadgeCheck size={13} aria-hidden="true" />Verified customer</p>}
              </section>
              <section>
                <h3 className={label}>Your public reply</h3>
                {editing ? (
                  <div className="flex flex-col gap-2">
                    <textarea id={`reply-${open.id}`} autoFocus value={text} onChange={(event) => { setText(event.target.value.slice(0, 1000)); setError(''); }} rows={4} aria-label="Your public reply" placeholder="Thank them, answer their point, invite them back." className="w-full resize-none rounded-[10px] border border-[#dcdbd5] px-3 py-2.5 text-[13px] leading-5 outline-none placeholder:text-[#9a9ba3] focus:border-[#002fa7]" />
                    <div className="flex items-start justify-between gap-3 text-[11px] leading-4 text-[#6e7079]"><span role={error ? 'alert' : undefined} className={error ? 'text-[#b42318]' : ''}>{error || 'Replies are public. Keep them polite and don’t add phone numbers.'}</span><span className="shrink-0 tabular-nums">{text.length} / 1000</span></div>
                    <div className="flex justify-end gap-2">
                      {open.reply && <button type="button" onClick={() => { setEditing(false); setError(''); }} className={cx(action, 'border border-[#dcdbd5] bg-white hover:border-[#101115]')}>Cancel</button>}
                      <button type="button" onClick={() => post(open)} disabled={busy || text.trim().length < 2} className={cx(action, 'bg-[#002fa7] text-white hover:bg-[#00248a] disabled:cursor-not-allowed disabled:opacity-50')}>{busy ? 'Posting…' : 'Post reply'}</button>
                    </div>
                  </div>
                ) : open.reply ? (
                  <div className="rounded-[12px] bg-[#e7f4e5] px-3.5 py-3">
                    <p className="text-[12px] font-semibold text-[#2b7a26]">Posted {longDate(open.replyDate)}</p>
                    <p className="mt-1 whitespace-pre-line text-[14px] leading-5">{open.reply}</p>
                    <div className="mt-2 flex gap-4 text-[13px] font-medium"><button type="button" onClick={() => { setEditing(true); setText(open.reply || ''); }} className="inline-flex items-center gap-1 text-[#002fa7] hover:underline"><Pencil size={13} aria-hidden="true" />Edit</button><button type="button" onClick={() => remove(open)} className="inline-flex items-center gap-1 text-[#b42318] hover:underline"><Trash2 size={13} aria-hidden="true" />Remove</button></div>
                  </div>
                ) : null}
              </section>
            </div>
            <footer className="flex items-center justify-between gap-3 border-t border-[#ecebe7] bg-[#fafaf8] px-4 py-2.5">
              <ReportReviewButton businessId={open.businessId || ''} reviewId={open.id} />
              <button type="button" onClick={() => setOpenId('')} className={cx(action, 'bg-[#101115] text-white hover:bg-[#2a2c33]')}>Done</button>
            </footer>
          </div>
        </div>
      )}
    </main>
  );
};
