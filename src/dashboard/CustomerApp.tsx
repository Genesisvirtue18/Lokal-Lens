"use client";

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Heart, LayoutDashboard, LogOut, MapPin, MessageSquare, Phone, Search, Settings, Star, Store, Trash2 } from 'lucide-react';
import { Logo, cx } from '@/components/ds';
import { useConfirm } from '@/components/ConfirmProvider';
import { optimizedImage } from '@/lib/images';
import { logout, request } from './api';
import { OwnerAccountTab, OwnerUser } from './components/OwnerAccountTab';
import { CHART, Donut } from './components/charts';

type Tab = 'overview' | 'saved' | 'reviews' | 'inquiries' | 'account';
type SavedBusiness = { _id: string; name: string; slug?: string; category?: { name?: string }; address?: { city?: string; locality?: string }; images?: string[]; logo?: string; averageRating?: number; reviewCount?: number; verificationStatus?: string; phone?: string };
type MyReview = { id: string; businessId: string; businessName: string; slug?: string; live: boolean; area: string; rating: number; comment: string; createdAt?: string; reply: { text: string; createdAt?: string } | null };
type MyInquiry = { id: string; service: string; message: string; status: 'new' | 'contacted' | 'converted'; withdrawn?: boolean; replies?: { text: string; createdAt?: string }[]; createdAt?: string; business: { id: string; name: string; slug?: string; phone?: string; city?: string; live: boolean } | null };
type InquiryState = 'new' | 'contacted' | 'converted' | 'withdrawn';

const SAVED_KEY = 'lokal-lens-saved-businesses';
const TABS: { id: Tab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'saved', label: 'Saved', icon: Heart },
  { id: 'reviews', label: 'My reviews', icon: Star },
  { id: 'inquiries', label: 'My inquiries', icon: MessageSquare },
  { id: 'account', label: 'Account', icon: Settings },
];
const SUBTITLE: Record<Tab, string> = {
  overview: '', saved: 'Businesses you kept for later, on every device you sign in from.', reviews: 'What you told others about the businesses you used.',
  inquiries: 'Follow every message you sent and see how each business answered.', account: '',
};
// How an inquiry looks to the customer.
const LOOK: Record<InquiryState, { label: string; dot: string; pill: string }> = {
  new: { label: 'Sent', dot: CHART.amber, pill: 'border-[#f0dcae] bg-[#fbf0d9] text-[#8a5a00]' },
  contacted: { label: 'Business responded', dot: CHART.blue, pill: 'border-[#c9d4f0] bg-[#e6ebf7] text-[#002fa7]' },
  converted: { label: 'Completed', dot: CHART.green, pill: 'border-[#c5e3c1] bg-[#e7f4e5] text-[#2b7a26]' },
  withdrawn: { label: 'Withdrawn', dot: '#9a9ba3', pill: 'border-[#dcdbd5] bg-[#f1f1ee] text-[#6e7079]' },
};
const stateOf = (item: MyInquiry): InquiryState => (item.withdrawn ? 'withdrawn' : item.status);
const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'; };
const when = (value?: string) => { try { return new Date(value || '').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
const listingHref = (slug?: string) => slug ? `/directory/${slug}` : '/directory';
const Stars = ({ value, size = 14 }: { value: number; size?: number }) => <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= value ? 'fill-[#f2a93b] text-[#f2a93b]' : 'text-[#d3d2cb]'} aria-hidden="true" />)}</span>;
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';

const primaryLink = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[#002fa7] px-3.5 font-display text-[13px] font-medium text-white transition-colors hover:bg-[#00248a]';
const outlineBtn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#dcdbd5] bg-white px-3 font-display text-[13px] font-medium transition-colors hover:border-[#101115]';

function Card({ title, note, action, children, className = '' }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4', className)}>
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">{title}</h2>{note && <p className="text-[12px] leading-4 text-[#6e7079]">{note}</p>}</div>{action}</div>
      {children}
    </section>
  );
}

function Empty({ icon: Icon, title, text, action }: { icon: React.ComponentType<{ size?: number }>; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-2 rounded-[16px] border border-dashed border-[#bdbcb5] bg-white px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Icon size={22} /></span>
      <h2 className="text-[16px] font-semibold leading-6">{title}</h2>
      <p className="text-[13px] leading-5 text-[#6e7079]">{text}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

function Pager({ page, pageCount, total, per, onPage }: { page: number; pageCount: number; total: number; per: number; onPage: (page: number) => void }) {
  if (total <= per) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3">
      <p className="text-[12px] text-[#6e7079]">{(page - 1) * per + 1}–{Math.min(page * per, total)} of {total}</p>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page === 1} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} aria-hidden="true" /></button>
        <span className="px-2 text-[13px] font-medium">Page {page} of {pageCount}</span>
        <button type="button" onClick={() => onPage(page + 1)} disabled={page === pageCount} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] bg-white hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} aria-hidden="true" /></button>
      </div>
    </nav>
  );
}

