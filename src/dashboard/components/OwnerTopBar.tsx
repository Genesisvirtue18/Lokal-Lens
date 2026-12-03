import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ChevronDown, LogOut, MessageSquare, Settings, Star } from 'lucide-react';
import { cx } from '@/components/ds';
import { Lead, OwnerTab, Review } from '../types';
import { OwnerUser } from './OwnerAccountTab';

const titles: Record<OwnerTab, string> = { business: 'Overview', leads: 'Inquiries', reviews: 'Reviews', analytics: 'Analytics', offers: 'Offers', settings: 'Account settings', form: 'Your listing' };
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';
const shown = (count: number) => (count > 99 ? '99+' : String(count));
// Module level, so the render stays pure. A new inquiry nobody has answered for more than two days.
const isLate = (lead: Lead) => lead.status === 'New' && !lead.withdrawn && Boolean(lead.createdAt) && Date.now() - new Date(lead.createdAt as string).getTime() > 2 * 86400000;
const stamp = (value?: string) => (value ? new Date(value).getTime() || 0 : 0);

type Entry = { key: string; kind: 'lead' | 'review'; title: string; place: string; text: string; when: string; at: number; late?: boolean; rating?: number; lead?: Lead };

interface Props { user: OwnerUser | null; tab: OwnerTab; leads: Lead[]; reviews?: Review[]; onGoReviews?: () => void; onOpenLead: (lead: Lead) => void; onGoLeads: () => void; onAccount: () => void; onLogout: () => void }

