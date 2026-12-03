import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { BadgeCheck, Check, ChevronLeft, ChevronRight, ExternalLink, Eye, MessageSquare, Pause, Pencil, Play, Plus, Star, Store, Trash2 } from 'lucide-react';
import { Badge, Button, cx } from '@/components/ds';
import { CHART, Donut } from './charts';
import { loadMyClaims, MyClaim, request, saveSession } from '../api';
import { completenessPercent, completenessSections, CompletenessInput } from '../completeness';
import { BusinessListing, Lead, Review } from '../types';
import { ShareListing } from './ShareListing';
import { IncomingClaims } from './IncomingClaims';
import { OwnerInsights } from './OwnerInsights';
import { ListingPicker } from './ListingPicker';

const LISTINGS_PER_PAGE = 5;
const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'; };

interface OwnerDashboardProps {
  userName?: string;
  showToast?: (message: string) => void;
  businesses: BusinessListing[];
  leads: Lead[];
  reviews: Review[];
  onOpenPublicProfile: (business: BusinessListing) => void;
  onOpenCompleteProfile: (business: BusinessListing) => void;
  onEditAtStep?: (business: BusinessListing, step: number) => void;
  onToggleVisibility?: (business: BusinessListing) => void;
  onDeleteBusiness?: (business: BusinessListing) => Promise<void> | void;
  onAddBusiness: () => void;
  onSelectLead: (lead: Lead) => void;
  onOpenReplyReview: (review: Review) => void;
  onViewAllLeads: () => void;
}

const businessImage = (business: BusinessListing) => business.images?.[0] || business.logo || '';

export const inputFromListing = (business: BusinessListing): CompletenessInput => ({
  name: business.name, category: business.category, description: business.description, phone: business.phone, email: business.email,
  addressLine1: business.address?.addressLine1, city: business.address?.city, state: business.address?.state, postalCode: business.address?.postalCode,
  services: business.services?.length || 0, openDays: (business.workingHours || []).filter((entry) => !entry.isClosed).length,
  photos: (business.images?.length || 0) + (business.logo && !business.images?.includes(business.logo) ? 1 : 0),
  website: business.website, verified: Boolean(business.verified) || (business.kycDocuments?.length || 0) > 0 || Boolean(business.gstNumber),
});