const Thumb = ({ src, size = 40 }: { src?: string; size?: number }) => (
  <span className="relative shrink-0 overflow-hidden rounded-[8px] bg-[#f1f1ee]" style={{ width: size, height: size }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {src ? <img src={optimizedImage(src, size * 3)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[#6e7079]"><Store size={Math.round(size / 2.2)} aria-hidden="true" /></span>}
  </span>
);

function SavedCard({ business, onRemove }: { business: SavedBusiness; onRemove: () => void }) {
  const photo = business.images?.[0] || business.logo;
  const place = [business.address?.locality, business.address?.city].filter(Boolean).join(', ');
  return (
    <article className="flex flex-col overflow-hidden rounded-[14px] border border-[#dcdbd5] bg-white transition-shadow hover:shadow-[0_6px_18px_rgba(16,17,21,.08)]">
      <Link href={listingHref(business.slug)} className="relative block aspect-[16/10] overflow-hidden bg-[#e4e3de]" tabIndex={-1} aria-hidden="true">
        {photo ? (
          <>
            {/* The whole photo is shown; a soft blurred copy fills the space around it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={optimizedImage(photo, 200)} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={optimizedImage(photo, 560)} alt="" loading="lazy" className="relative h-full w-full object-contain" />
          </>
        ) : <span className="absolute inset-0 grid place-items-center text-[#6e7079]"><Store size={26} aria-hidden="true" /></span>}
        {business.verificationStatus === 'verified' && <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#2b7a26] shadow-sm">Verified</span>}
      </Link>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <Link href={listingHref(business.slug)} className="line-clamp-2 font-display text-[14px] font-semibold leading-5 hover:text-[#002fa7]" title={business.name}>{business.name}</Link>
        <p className="truncate text-[12px] leading-4 text-[#6e7079]">{[business.category?.name, place].filter(Boolean).join(' · ')}</p>
        {business.reviewCount ? <p className="flex items-center gap-1 text-[12px] text-[#4a4c55]"><Star size={12} className="fill-[#f2a93b] text-[#f2a93b]" aria-hidden="true" /><span className="font-semibold">{Number(business.averageRating || 0).toFixed(1)}</span><span className="text-[#6e7079]">({business.reviewCount})</span></p> : null}
        <div className="mt-auto flex gap-1.5 pt-2">
          {business.phone && <a href={`tel:${business.phone}`} aria-label={`Call ${business.name}`} title="Call" className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#002fa7] font-display text-[12px] font-medium text-white hover:bg-[#00248a]"><Phone size={13} aria-hidden="true" />Call</a>}
          <Link href={listingHref(business.slug)} className="inline-flex h-8 flex-1 items-center justify-center rounded-[8px] border border-[#dcdbd5] font-display text-[12px] font-medium hover:border-[#101115]">View</Link>
          <button type="button" onClick={onRemove} aria-label={`Remove ${business.name} from saved`} title="Remove from saved" className="inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-[8px] border border-[#f1c9c4] px-2.5 font-display text-[12px] font-medium text-[#b42318] hover:bg-[#fff6f5]"><Trash2 size={13} aria-hidden="true" />Remove</button>
        </div>
      </div>
    </article>
  );
}

export default function CustomerApp() {
  const router = useRouter();
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>('overview');
  const [user, setUser] = useState<OwnerUser | null>(null);
  const [saved, setSaved] = useState<SavedBusiness[]>([]);
  const [reviews, setReviews] = useState<MyReview[]>([]);
  const [inquiries, setInquiries] = useState<MyInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');
  const [savedSearch, setSavedSearch] = useState('');
  const [inquiryFilter, setInquiryFilter] = useState<'all' | InquiryState>('all');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'replied'>('all');
  const [reviewStar, setReviewStar] = useState(0);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewSort, setReviewSort] = useState<'new' | 'high' | 'low' | 'name'>('new');
  const [page, setPage] = useState(1);

  const showToast = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3500); }, []);

  // Keep this device's heart icons in step with the account.
  const mirrorSaved = (items: SavedBusiness[]) => {
    try {
      const records = [...items].reverse().map((item) => ({ id: item._id, name: item.name, href: listingHref(item.slug), category: item.category?.name, area: item.address?.locality, city: item.address?.city, image: item.images?.[0] || item.logo, verified: item.verificationStatus === 'verified', phone: item.phone }));
      localStorage.setItem(SAVED_KEY, JSON.stringify(records));
      window.dispatchEvent(new Event('lokal-saved-businesses-change'));
    } catch { /* storage can be blocked */ }
  };

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const me = await request('/auth/me');
      if (['admin', 'super_admin'].includes(me.user?.role)) { window.location.replace('/admin'); return; }
      if (me.user?.role === 'business_owner') { window.location.replace('/business-owner'); return; }
      setUser(me.user || null);
      // Businesses saved on this device before signing in are added to the account once.
      try { const local = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]').map((item: { id?: string }) => item?.id).filter((id: unknown) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id as string)); if (local.length) await request('/users/me/saved/sync', { method: 'POST', body: JSON.stringify({ ids: local.slice(0, 60) }) }); } catch { /* sync is best-effort */ }
      const [s, r, i] = await Promise.all([request('/users/me/saved'), request('/users/me/reviews'), request('/users/me/inquiries')]);
      setSaved(s.items || []); setReviews(r.items || []); setInquiries(i.items || []);
      mirrorSaved(s.items || []);
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'Unable to load your account'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab') as Tab | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (wanted && TABS.some((item) => item.id === wanted)) setTab(wanted);
    void load();
  }, [load]);

  const choose = (next: Tab) => { setTab(next); setPage(1); window.scrollTo({ top: 0 }); };
  const doLogout = async () => { try { await logout(); } catch { /* local credentials are cleared anyway */ } router.replace('/login'); router.refresh(); };

  const removeSaved = async (business: SavedBusiness) => {
    const before = saved;
    const next = saved.filter((item) => item._id !== business._id);
    setSaved(next); mirrorSaved(next);
    try { await request(`/users/me/saved/${business._id}`, { method: 'DELETE' }); showToast(`Removed “${business.name}” from saved.`); }
    catch (error) { setSaved(before); mirrorSaved(before); showToast(error instanceof Error ? error.message : 'Unable to remove it'); }
  };

  const withdrawInquiry = async (item: MyInquiry) => {
    if (!(await confirm({ title: 'Withdraw this inquiry?', message: `${item.business?.name || 'The business'} will see that you withdrew it and can no longer reply.`, confirmLabel: 'Withdraw', tone: 'warning' }))) return;
    try { await request(`/users/me/inquiries/${item.id}`, { method: 'DELETE' }); setInquiries((items) => items.map((row) => row.id === item.id ? { ...row, withdrawn: true } : row)); showToast('Inquiry withdrawn.'); }
    catch (error) { showToast(error instanceof Error ? error.message : 'Unable to withdraw the inquiry'); }
  };

  const deleteReview = async (review: MyReview) => {
    if (!(await confirm({ title: 'Delete your review?', message: `Your ${review.rating}-star review of “${review.businessName}” will be removed. You can write a new one later.`, confirmLabel: 'Delete review', tone: 'danger' }))) return;
    try { await request(`/users/me/reviews/${review.businessId}`, { method: 'DELETE' }); setReviews((items) => items.filter((item) => item.id !== review.id)); showToast('Your review was deleted.'); }
    catch (error) { showToast(error instanceof Error ? error.message : 'Unable to delete the review'); }
  };

  const first = (user?.name || '').split(/\s+/)[0];
  const open = inquiries.filter((item) => !item.withdrawn);
  const answered = open.filter((item) => item.status !== 'new').length;
  const counts = useMemo(() => ({ all: inquiries.length, new: inquiries.filter((i) => stateOf(i) === 'new').length, contacted: inquiries.filter((i) => stateOf(i) === 'contacted').length, converted: inquiries.filter((i) => stateOf(i) === 'converted').length, withdrawn: inquiries.filter((i) => stateOf(i) === 'withdrawn').length }), [inquiries]);
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0;
  const linkClass = 'flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 font-display text-[13px] font-medium text-[#4a4c55] transition-colors hover:bg-[#f1f1ee] hover:text-[#101115]';

  const inquiryCard = (item: MyInquiry) => {
    const state = stateOf(item);
    return (
      <li key={item.id} className="flex flex-col gap-2.5 rounded-[14px] border border-[#dcdbd5] bg-white p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">{item.business ? <Link href={listingHref(item.business.slug)} className="font-display text-[14px] font-semibold leading-5 hover:text-[#002fa7]">{item.business.name}</Link> : <span className="font-display text-[14px] font-semibold">Business removed</span>}<p className="text-[12px] leading-4 text-[#6e7079]">{[item.service, item.business?.city, when(item.createdAt)].filter(Boolean).join(' · ')}</p></div>
          <span className={cx('inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-semibold', LOOK[state].pill)}><span className="h-2 w-2 rounded-full" style={{ background: LOOK[state].dot }} aria-hidden="true" />{LOOK[state].label}</span>
        </div>
        <p className="whitespace-pre-line rounded-[10px] bg-[#f7f7f4] px-3 py-2 text-[13px] leading-5">{item.message}</p>
        {(item.replies || []).map((reply, index) => <div key={index} className="rounded-[10px] border border-[#cfd9f3] bg-[#f3f6fd] px-3 py-2"><p className="text-[12px] font-medium text-[#002fa7]">Reply from {item.business?.name || 'the business'}{reply.createdAt ? ` · ${when(reply.createdAt)}` : ''}</p><p className="mt-0.5 whitespace-pre-line text-[13px] leading-5">{reply.text}</p></div>)}
        {(!item.withdrawn || (item.business?.live && item.business.phone)) && (
          <div className="flex flex-wrap items-center gap-2">
            {item.business?.live && item.business.phone && !item.withdrawn && <a href={`tel:${item.business.phone}`} title={`Call ${item.business.name}`} aria-label={`Call ${item.business.name}`} className={outlineBtn}><Phone size={14} aria-hidden="true" />Call</a>}
            {!item.withdrawn && <button type="button" onClick={() => void withdrawInquiry(item)} className="inline-flex h-9 items-center rounded-[10px] px-3 font-display text-[13px] font-medium text-[#b42318] hover:bg-[#fff6f5]">Withdraw</button>}
          </div>
        )}
      </li>
    );
  };

  const chip = (active: boolean, onClick: () => void, label: string, count: number, dot?: string) => (
    <button key={label} type="button" onClick={onClick} aria-pressed={active} className={cx('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-display text-[13px] font-medium', active ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] bg-white hover:border-[#101115]')}>{dot && <span className="h-2 w-2 rounded-full" style={{ background: dot }} aria-hidden="true" />}{label}<span className="tabular-nums text-[#6e7079]">{count}</span></button>
  );

  const body = () => {
    if (loading) return <div className="flex flex-col gap-3" aria-busy="true"><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((n) => <div key={n} className="skeleton h-[96px] rounded-[16px]" />)}</div><div className="skeleton h-[220px] rounded-[16px]" /></div>;
    if (loadError) return <div className="flex flex-col items-start gap-3"><p className="text-[14px] text-[#b42318]">{loadError}</p><button type="button" className={primaryLink} onClick={() => void load()}>Try again</button></div>;

    if (tab === 'saved') {
      const term = savedSearch.trim().toLowerCase();
      const list = saved.filter((business) => !term || [business.name, business.category?.name, business.address?.city, business.address?.locality].filter(Boolean).join(' ').toLowerCase().includes(term));
      const per = 9; const pageCount = Math.max(1, Math.ceil(list.length / per)); const current = Math.min(page, pageCount);
      return saved.length === 0
        ? <Empty icon={Heart} title="Nothing saved yet" text="Tap the heart on any business to keep it here, on every device you sign in from." action={<Link href="/directory" className={primaryLink}>Explore businesses</Link>} />
        : (
          <div className="flex flex-col gap-3">
            <label className="flex h-9 items-center gap-2 rounded-[10px] border border-[#dcdbd5] bg-white px-3 focus-within:border-[#002fa7] sm:w-80"><Search size={15} className="shrink-0 text-[#6e7079]" aria-hidden="true" /><input value={savedSearch} onChange={(event) => { setSavedSearch(event.target.value); setPage(1); }} placeholder="Search your saved businesses" aria-label="Search saved businesses" className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#9a9ba3]" /></label>
            {list.length === 0 ? <p className="rounded-[14px] border border-dashed border-[#bdbcb5] bg-white px-4 py-8 text-center text-[13px] text-[#6e7079]">No saved business matches “{savedSearch}”.</p> : <div className="dash-stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.slice((current - 1) * per, current * per).map((business) => <SavedCard key={business._id} business={business} onRemove={() => void removeSaved(business)} />)}</div>}
            <Pager page={current} pageCount={pageCount} total={list.length} per={per} onPage={setPage} />
          </div>
        );
    }

    if (tab === 'reviews') {
      const term = reviewSearch.trim().toLowerCase();
      const stamp = (review: MyReview) => new Date(review.createdAt || 0).getTime();
      const list = reviews
        .filter((review) => (!reviewStar || Math.round(review.rating) === reviewStar) && (reviewFilter === 'all' || Boolean(review.reply)) && (!term || `${review.businessName} ${review.comment || ''}`.toLowerCase().includes(term)))
        .sort((a, b) => (reviewSort === 'high' ? b.rating - a.rating || stamp(b) - stamp(a) : reviewSort === 'low' ? a.rating - b.rating || stamp(b) - stamp(a) : reviewSort === 'name' ? a.businessName.localeCompare(b.businessName) : stamp(b) - stamp(a)));
      const per = 6; const pageCount = Math.max(1, Math.ceil(list.length / per)); const current = Math.min(page, pageCount);
      const starRows = [5, 4, 3, 2, 1].map((n) => ({ star: n, value: reviews.filter((review) => Math.round(review.rating) === n).length, colour: n === 5 ? CHART.green : n === 4 ? CHART.lime : n === 3 ? CHART.amber : n === 2 ? '#f08a4b' : CHART.coral }));
      const repliedCount = reviews.filter((review) => review.reply).length;
      const rated = [...reviews].sort((a, b) => b.rating - a.rating || stamp(b) - stamp(a)).slice(0, 6);
      const pickStar = (n: number) => { setReviewStar((currentStar) => (currentStar === n ? 0 : n)); setPage(1); };
      const clearAll = () => { setReviewStar(0); setReviewFilter('all'); setReviewSearch(''); setPage(1); };
      const filtering = reviewStar > 0 || reviewFilter !== 'all' || Boolean(term);
      return reviews.length === 0
        ? <Empty icon={Star} title="You haven’t reviewed anyone yet" text="Reviews you write appear here. Your feedback helps other people choose and helps businesses improve." action={<Link href="/directory" className={primaryLink}>Find a business to review</Link>} />
        : (
          <div className="flex flex-col gap-3">
            <section className="dash-stagger grid gap-3 lg:grid-cols-3" aria-label="Review charts">
              <Card title="Ratings you gave" note="Tap a row to see only those reviews">
                <div className="flex items-center gap-3 rounded-[12px] bg-[#f7f7f4] px-3.5 py-2.5"><p className="text-[30px] font-semibold leading-9 tracking-[-0.02em] tabular-nums">{average.toFixed(1)}</p><div className="flex flex-col gap-0.5"><Stars value={Math.round(average)} size={15} /><p className="text-[12px] leading-4 text-[#6e7079]">average of {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</p></div></div>
                <ul className="flex flex-1 flex-col justify-between gap-1">
                  {starRows.map((row) => (
                    <li key={row.star}><button type="button" onClick={() => pickStar(row.star)} aria-pressed={reviewStar === row.star} title={reviewStar === row.star ? 'Show all stars again' : `Show only ${row.star} star reviews`} className={cx('grid w-full grid-cols-[28px_1fr_52px] items-center gap-3 rounded-[8px] px-2 py-1 text-left text-[13px] transition-colors hover:bg-[#f7f7f4]', reviewStar === row.star && 'bg-[#f3f6fd] ring-1 ring-[#002fa7]/30', reviewStar > 0 && reviewStar !== row.star && 'opacity-45')}>
                      <span className="text-[#4a4c55]">{row.star} ★</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-[#ecebe7]"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(row.value / reviews.length) * 100}%`, background: row.colour }} /></span>
                      <span className="text-right tabular-nums"><strong className="font-semibold">{row.value}</strong><span className="ml-1 text-[12px] text-[#6e7079]">{Math.round((row.value / reviews.length) * 100)}%</span></span>
                    </button></li>
                  ))}
                </ul>
              </Card>
              <Card title="Did businesses reply?" note="To the reviews you wrote">
                <div className="flex flex-1 flex-col justify-center"><Donut stacked slices={[{ label: 'Replied', value: repliedCount, colour: CHART.green }, { label: 'No reply yet', value: reviews.length - repliedCount, colour: CHART.amber }]} centreLabel="Reviews" emptyText="No reviews yet." /></div>
              </Card>
              <Card title="Businesses you rated" note="Best rated first. Tap one to see its review">
                <ul className="flex flex-1 flex-col justify-between gap-2">
                  {rated.map((review) => (
                    <li key={review.id}><button type="button" onClick={() => { setReviewSearch(review.businessName); setReviewStar(0); setReviewFilter('all'); setPage(1); }} className="flex w-full flex-col gap-1 rounded-[8px] px-2 py-1 text-left hover:bg-[#f7f7f4]">
                      <span className="flex items-center justify-between gap-2"><span className="truncate font-display text-[13px] font-semibold leading-4" title={review.businessName}>{review.businessName}</span><span className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-semibold tabular-nums">{review.rating}<Star size={11} className="fill-[#f2a93b] text-[#f2a93b]" aria-hidden="true" /></span></span>
                      <span className="h-2 overflow-hidden rounded-full bg-[#ecebe7]"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(review.rating / 5) * 100}%`, background: review.rating >= 5 ? CHART.green : review.rating >= 4 ? CHART.lime : review.rating >= 3 ? CHART.amber : CHART.coral }} /></span>
                    </button></li>
                  ))}
                </ul>
              </Card>
            </section>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by stars">
                <button type="button" onClick={() => { setReviewStar(0); setPage(1); }} aria-pressed={reviewStar === 0} className={cx('inline-flex h-8 items-center rounded-full border px-3 font-display text-[13px] font-medium', reviewStar === 0 ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] bg-white hover:border-[#101115]')}>All stars</button>
                {starRows.map((row) => <button key={row.star} type="button" onClick={() => pickStar(row.star)} aria-pressed={reviewStar === row.star} className={cx('inline-flex h-8 items-center gap-1 rounded-full border px-3 font-display text-[13px] font-medium', reviewStar === row.star ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] bg-white hover:border-[#101115]')}>{row.star}<Star size={12} className="fill-[#f2a93b] text-[#f2a93b]" aria-hidden="true" /><span className="tabular-nums text-[#6e7079]">{row.value}</span></button>)}
              </div>
              {chip(reviewFilter === 'replied', () => { setReviewFilter((currentFilter) => (currentFilter === 'replied' ? 'all' : 'replied')); setPage(1); }, 'Business replied', repliedCount, CHART.green)}
              <label className="ml-auto flex h-9 w-full items-center gap-2 rounded-[10px] border border-[#dcdbd5] bg-white px-3 focus-within:border-[#002fa7] sm:w-60"><Search size={15} className="shrink-0 text-[#6e7079]" aria-hidden="true" /><input value={reviewSearch} onChange={(event) => { setReviewSearch(event.target.value); setPage(1); }} placeholder="Search business or review" aria-label="Search your reviews" className="w-full bg-transparent text-[13px] outline-none placeholder:text-[#9a9ba3]" /></label>
              <select aria-label="Sort reviews" value={reviewSort} onChange={(event) => { setReviewSort(event.target.value as typeof reviewSort); setPage(1); }} className="h-9 rounded-[10px] border border-[#dcdbd5] bg-white px-2.5 text-[13px]"><option value="new">Newest first</option><option value="high">Highest rating</option><option value="low">Lowest rating</option><option value="name">Business A to Z</option></select>
            </div>
            {filtering && <p className="flex items-center justify-between gap-3 rounded-[10px] bg-[#e6ebf7] px-3 py-2 text-[12px] text-[#002fa7]"><span>Showing {list.length} of {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</span><button type="button" onClick={clearAll} className="font-display font-semibold hover:underline">Clear filters</button></p>}

            {list.length === 0 ? <p className="rounded-[14px] border border-dashed border-[#bdbcb5] bg-white px-4 py-8 text-center text-[13px] text-[#6e7079]">No review matches these filters.</p> : (
              <ul className="dash-stagger flex flex-col gap-2.5">{list.slice((current - 1) * per, current * per).map((review) => (
                <li key={review.id} className="flex flex-col gap-2.5 rounded-[14px] border border-[#dcdbd5] bg-white p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0"><Link href={listingHref(review.slug)} className="font-display text-[14px] font-semibold leading-5 hover:text-[#002fa7]">{review.businessName}</Link>{review.area && <p className="text-[12px] leading-4 text-[#6e7079]">{review.area}</p>}</div>
                    <div className="flex items-center gap-2"><Stars value={review.rating} /><span className="text-[12px] text-[#6e7079]">{when(review.createdAt)}</span></div>
                  </div>
                  {review.comment ? <p className="text-[13px] leading-5">{review.comment}</p> : <p className="text-[13px] italic text-[#6e7079]">Rating only, no comment.</p>}
                  {review.reply && <div className="rounded-[10px] bg-[#e7f4e5] px-3 py-2"><p className="text-[12px] font-medium text-[#2b7a26]">Reply from the business{review.reply.createdAt ? ` · ${when(review.reply.createdAt)}` : ''}</p><p className="mt-0.5 text-[13px] leading-5">{review.reply.text}</p></div>}
                  {!review.live && <p className="text-[12px] text-[#6e7079]">This listing is currently not public.</p>}
                  <div className="flex flex-wrap gap-2">
                    {review.live && <Link href={`${listingHref(review.slug)}#customer-reviews`} className={outlineBtn}>Edit review</Link>}
                    <button type="button" onClick={() => void deleteReview(review)} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 font-display text-[13px] font-medium text-[#b42318] hover:bg-[#fff6f5]"><Trash2 size={14} aria-hidden="true" />Delete review</button>
                  </div>
                </li>
              ))}</ul>
            )}
            <Pager page={current} pageCount={pageCount} total={list.length} per={per} onPage={setPage} />
          </div>
        );
    }

    if (tab === 'inquiries') {
      const list = inquiries.filter((item) => inquiryFilter === 'all' || stateOf(item) === inquiryFilter);
      const per = 6; const pageCount = Math.max(1, Math.ceil(list.length / per)); const current = Math.min(page, pageCount);
      return inquiries.length === 0
        ? <Empty icon={MessageSquare} title="No inquiries yet" text="When you send an inquiry to a business while signed in, you can follow it here. Inquiries sent before you signed in aren’t linked to your account." action={<Link href="/directory" className={primaryLink}>Explore businesses</Link>} />
        : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter inquiries">
              {chip(inquiryFilter === 'all', () => { setInquiryFilter('all'); setPage(1); }, 'All', counts.all)}
              {(['new', 'contacted', 'converted', 'withdrawn'] as const).map((state) => chip(inquiryFilter === state, () => { setInquiryFilter(state); setPage(1); }, LOOK[state].label, counts[state], LOOK[state].dot))}
            </div>
            {list.length === 0 ? <p className="rounded-[14px] border border-dashed border-[#bdbcb5] bg-white px-4 py-8 text-center text-[13px] text-[#6e7079]">No inquiries with this status.</p> : <ul className="dash-stagger flex flex-col gap-2.5">{list.slice((current - 1) * per, current * per).map(inquiryCard)}</ul>}
            <Pager page={current} pageCount={pageCount} total={list.length} per={per} onPage={setPage} />
          </div>
        );
    }

    // overview
    const tiles: { id: Tab; label: string; value: string; hint: string; icon: React.ComponentType<{ size?: number }>; colour: string }[] = [
      { id: 'saved', label: 'Saved businesses', value: String(saved.length), hint: 'Kept for later', icon: Heart, colour: CHART.coral },
      { id: 'inquiries', label: 'Inquiries sent', value: String(inquiries.length), hint: counts.new ? `${counts.new} waiting for an answer` : inquiries.length ? 'All answered' : 'Contact a business', icon: MessageSquare, colour: CHART.blue },
      { id: 'reviews', label: 'Reviews written', value: String(reviews.length), hint: reviews.some((r) => r.reply) ? `${reviews.filter((r) => r.reply).length} with a reply` : 'Helping others choose', icon: Star, colour: CHART.amber },
      { id: 'inquiries', label: 'Answer rate', value: open.length ? `${Math.round((answered / open.length) * 100)}%` : '–', hint: open.length ? `${answered} of ${open.length} answered` : 'No open inquiries', icon: LayoutDashboard, colour: CHART.green },
    ];
    const stars = [5, 4, 3, 2, 1].map((n) => ({ star: n, value: reviews.filter((review) => Math.round(review.rating) === n).length }));
    const starMax = Math.max(1, ...stars.map((row) => row.value));
    return (
      <div className="flex flex-col gap-3">
        <section className="dash-stagger grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Summary">
          {tiles.map(({ id, label, value, hint, icon: Icon, colour }) => (
            <button key={label} type="button" onClick={() => choose(id)} className="flex flex-col gap-1 rounded-[16px] border border-[#dcdbd5] bg-white p-3.5 text-left transition-colors hover:border-[#002fa7]">
              <span className="flex items-center justify-between gap-3"><span className="font-display text-[13px] font-medium leading-5 text-[#4a4c55]">{label}</span><span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px]" style={{ background: `${colour}1f`, color: colour }}><Icon size={16} /></span></span>
              <span className="text-[24px] font-semibold leading-8 tracking-[-0.02em] tabular-nums">{value}</span>
              <span className="text-[12px] leading-4 text-[#6e7079]">{hint}</span>
            </button>
          ))}
        </section>

        <section className="dash-stagger grid gap-3 lg:grid-cols-2" aria-label="Charts">
          <Card title="Your inquiries" note="How each one stands now">
            <div className="flex flex-1 flex-col justify-center"><Donut slices={(['new', 'contacted', 'converted', 'withdrawn'] as const).map((state) => ({ label: LOOK[state].label, value: counts[state], colour: LOOK[state].dot }))} centreLabel="Inquiries" emptyText="You have not sent any inquiry yet." /></div>
          </Card>
          <Card title="Ratings you gave" note={reviews.length ? `${average.toFixed(1)} on average from ${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}>
            <ul className="flex flex-1 flex-col justify-center gap-2">
              {stars.map((row) => (
                <li key={row.star} className="grid grid-cols-[30px_1fr_28px] items-center gap-3 text-[13px]"><span className="text-[#4a4c55]">{row.star} ★</span><span className="h-2.5 overflow-hidden rounded-full bg-[#ecebe7]"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${(row.value / starMax) * 100}%`, background: row.star === 5 ? CHART.green : row.star === 4 ? CHART.lime : row.star === 3 ? CHART.amber : row.star === 2 ? '#f08a4b' : CHART.coral }} /></span><span className="text-right font-semibold tabular-nums">{row.value}</span></li>
              ))}
            </ul>
          </Card>
        </section>

        <section className="dash-stagger grid items-start gap-3 lg:grid-cols-2" aria-label="Recent">
          <Card title="Recent inquiries" action={inquiries.length > 3 ? <button type="button" onClick={() => choose('inquiries')} className="text-[13px] font-medium text-[#002fa7] hover:underline">View all</button> : undefined}>
            {inquiries.length === 0
              ? <p className="rounded-[10px] bg-[#f7f7f4] px-4 py-6 text-center text-[13px] text-[#4a4c55]">You haven’t contacted any business yet. Find one and send an inquiry. It will show up here with its status.</p>
              : <ul className="flex flex-col divide-y divide-[#ecebe7]">{inquiries.slice(0, 4).map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"><span className="min-w-0"><span className="block truncate font-display text-[13px] font-semibold leading-4">{item.business?.name || 'Business removed'}</span><span className="block truncate text-[12px] leading-4 text-[#6e7079]">{[item.service, when(item.createdAt)].filter(Boolean).join(' · ')}</span></span><span className={cx('inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[11px] font-semibold', LOOK[stateOf(item)].pill)}><span className="h-1.5 w-1.5 rounded-full" style={{ background: LOOK[stateOf(item)].dot }} aria-hidden="true" />{LOOK[stateOf(item)].label}</span></li>)}</ul>}
          </Card>
          <Card title="Saved for later" action={saved.length > 4 ? <button type="button" onClick={() => choose('saved')} className="text-[13px] font-medium text-[#002fa7] hover:underline">View all</button> : undefined}>
            {saved.length === 0
              ? <p className="rounded-[10px] bg-[#f7f7f4] px-4 py-6 text-center text-[13px] text-[#4a4c55]">Tap the heart on any business to keep it here.</p>
              : <ul className="flex flex-col divide-y divide-[#ecebe7]">{saved.slice(0, 4).map((business) => <li key={business._id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"><Thumb src={business.images?.[0] || business.logo} /><span className="min-w-0 flex-1"><Link href={listingHref(business.slug)} className="block truncate font-display text-[13px] font-semibold leading-4 hover:text-[#002fa7]">{business.name}</Link><span className="block truncate text-[12px] leading-4 text-[#6e7079]">{[business.category?.name, business.address?.city].filter(Boolean).join(' · ')}</span></span>{business.phone && <a href={`tel:${business.phone}`} aria-label={`Call ${business.name}`} title="Call" className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#002fa7] text-white hover:bg-[#00248a]"><Phone size={14} aria-hidden="true" /></a>}</li>)}</ul>}
          </Card>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-[#e6ebf7] px-4 py-3.5">
          <div><h2 className="text-[15px] font-semibold leading-5">Run a business?</h2><p className="text-[13px] leading-5 text-[#4a4c55]">List it for free and get inquiries from local customers.</p></div>
          <Link href="/register?next=/add-business" className={primaryLink}>List your business</Link>
        </section>
      </div>
    );
  };

  const title = TABS.find((item) => item.id === tab)?.label || '';
  return (
    <div className="min-h-screen bg-[#f1f1ee] text-[#101115]">
      {toast && <div role="status" className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-xl bg-[#101115] px-4 py-2.5 text-[14px] font-medium text-white shadow-xl">{toast}</div>}
      <div className="flex min-h-screen w-full">
        <aside className="sticky top-0 hidden h-dvh w-[208px] shrink-0 flex-col border-r border-[#dcdbd5] bg-white lg:flex" aria-label="Account navigation">
          <div className="flex h-12 shrink-0 items-center border-b border-[#dcdbd5] px-4"><Link href="/" aria-label="Lokal Lens home"><Logo /></Link></div>
          <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 py-2">
            <p className="px-2.5 pb-1 pt-2 font-eyebrow text-[#6e7079]">My account</p>
            {TABS.map(({ id, label, icon: Icon }) => {
              const badge = id === 'saved' ? saved.length : id === 'inquiries' ? counts.new : 0;
              return (
                <button key={id} type="button" onClick={() => choose(id)} aria-current={tab === id ? 'page' : undefined} className={cx('flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 text-left font-display text-[13px] font-medium transition-colors', tab === id ? 'bg-[#e6ebf7] text-[#002fa7]' : 'text-[#4a4c55] hover:bg-[#f1f1ee] hover:text-[#101115]')}>
                  <Icon size={17} /><span className="flex-1">{label}</span>
                  {badge > 0 && <span title={id === 'inquiries' ? `${badge} waiting for an answer` : `${badge} saved`} className={cx('grid h-[18px] min-w-[18px] place-items-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums', id === 'inquiries' ? 'bg-[#f2a93b] text-[#3d2a00]' : 'bg-[#e4e3de] text-[#4a4c55]')}>{badge > 99 ? '99+' : badge}</span>}
                </button>
              );
            })}
            <p className="px-2.5 pb-1 pt-4 font-eyebrow text-[#6e7079]">Discover</p>
            <Link href="/directory" className={linkClass}><Search size={17} />Browse directory</Link>
            <Link href="/offers" className={linkClass}><MapPin size={17} />Offers near you</Link>
          </nav>
          <div className="shrink-0 border-t border-[#dcdbd5] p-2.5">
            <button type="button" onClick={() => void doLogout()} className="flex h-9 w-full items-center justify-center gap-2 rounded-[8px] border border-[#f1c9c4] bg-[#fff6f5] font-display text-[13px] font-semibold text-[#b42318] transition-colors hover:bg-[#fde8e5]"><LogOut size={16} />Log out</button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 pb-24 lg:pb-0">
          <header className="sticky top-0 z-40 hidden h-12 items-center justify-between border-b border-[#dcdbd5] bg-white/95 px-6 backdrop-blur lg:flex">
            <p className="font-display text-[14px] font-medium text-[#4a4c55]">{title}</p>
            <button type="button" onClick={() => choose('account')} className="flex h-9 items-center gap-2 rounded-full py-0.5 pl-0.5 pr-3 hover:bg-[#f1f1ee]" title="Account settings">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#002fa7] font-display text-[12px] font-semibold text-white">{initials(user?.name)}</span>
              <span className="hidden max-w-[170px] text-left md:block"><span className="block truncate font-display text-[13px] font-semibold leading-4">{user?.name || 'Your account'}</span><span className="block truncate text-[11px] leading-3 text-[#6e7079]">{user?.email}</span></span>
            </button>
          </header>
          <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-[#dcdbd5] bg-[#f1f1ee]/95 px-4 backdrop-blur md:px-8 lg:hidden">
            <Link href="/" aria-label="Lokal Lens home"><Logo /></Link>
            <div className="ml-auto flex items-center gap-2">
              <Link href="/" className="hidden h-9 items-center px-3 font-display text-[13px] font-medium hover:text-[#002fa7] sm:inline-flex">View site</Link>
              <button type="button" onClick={() => void doLogout()} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 font-display text-[13px] font-medium text-[#4a4c55] hover:bg-white"><LogOut size={16} aria-hidden="true" />Log out</button>
            </div>
          </header>

          {tab === 'account' && !loading && !loadError
            ? <OwnerAccountTab user={user} onUserChange={setUser} onLogout={doLogout} showToast={showToast} />
            : (
              <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-4 pb-8 pt-6 md:px-8 lg:pt-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="truncate text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[22px]">{tab === 'overview' ? `${greeting()}${first ? `, ${first}` : ''} 👋` : title}</h1>
                    <p className="text-[13px] leading-5 text-[#6e7079]">{tab === 'overview' ? 'Here is what you saved, asked and reviewed.' : SUBTITLE[tab]}</p>
                  </div>
                  <Link href="/directory" className={primaryLink}><Search size={15} aria-hidden="true" />Browse businesses</Link>
                </div>
                {body()}
              </div>
            )}
        </div>
      </div>

      <nav aria-label="Account sections" className="fixed bottom-0 left-0 z-50 grid w-full grid-cols-5 border-t border-[#dcdbd5] bg-white px-1 pb-[max(4px,env(safe-area-inset-bottom))] pt-1 shadow-md lg:hidden">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => choose(id)} aria-current={tab === id ? 'page' : undefined} className={cx('flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[10px] text-[11px] font-medium leading-4', tab === id ? 'bg-[#e8edfb] text-[#002fa7]' : 'text-[#4a4c55]')}><Icon size={20} />{label === 'My reviews' ? 'Reviews' : label === 'My inquiries' ? 'Inquiries' : label}</button>
        ))}
      </nav>
    </div>
  );
}
