import React, { useEffect, useState } from 'react';
import { MessageCircle, Mail, Phone, Send, X } from 'lucide-react';
import { cx } from '@/components/ds';
import { whatsappLink } from '../contact';
import { Lead } from '../types';

interface LeadDetailModalProps {
  lead: Lead | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateStatus: (leadId: string, newStatus: Lead['status']) => void;
  // Kept so existing callers still compile; private notes are no longer shown here.
  onAddNote?: (leadId: string, note: string) => void;
  // Sends a reply the customer can read in My account (and by email when they gave an address).
  onReply?: (leadId: string, text: string) => Promise<void>;
}

const STATUSES: Lead['status'][] = ['New', 'Contacted', 'Converted'];
const dot: Record<Lead['status'], string> = { New: '#002fa7', Contacted: '#f2a93b', Converted: '#3aa655' };
const pill: Record<Lead['status'], string> = { New: 'border-[#c9d4f0] bg-[#e6ebf7] text-[#002fa7]', Contacted: 'border-[#f0dcae] bg-[#fbf0d9] text-[#8a5a00]', Converted: 'border-[#c5e3c1] bg-[#e7f4e5] text-[#2b7a26]' };
const when = (value?: string) => (value ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const label = 'mb-1.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-[#6e7079]';

// One inquiry in full: the message, ways to reach the customer, the status, and your reply.
export const LeadDetailModal: React.FC<LeadDetailModalProps> = ({ lead, isOpen, onClose, onUpdateStatus, onReply }) => {
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !lead) return null;

  // Reaching out counts as contacted, so the inbox and the numbers stay true.
  const reached = () => { if (lead.status === 'New') onUpdateStatus(lead.id, 'Contacted'); };
  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (reply.trim().length < 2 || !onReply || sending) return;
    setSending(true);
    try { await onReply(lead.id, reply.trim()); setReply(''); } finally { setSending(false); }
  };
  const action = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3.5 font-display text-[13px] font-medium transition-colors';

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#101115]/50 p-3 sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Inquiry from ${lead.name}`} onClick={(event) => event.stopPropagation()} className="dash-pop flex max-h-[92vh] w-full max-w-[560px] flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_24px_64px_rgba(16,17,21,.28)]">
        <header className="flex items-center gap-3 border-b border-[#ecebe7] px-4 py-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fbe6ec] font-display text-[16px] font-semibold text-[#7a2842]">{(lead.name || '?')[0].toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[17px] font-semibold leading-6 tracking-[-0.01em]">{lead.name}</h2>
            <p className="truncate text-[13px] leading-4 text-[#4a4c55]">{lead.targetBusiness}<span className="text-[#6e7079]"> · {when(lead.createdAt) || lead.timestamp}{lead.createdAt ? ` · ${lead.timestamp}` : ''}</span></p>
          </div>
          <span className={cx('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold', pill[lead.status])}><span className="h-2 w-2 rounded-full" style={{ background: dot[lead.status] }} aria-hidden="true" />{lead.status}</span>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-[#4a4c55] hover:bg-[#f1f1ee]"><X size={18} aria-hidden="true" /></button>
        </header>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="contents">
            <section>
              <h3 className={label}>Inquiry</h3>
              {(lead.service || lead.quote) && (
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {lead.service && <span className="rounded-[6px] bg-[#e6ebf7] px-1.5 py-0.5 text-[11px] font-semibold text-[#002fa7]">{lead.service}</span>}
                  {lead.quote && <span className="rounded-[6px] bg-[#f3e8ff] px-1.5 py-0.5 text-[11px] font-semibold text-[#6b3fb3]" title="The customer also sent this to other businesses, so reply quickly">Quote request</span>}
                </div>
              )}
              <p className="whitespace-pre-line rounded-[12px] bg-[#f7f7f4] px-3.5 py-3 text-[14px] leading-5">{lead.message}</p>
            </section>

            <section>
              <div className="mb-1.5 flex items-baseline justify-between gap-3"><h3 className={cx(label, 'mb-0')}>Reach the customer</h3>{lead.email && <span className="min-w-0 truncate text-[12px] leading-4 text-[#6e7079]">{lead.email}</span>}</div>
              {lead.phone || lead.email ? (
                <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${(lead.phone ? 2 : 0) + (lead.email ? 1 : 0)}, minmax(0, 1fr))` }}>
                  {lead.phone && <a href={`tel:${lead.phone}`} onClick={reached} className={cx(action, 'w-full bg-[#002fa7] text-white hover:bg-[#00248a]')}><Phone size={16} aria-hidden="true" />Call customer</a>}
                  {lead.phone && <a href={whatsappLink(lead)} onClick={reached} target="_blank" rel="noreferrer" className={cx(action, 'w-full border border-[#dcdbd5] bg-white hover:border-[#101115]')}><MessageCircle size={16} className="text-[#1a9d58]" aria-hidden="true" />WhatsApp</a>}
                  {lead.email && <a href={`mailto:${lead.email}`} onClick={reached} className={cx(action, 'w-full border border-[#dcdbd5] bg-white hover:border-[#101115]')}><Mail size={16} aria-hidden="true" />Email</a>}
                </div>
              ) : <p className="text-[13px] text-[#6e7079]">No contact details were shared.</p>}
            </section>

            <section>
              <h3 className={label}>Status</h3>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Status">
                {STATUSES.map((status) => (
                  <button key={status} type="button" onClick={() => onUpdateStatus(lead.id, status)} aria-pressed={lead.status === status} className={cx('inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border font-display text-[13px] font-medium transition-colors', lead.status === status ? pill[status] : 'border-[#dcdbd5] bg-white hover:border-[#101115]')}>
                    <span className="h-2 w-2 rounded-full" style={{ background: dot[status] }} aria-hidden="true" />{status}
                  </button>
                ))}
              </div>
            </section>
          </div>

          <div className="contents">
            <section>
              <h3 className={label}>Your reply to {lead.name.split(' ')[0]}</h3>
              {lead.withdrawn ? (
                <p className="rounded-[10px] bg-[#f1f1ee] px-3 py-2.5 text-[13px] text-[#4a4c55]">The customer withdrew this inquiry, so you can’t reply.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {lead.replies && lead.replies.length > 0 && (
                    <ul className="flex max-h-44 flex-col gap-2 overflow-y-auto">
                      {lead.replies.map((item, index) => <li key={index} className="rounded-[10px] bg-[#e7f4e5] px-3 py-2 text-[13px] leading-5"><p>{item.text}</p>{item.createdAt && <p className="mt-0.5 text-[11px] text-[#2b7a26]">{when(item.createdAt)}</p>}</li>)}
                    </ul>
                  )}
                  {onReply && (
                    <form onSubmit={sendReply} className="flex flex-col gap-2">
                      <textarea id="lead-reply" value={reply} onChange={(event) => setReply(event.target.value.slice(0, 1500))} rows={3} placeholder="Write an answer the customer can read, e.g. “Yes, we are open on Sunday from 10 to 2.”" className="w-full resize-none rounded-[10px] border border-[#dcdbd5] px-3 py-2.5 text-[13px] leading-5 outline-none placeholder:text-[#9a9ba3] focus:border-[#002fa7]" />
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] leading-4 text-[#6e7079]">Sent to the customer’s account{lead.email ? ' and email' : ''}.</span>
                        <button type="submit" disabled={sending || reply.trim().length < 2} className={cx(action, 'h-8 shrink-0 bg-[#002fa7] text-white hover:bg-[#00248a] disabled:cursor-not-allowed disabled:opacity-50')}><Send size={15} aria-hidden="true" />{sending ? 'Sending…' : 'Send reply'}</button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>

        <footer className="flex items-center justify-end border-t border-[#ecebe7] bg-[#fafaf8] px-4 py-2.5">
          <button type="button" onClick={onClose} className={cx(action, 'bg-[#101115] text-white hover:bg-[#2a2c33]')}>Done</button>
        </footer>
      </div>
    </div>
  );
};