function Stat({ icon: Icon, label, value, note, tone }: { icon: React.ComponentType<{ size?: number; className?: string }>; label: string; value: React.ReactNode; note?: string; tone?: 'alert' }) {
  return (
    <div className="flex flex-col gap-1 rounded-[16px] border border-[#dcdbd5] bg-white p-3.5">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-[13px] font-medium leading-5 text-[#4a4c55]">{label}</p>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#e6ebf7] text-[#002fa7]"><Icon size={16} /></span>
      </div>
      <p className="text-[22px] font-semibold leading-7 tracking-[-0.02em] tabular-nums">{value}</p>
      {note ? <p className={cx('text-[12px] leading-4', tone === 'alert' ? 'font-medium text-[#002fa7]' : 'text-[#6e7079]')}>{note}</p> : null}
    </div>
  );
}

function Step({ done, label, children }: { done: boolean; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[12px] font-semibold', done ? 'border-[#2b7a26] bg-[#2b7a26] text-white' : 'border-[#bdbcb5] text-[#6e7079]')}>{done ? <Check size={12} aria-hidden="true" /> : null}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2"><p className={cx('text-[14px] leading-5', done && 'text-[#4a4c55]')}>{label}</p>{children}</div>
    </div>
  );
}

// Confirms the owner controls the email address with a one-time code.
function EmailVerification() {
  const [verified, setVerified] = useState<boolean | null>(null);
  const [step, setStep] = useState<'idle' | 'code'>('idle');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    request('/auth/me').then((data) => { setVerified(Boolean(data.user?.emailVerified)); setEmail(data.user?.email || ''); }).catch(() => setVerified(false));
  }, []);

  async function send() {
    setBusy(true); setError(''); setMessage('');
    try {
      const data = await request('/auth/otp/request', { method: 'POST', body: JSON.stringify({ email }) });
      setStep('code'); setCode(data.devCode || '');
      setMessage(data.devCode ? `Test mode: the email could not be sent (or isn’t set up), so your code is ${data.devCode}.` : `We sent a 6-digit code to ${email}.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to send the code.'); }
    finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true); setError('');
    try {
      const data = await request('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ email, code }) });
      saveSession(data.accessToken);
      setVerified(true); setStep('idle'); setMessage('Email confirmed.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'That code is not right.'); }
    finally { setBusy(false); }
  }

  return (
    <Step done={Boolean(verified)} label="Confirm your email with a one-time code">
      {!verified && step === 'idle' && <div><Button type="secondary" size="s" onClick={send} disabled={busy || verified === null}>{busy ? 'Sending…' : `Send code to ${email || 'my email'}`}</Button></div>}
      {step === 'code' && (
        <div className="flex max-w-[320px] flex-col gap-2">
          <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" aria-label="6-digit code" className="h-12 w-full rounded-[10px] border border-[#bdbcb5] px-3.5 text-center font-mono text-[20px] tracking-[0.3em] outline-none focus:border-2 focus:border-[#002fa7]" />
          <Button type="primary" size="s" onClick={verify} disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify'}</Button>
        </div>
      )}
      {message && <p role="status" className="text-[14px] leading-5 text-[#2b7a26]">{message}</p>}
      {error && <p role="alert" className="text-[14px] leading-5 text-[#b42318]">{error}</p>}
    </Step>
  );
}

const leadTone: Record<Lead['status'], string> = { New: 'bg-[#e6ebf7] text-[#002fa7]', Contacted: 'bg-[#fbf0d9] text-[#8a5a00]', Converted: 'bg-[#e7f4e5] text-[#2b7a26]' };

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({ userName, businesses, leads, reviews, onOpenPublicProfile, onOpenCompleteProfile, onEditAtStep, onToggleVisibility, onDeleteBusiness, onAddBusiness, onSelectLead, onViewAllLeads, showToast }) => {
  const firstName = (userName || '').trim().split(/\s+/)[0] || '';
  const [claims, setClaims] = useState<MyClaim[]>([]);
  useEffect(() => { let live = true; loadMyClaims().then((items) => { if (live) setClaims(items); }).catch(() => {}); return () => { live = false; }; }, []);
  const [toDelete, setToDelete] = useState<BusinessListing | null>(null);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  // "scope": which listing the numbers and charts are about. Empty = all of the owner's listings together.
  const [scope, setScope] = useState('');
  const scoped = businesses.find((business) => business.id === scope);
  const featured = scoped || businesses.find((business) => business.id === selectedId) || businesses[0];
  const scopedBusinesses = scoped ? [scoped] : businesses;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(businesses.length / LISTINGS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = businesses.slice((currentPage - 1) * LISTINGS_PER_PAGE, currentPage * LISTINGS_PER_PAGE);
  const scopedLeads = scoped ? leads.filter((lead) => lead.businessId === scoped.id) : leads;
  const scopedReviews = scoped ? reviews.filter((review) => review.businessId === scoped.id) : reviews;
  const scopeName = scoped ? scoped.name : businesses.length > 1 ? `All ${businesses.length} listings` : (businesses[0]?.name || '');
  const sections = featured ? completenessSections(inputFromListing(featured)) : [];
  const percent = completenessPercent(sections);
  const doneCount = sections.filter((section) => section.done).length;
  const kycRejected = Boolean(featured) && featured.kycStatus === 'rejected' && !featured.verified;
  const todo = sections.filter((section) => !section.done && section.id !== 'verified');
  const liveCount = scopedBusinesses.filter((business) => business.status === 'Active').length;
  const pendingCount = scopedBusinesses.filter((business) => business.status === 'Pending').length;
  const newLeads = scopedLeads.filter((lead) => lead.status === 'New' && !lead.withdrawn).length;
  const totalViews = scopedBusinesses.reduce((sum, business) => sum + (business.views || 0), 0);
  const ratings = scopedReviews.map((review) => review.rating).filter(Boolean);
  const average = ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0;

  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 px-4 pb-24 pt-6 md:px-8 lg:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[22px]">{greeting()}{firstName ? `, ${firstName}` : ''} 👋</h1>
          <p className="text-[13px] leading-5 text-[#6e7079]">{newLeads ? `You have ${newLeads} new ${newLeads === 1 ? 'inquiry' : 'inquiries'} waiting. Here is how your business is doing.` : 'Here is how your business is doing today.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {businesses.length > 1 && <ListingPicker businesses={businesses} value={scope} onChange={setScope} allLabel={`All listings (${businesses.length})`} label="Show numbers for" />}
          {leads.length > 0 && <button type="button" onClick={onViewAllLeads} title="Inquiries" className="relative inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#dcdbd5] bg-white px-3 font-display text-[13px] font-medium hover:border-[#101115]"><MessageSquare size={16} aria-hidden="true" />Inquiries{newLeads > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-[#002fa7] px-1 text-[10px] font-semibold text-white">{newLeads}</span>}</button>}
          <button type="button" onClick={onAddBusiness} title="Add another business" className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#002fa7] px-3 font-display text-[13px] font-medium text-white hover:bg-[#00268a]"><Plus size={16} aria-hidden="true" />Add business</button>
        </div>
      </div>

      {showToast && <IncomingClaims showToast={showToast} />}

      {businesses.length > 0 && (
        <section aria-label="Summary" className="dash-stagger grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat icon={Eye} label="Profile views" value={totalViews.toLocaleString('en-IN')} note={scoped ? 'This listing' : 'Across all listings'} />
          <Stat icon={MessageSquare} label="Inquiries" value={scopedLeads.length} note={newLeads ? `${newLeads} new to reply to` : 'No new inquiries'} tone={newLeads ? 'alert' : undefined} />
          <Stat icon={Star} label="Average rating" value={average ? average.toFixed(1) : '–'} note={ratings.length ? `From ${ratings.length} review${ratings.length === 1 ? '' : 's'}` : 'No reviews yet'} />
          <Stat icon={Store} label={scopedBusinesses.length === 1 ? 'Listing' : 'Listings'} value={scopedBusinesses.length} note={[liveCount && `${liveCount} live`, pendingCount && `${pendingCount} in review`].filter(Boolean).join(' · ') || 'None live yet'} />
        </section>
      )}

      {featured && <OwnerInsights leads={scopedLeads} reviews={scopedReviews} businesses={businesses} scopeId={scoped?.id || ''} scopeName={scopeName} profilePercent={percent} />}

      <div className="dash-stagger grid items-stretch gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4" aria-label="Your business listings">
        <div className="flex items-center justify-between gap-3">
          <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Your listings</h2><p className="text-[12px] leading-4 text-[#6e7079]">{businesses.length} {businesses.length === 1 ? 'business' : 'businesses'}{liveCount ? ` · ${liveCount} live` : ''}</p></div>
        </div>
        {businesses.length ? (
          <>
          <ul className="flex flex-col">
            {pageItems.map((business) => {
              const image = businessImage(business);
              const pending = business.status === 'Pending';
              const live = business.status === 'Active';
              const paused = business.status === 'Paused';
              const strength = completenessPercent(completenessSections(inputFromListing(business)));
              const icon = 'grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-[#4a4c55] hover:bg-[#f1f1ee] hover:text-[#101115]';
              return (
                <li key={business.id} className="flex flex-col gap-2 border-t border-[#ecebe7] py-2.5 first:border-0">
                  <div className="flex items-center gap-3">
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-[8px] bg-[#f1f1ee]">
                      {image ? <Image src={image} alt="" unoptimized fill sizes="40px" className="object-cover" /> : <div className="grid h-full place-items-center text-[#6e7079]"><Store size={18} aria-hidden="true" /></div>}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <h3 className="truncate text-[14px] font-semibold leading-5">{business.name}</h3>
                        {live ? <Badge tone="live">Live</Badge> : paused ? <Badge tone="pending">Paused</Badge> : pending ? <Badge tone="pending">In review</Badge> : business.status === 'Rejected' ? <Badge tone="closed">Needs changes</Badge> : <Badge tone="closed">{business.status}</Badge>}
                      </div>
                      <p className="truncate text-[12px] leading-4 text-[#6e7079]">{[business.category, business.location].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="hidden w-[64px] shrink-0 flex-col gap-1 sm:flex" title={`Profile ${strength}% complete`}>
                      <span className="text-right text-[12px] font-semibold leading-4 tabular-nums">{strength}%</span>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#e4e3de]"><div className={cx('h-full rounded-full', strength === 100 ? 'bg-[#3aa655]' : strength >= 60 ? 'bg-[#9ccc3d]' : 'bg-[#f2a93b]')} style={{ width: `${strength}%` }} /></div>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <button type="button" onClick={() => onOpenCompleteProfile(business)} aria-label={`Edit ${business.name}`} title="Edit" className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#e6ebf7] text-[#002fa7] hover:bg-[#d6def2]"><Pencil size={15} aria-hidden="true" /></button>
                      <button type="button" onClick={() => onOpenPublicProfile(business)} aria-label={live ? `View ${business.name} as customer` : `Preview ${business.name}`} title={live ? 'View as customer' : 'Preview'} className={icon}><ExternalLink size={15} aria-hidden="true" /></button>
                      {(live || paused) && onToggleVisibility && <button type="button" onClick={() => onToggleVisibility(business)} aria-label={live ? `Pause ${business.name}` : `Resume ${business.name}`} title={live ? 'Pause' : 'Resume'} className={icon}>{live ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}</button>}
                      {onDeleteBusiness && <button type="button" onClick={() => { setTyped(''); setToDelete(business); }} aria-label={`Delete ${business.name}`} title="Delete" className="grid h-8 w-8 place-items-center rounded-[8px] text-[#6e7079] hover:bg-[#fdecea] hover:text-[#b42318]"><Trash2 size={15} aria-hidden="true" /></button>}
                    </div>
                  </div>
                  {business.status === 'Rejected' && <p role="status" className="rounded-[8px] bg-[#fdecea] px-3 py-1.5 text-[12px] leading-4 text-[#8c1d13]"><span className="font-semibold">Our team asked for changes{business.rejectionReason ? ':' : '.'}</span>{business.rejectionReason ? ` ${business.rejectionReason}` : ''} Fix it and save. It goes back to review automatically.</p>}
                  {business.changes?.status === 'pending' && <p role="status" className="rounded-[8px] bg-[#fbf0d9] px-3 py-1.5 text-[12px] leading-4 text-[#5c3d00]"><span className="font-semibold">Your changes are waiting for approval</span> ({business.changes.fields.join(', ')}). Customers still see the current details until our team approves them.</p>}
                  {business.changes?.status === 'rejected' && <p role="status" className="rounded-[8px] bg-[#fdecea] px-3 py-1.5 text-[12px] leading-4 text-[#8c1d13]"><span className="font-semibold">Our team did not approve your changes</span> ({business.changes.fields.join(', ')}){business.changes.reason ? `: ${business.changes.reason}` : '.'} Press Edit, fix it and save to send it again.</p>}
                </li>
              );
            })}
          </ul>
          {businesses.length > LISTINGS_PER_PAGE && (
            <nav aria-label="Listings pages" className="flex items-center justify-between gap-3 border-t border-[#ecebe7] pt-3">
              <p className="text-[12px] text-[#6e7079]">{(currentPage - 1) * LISTINGS_PER_PAGE + 1}–{Math.min(currentPage * LISTINGS_PER_PAGE, businesses.length)} of {businesses.length}</p>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#dcdbd5]"><ChevronLeft size={16} aria-hidden="true" /></button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).filter((number) => pageCount <= 7 || number === 1 || number === pageCount || Math.abs(number - currentPage) <= 1).map((number, position, all) => (
                  <React.Fragment key={number}>
                    {position > 0 && number - all[position - 1] > 1 && <span className="px-1 text-[12px] text-[#6e7079]">…</span>}
                    <button type="button" onClick={() => setPage(number)} aria-current={number === currentPage ? 'page' : undefined} className={cx('h-8 min-w-8 rounded-[8px] px-2 font-display text-[13px] font-medium', number === currentPage ? 'bg-[#002fa7] text-white' : 'border border-[#dcdbd5] hover:border-[#101115]')}>{number}</button>
                  </React.Fragment>
                ))}
                <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[8px] border border-[#dcdbd5] hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#dcdbd5]"><ChevronRight size={16} aria-hidden="true" /></button>
              </div>
            </nav>
          )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-[12px] border border-dashed border-[#bdbcb5] p-8 text-center"><p className="text-[14px] text-[#4a4c55]">No business listings yet. Add a business to get started.</p><Button type="primary" onClick={onAddBusiness}>Add your business</Button></div>
        )}
      </section>
      {featured && <ShareListing business={featured} className="flex-1 sm:flex-row sm:items-center" />}
      </div>

      {featured && (
        <div className="flex flex-col gap-3">
          <section className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4" aria-label="Profile setup">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Profile completeness</h2><p className="text-[12px] leading-4 text-[#6e7079]">{doneCount} of {sections.length} steps done</p></div>
              {businesses.length > 1 && !scoped && <ListingPicker businesses={businesses} value={featured.id} onChange={setSelectedId} label="Choose a listing" />}
            </div>
            <Donut centreValue={`${percent}%`} centreLabel="complete" slices={[{ label: 'Done', value: doneCount, colour: CHART.green }, { label: 'Still to do', value: sections.length - doneCount, colour: CHART.amber }]} emptyText="" />
            <ul className="grid gap-x-4 sm:grid-cols-2">
              {sections.map((section) => (
                <li key={section.id} className="border-t border-[#ecebe7]">
                  {section.done || section.id === 'verified'
                    ? <div className="flex min-h-8 items-center gap-2 py-1 text-[13px]"><span className={cx('grid h-4 w-4 shrink-0 place-items-center rounded-full', section.done ? 'bg-[#3aa655] text-white' : 'border border-[#bdbcb5]')}>{section.done && <Check size={10} aria-hidden="true" />}</span><span className={section.done ? 'text-[#4a4c55]' : ''}>{section.label}</span></div>
                    : <button type="button" onClick={() => onOpenCompleteProfile(featured)} title={section.hint} className="flex min-h-8 w-full items-center gap-2 py-1 text-left text-[13px] font-medium hover:text-[#002fa7]"><span className="h-4 w-4 shrink-0 rounded-full border border-[#bdbcb5]" /><span className="flex-1">{section.label}</span><ChevronRight size={14} className="shrink-0 text-[#6e7079]" aria-hidden="true" /></button>}
                </li>
              ))}
            </ul>
            {todo.length > 0 && <p className="text-[12px] leading-4 text-[#6e7079]">Tap a step to fix it. Complete profiles get more calls and rank better.</p>}
          </section>
          <article className="flex flex-1 flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
            <div className="flex items-start gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#e7f4e5] text-[#2b7a26]"><BadgeCheck size={16} aria-hidden="true" /></span><div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">{featured.verified ? 'Your business is verified' : 'Get your Verified badge'}</h2><p className="text-[12px] leading-4 text-[#6e7079]">{featured.verified ? 'Customers see a green Verified badge on your card and profile.' : 'Verified businesses are trusted more and ranked above unverified ones.'}</p></div></div>
            <div className="flex flex-col gap-3">
              <EmailVerification />
              <Step done={Boolean(featured.verified) || (!kycRejected && ((featured.kycDocuments?.length || 0) > 0 || Boolean(featured.gstNumber)))} label="Add your GST number or upload address proof">
                {kycRejected && <div className="flex flex-col gap-2"><p role="status" className="rounded-[8px] bg-[#fdecea] px-3 py-1.5 text-[12px] leading-4 text-[#8c1d13]"><span className="font-semibold">Verification wasn’t approved.</span>{featured.kycRejectionReason ? ` ${featured.kycRejectionReason}` : ''} Upload a clear document or correct your GST number and we’ll check it again.</p><div><Button type="primary" size="s" onClick={() => (onEditAtStep ? onEditAtStep(featured, 3) : onOpenCompleteProfile(featured))}>Upload again</Button></div></div>}
                {!kycRejected && !featured.verified && !(featured.kycDocuments?.length) && !featured.gstNumber && <div><Button type="secondary" size="s" onClick={() => (onEditAtStep ? onEditAtStep(featured, 3) : onOpenCompleteProfile(featured))}>Add proof</Button></div>}
                {!kycRejected && !featured.verified && ((featured.kycDocuments?.length || 0) > 0 || Boolean(featured.gstNumber)) && <p className="text-[13px] leading-4 text-[#8a5a00]">Submitted — our team is checking it.</p>}
              </Step>
            </div>
          </article>
        </div>
      )}
      </div>

      {claims.length > 0 && (
        <section aria-label="Your claim requests" className="flex flex-col gap-2 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <div><h2 className="text-[18px] font-semibold leading-[26px]">Your claim requests</h2><p className="text-[14px] leading-5 text-[#4a4c55]">Listings you asked to manage. We email you when our team decides.</p></div>
          <ul className="flex flex-col divide-y divide-[#ecebe7]">{claims.slice(0, 6).map((claim) => <li key={claim._id} className="flex flex-wrap items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-display text-[15px] font-semibold">{claim.business?.name || 'A listing'}</span><span className="block text-[13px] text-[#6e7079]">Sent {new Date(claim.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}{claim.decisionNote ? ` · ${claim.decisionNote}` : ''}</span></span><Badge tone={claim.status === 'approved' ? 'live' : claim.status === 'pending' ? 'pending' : 'closed'}>{claim.status === 'approved' ? 'Approved' : claim.status === 'pending' ? 'Waiting for review' : 'Not approved'}</Badge></li>)}</ul>
        </section>
      )}

      {featured && (
        <div className="grid gap-3">
          <section className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4" aria-label="Recent inquiries">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Recent inquiries</h2><p className="text-[12px] leading-4 text-[#6e7079]">{scoped ? `Customers who contacted ${scoped.name}.` : 'Customers who contacted you through your profiles.'}</p></div>
              {scopedLeads.length > 0 && <Button type="ghost" size="s" onClick={onViewAllLeads} trailingIcon={<ChevronRight size={16} aria-hidden="true" />}>View all</Button>}
            </div>
            {scopedLeads.length ? (
              <ul className="flex flex-col">
                {scopedLeads.slice(0, 5).map((lead) => (
                  <li key={lead.id} className="border-t border-[#ecebe7] first:border-0">
                    <button type="button" onClick={() => onSelectLead(lead)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-[#f7f7f4]">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#fbe6ec] font-display text-[13px] font-semibold text-[#7a2842]">{(lead.name || '?')[0].toUpperCase()}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-display text-[13px] font-semibold leading-4">{lead.name} <span className="font-normal text-[#6e7079]">· {lead.timestamp}</span></span><span className="block truncate text-[12px] leading-4 text-[#4a4c55]">{lead.service ? `${lead.service} — ` : ''}{lead.message}</span></span>
                      <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', leadTone[lead.status])}>{lead.status}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-[10px] bg-[#f7f7f4] px-4 py-5 text-center text-[13px] text-[#4a4c55]">No inquiries yet. Once your listing is live, customer messages and calls will appear here.</p>}
          </section>
        </div>
      )}
      {toDelete && (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-title" className="fixed inset-0 z-50 grid place-items-center bg-[#101115]/50 p-4" onClick={() => !deleting && setToDelete(null)}>
          <div className="flex w-full max-w-[440px] flex-col gap-4 rounded-[20px] bg-white p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div><h2 id="delete-title" className="text-[20px] font-semibold leading-7">Delete “{toDelete.name}”?</h2><p className="mt-1 text-[14px] leading-5 text-[#4a4c55]">It disappears from search and its public page stops working. Customer inquiries and reviews are kept by our team. This can’t be undone from here.</p></div>
            <label className="flex flex-col gap-1.5"><span className="font-display text-[14px] font-medium">Type the business name to confirm</span><input autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} placeholder={toDelete.name} className="h-12 w-full rounded-[10px] border border-[#bdbcb5] px-3.5 text-[16px] outline-none focus:border-2 focus:border-[#b42318]" /></label>
            <div className="flex justify-end gap-3">
              <Button type="secondary" size="s" onClick={() => setToDelete(null)} disabled={deleting}>Cancel</Button>
              <button type="button" disabled={deleting || typed.trim().toLowerCase() !== toDelete.name.trim().toLowerCase()} onClick={async () => { setDeleting(true); try { await onDeleteBusiness?.(toDelete); } finally { setDeleting(false); setToDelete(null); } }} className="h-10 rounded-[10px] bg-[#b42318] px-4 font-display text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#e4e3de] disabled:text-[#9a9ba3]">{deleting ? 'Deleting…' : 'Delete listing'}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