// Desktop top bar: where you are, what is waiting for you (bell), and who is signed in (account menu).
// The bell number is the sum of the two badges in the side menu: new inquiries + reviews that still need a reply.
export const OwnerTopBar: React.FC<Props> = ({ user, tab, leads, reviews = [], onGoReviews, onOpenLead, onGoLeads, onAccount, onLogout }) => {
  const [open, setOpen] = useState<'' | 'bell' | 'user'>('');
  const [view, setView] = useState<'all' | 'lead' | 'review'>('all');
  const box = useRef<HTMLDivElement>(null);
  const fresh = leads.filter((lead) => lead.status === 'New' && !lead.withdrawn);
  const needReply = reviews.filter((review) => !review.reply);
  const total = fresh.length + needReply.length;
  const late = fresh.filter(isLate).length;

  const entries: Entry[] = [
    ...fresh.map((lead): Entry => ({ key: `l-${lead.id}`, kind: 'lead', title: lead.name, place: lead.targetBusiness, text: lead.message, when: lead.timestamp, at: stamp(lead.createdAt), late: isLate(lead), lead })),
    ...needReply.map((review): Entry => ({ key: `r-${review.id}`, kind: 'review', title: review.author, place: review.businessName || '', text: review.comment || 'Rated without a comment.', when: review.timeAgo, at: stamp(review.createdAt), rating: review.rating })),
  ].sort((a, b) => b.at - a.at);
  const list = entries.filter((entry) => view === 'all' || entry.kind === view).slice(0, 8);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(''); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(''); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const go = (entry: Entry) => { setOpen(''); if (entry.kind === 'lead' && entry.lead) onOpenLead(entry.lead); else onGoReviews?.(); };
  const item = 'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left font-display text-[14px] font-medium hover:bg-[#f1f1ee]';
  const tabs = [['all', 'All', total], ['lead', 'Inquiries', fresh.length], ['review', 'Reviews', needReply.length]] as const;
  return (
    <div className="sticky top-0 z-30 hidden h-12 items-center justify-between border-b border-[#dcdbd5] bg-white/95 px-6 backdrop-blur lg:flex">
      <p className="font-display text-[14px] font-medium text-[#4a4c55]">{titles[tab]}</p>
      <div ref={box} className="flex items-center gap-1.5">
        <div className="relative">
          <button type="button" onClick={() => { setView('all'); setOpen(open === 'bell' ? '' : 'bell'); }} aria-label={total ? `Notifications, ${total} waiting for you` : 'Notifications, nothing waiting'} aria-expanded={open === 'bell'} className={cx('relative grid h-8 w-8 place-items-center rounded-full hover:bg-[#f1f1ee]', open === 'bell' && 'bg-[#f1f1ee]')}><Bell size={17} aria-hidden="true" />{total > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#b42318] px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">{shown(total)}</span>}</button>
          {open === 'bell' && (
            <div className="dash-pop absolute right-0 top-11 w-[380px] max-w-[calc(100vw-32px)] overflow-hidden rounded-[16px] border border-[#dcdbd5] bg-white shadow-[0_12px_32px_rgba(16,17,21,.16)]">
              <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-3.5">
                <div><p className="font-display text-[15px] font-semibold leading-5">Notifications</p><p className="text-[12px] leading-4 text-[#6e7079]">{total ? `${fresh.length} new ${fresh.length === 1 ? 'inquiry' : 'inquiries'} · ${needReply.length} ${needReply.length === 1 ? 'review' : 'reviews'} to reply to` : 'Nothing is waiting for you'}</p></div>
                {late > 0 && <span className="shrink-0 rounded-full bg-[#fdecea] px-2 py-0.5 text-[11px] font-semibold text-[#b42318]" title="New inquiries waiting more than 2 days">{late} overdue</span>}
              </div>
              <div className="flex gap-1.5 border-b border-[#ecebe7] px-4 pb-2.5" role="tablist" aria-label="What to show">
                {tabs.map(([id, label, count]) => <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={cx('inline-flex h-7 items-center gap-1.5 rounded-full border px-3 font-display text-[12px] font-medium', view === id ? 'border-[#002fa7] bg-[#e6ebf7] text-[#002fa7]' : 'border-[#dcdbd5] hover:border-[#101115]')}>{label}<span className="tabular-nums text-[#6e7079]">{count}</span></button>)}
              </div>
              {list.length ? (
                <ul className="max-h-[360px] divide-y divide-[#ecebe7] overflow-y-auto">
                  {list.map((entry) => (
                    <li key={entry.key}>
                      <button type="button" onClick={() => go(entry)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#f7f7f4]">
                        <span className={cx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full', entry.kind === 'lead' ? 'bg-[#e6ebf7] text-[#002fa7]' : 'bg-[#fbf0d9] text-[#8a5a00]')}>{entry.kind === 'lead' ? <MessageSquare size={15} aria-hidden="true" /> : <Star size={15} aria-hidden="true" />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2"><span className="truncate font-display text-[13px] font-semibold leading-4">{entry.title}</span><span className="shrink-0 text-[11px] text-[#6e7079]">{entry.when}</span></span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[12px] leading-4 text-[#6e7079]">
                            {entry.kind === 'review' && <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#8a5a00]">{entry.rating}<Star size={11} className="fill-[#f2a93b] text-[#f2a93b]" aria-hidden="true" /></span>}
                            <span className="truncate">{entry.kind === 'lead' ? 'Sent an inquiry' : 'Left a review'}{entry.place ? ` · ${entry.place}` : ''}</span>
                            {entry.late && <span className="shrink-0 rounded-[6px] bg-[#fdecea] px-1.5 py-0.5 text-[10px] font-semibold text-[#b42318]">Reply pending</span>}
                          </span>
                          <span className="mt-1 line-clamp-1 block text-[13px] leading-[18px] text-[#4a4c55]">{entry.text}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#e7f4e5] text-[#2b7a26]"><CheckCheck size={20} aria-hidden="true" /></span><p className="text-[14px] font-semibold">You’re all caught up</p><p className="text-[12px] text-[#6e7079]">New inquiries and reviews to reply to show up here.</p></div>
              )}
              <div className="grid grid-cols-2 divide-x divide-[#ecebe7] border-t border-[#ecebe7] bg-[#fafaf8]">
                <button type="button" onClick={() => { setOpen(''); onGoLeads(); }} className="py-2.5 text-center font-display text-[13px] font-medium text-[#002fa7] hover:bg-[#f1f1ee]">All inquiries</button>
                <button type="button" onClick={() => { setOpen(''); onGoReviews?.(); }} className="py-2.5 text-center font-display text-[13px] font-medium text-[#002fa7] hover:bg-[#f1f1ee]">All reviews</button>
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button type="button" onClick={() => setOpen(open === 'user' ? '' : 'user')} aria-haspopup="menu" aria-expanded={open === 'user'} className="flex h-9 items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2.5 hover:bg-[#f1f1ee]">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#002fa7] font-display text-[12px] font-semibold text-white">{initials(user?.name)}</span>
            <span className="hidden max-w-[160px] text-left md:block"><span className="block truncate font-display text-[13px] font-semibold leading-4">{user?.name || 'Your account'}</span><span className="block truncate text-[11px] leading-3 text-[#6e7079]">{user?.email}</span></span>
            <ChevronDown size={14} className={cx('text-[#6e7079] transition', open === 'user' && 'rotate-180')} aria-hidden="true" />
          </button>
          {open === 'user' && (
            <div role="menu" className="absolute right-0 top-12 w-[260px] rounded-[16px] border border-[#dcdbd5] bg-white p-2 shadow-[0_8px_24px_rgba(16,17,21,.12)]">
              <div className="px-3 py-2.5"><p className="truncate font-display text-[15px] font-semibold">{user?.name}</p><p className="truncate text-[13px] text-[#6e7079]">{user?.email}</p></div>
              <div className="my-1 h-px bg-[#ecebe7]" />
              <button type="button" role="menuitem" onClick={() => { setOpen(''); onAccount(); }} className={item}><Settings size={18} aria-hidden="true" />Account settings</button>
              <button type="button" role="menuitem" onClick={() => { setOpen(''); onLogout(); }} className={item}><LogOut size={18} aria-hidden="true" />Log out</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
