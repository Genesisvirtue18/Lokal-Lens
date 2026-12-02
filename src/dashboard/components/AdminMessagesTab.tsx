import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Mail, MessageCircle, Phone, RotateCcw, Search } from 'lucide-react';
import { Button, cx } from '@/components/ds';
import { AdminContactMessage, loadAdminMessages, Paged, setAdminMessageStatus } from '../api';

const field = 'h-10 rounded-[10px] border border-[#bdbcb5] bg-white px-3 text-[14px] outline-none focus:border-2 focus:border-[#002fa7]';
const TOPIC: Record<AdminContactMessage['topic'], string> = { listing: 'A listing', business: 'My business', report: 'A problem', feedback: 'Feedback', other: 'Something else' };
const when = (value?: string) => (value ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
const digits = (value: string) => value.replace(/\D/g, '');

// Messages sent from the public Contact page. Reply by email, phone or WhatsApp, then mark the message as done.
export const AdminMessagesTab: React.FC<{ onChanged?: () => void }> = ({ onChanged }) => {
  const [status, setStatus] = useState('open');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ key: string; data?: Paged<AdminContactMessage>; error?: string }>({ key: '' });

  useEffect(() => { const timer = setTimeout(() => { setTerm(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  const key = JSON.stringify([status, term, page, version]);
  useEffect(() => {
    let live = true;
    loadAdminMessages({ status, search: term, page, limit: 20 }).then((data) => { if (live) setResult({ key, data }); }).catch((reason) => { if (live) setResult({ key, error: reason instanceof Error ? reason.message : 'Unable to load messages' }); });
    return () => { live = false; };
  }, [key, status, term, page]);
  const loading = result.key !== key;
  const rows = result.data?.items || [];
  const total = result.data?.pagination.totalItems || 0;

  const change = async (item: AdminContactMessage, next: 'open' | 'done') => {
    setBusy(item._id);
    try { await setAdminMessageStatus(item._id, next); setVersion((value) => value + 1); onChanged?.(); }
    catch (reason) { setResult((current) => ({ ...current, error: reason instanceof Error ? reason.message : 'Could not update the message' })); }
    finally { setBusy(''); }
  };

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 pb-24 pt-8 md:px-8 lg:pt-10">
      <div className="flex flex-col gap-2"><p className="font-eyebrow text-[#002fa7]">Admin</p><h1 className="text-[28px] font-semibold leading-9 tracking-[-0.0294em] md:text-[34px] md:leading-[42px]">Contact messages</h1><p className="text-[16px] leading-6 text-[#4a4c55]">Messages sent from the Contact page. Reply from here, then mark them as done.</p></div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-10 min-w-[240px] flex-1 items-center gap-2 rounded-[10px] border border-[#bdbcb5] bg-white px-3 focus-within:border-2 focus-within:border-[#002fa7]"><Search size={16} className="shrink-0 text-[#6e7079]" aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, email or message" aria-label="Search messages" className="h-full w-full bg-transparent text-[14px] outline-none" /></label>
        <select aria-label="Status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className={field}><option value="open">Waiting</option><option value="done">Done</option><option value="all">All</option></select>
      </div>

      {result.error && <p role="alert" className="rounded-[10px] bg-[#fdecea] px-4 py-3 text-[14px] text-[#8c1d13]">{result.error}</p>}

      <div className={cx('overflow-hidden rounded-[16px] border border-[#dcdbd5] bg-white transition-opacity', loading && 'opacity-60')}>
        {!rows.length ? <p className="px-6 py-14 text-center text-[15px] text-[#4a4c55]">{loading ? 'Loading…' : status === 'open' && !term ? 'Nothing waiting. New messages from the Contact page appear here.' : 'No messages match.'}</p> : (
          <ul>{rows.map((item) => (
            <li key={item._id} className="flex flex-col gap-2 border-b border-[#ecebe7] px-5 py-4 last:border-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-display text-[15px] font-semibold">{item.name}</span>
                <span className={cx('rounded-full px-2.5 py-0.5 text-[12px] font-semibold', item.status === 'open' ? 'bg-[#e6ebf7] text-[#002fa7]' : 'bg-[#e7f4e5] text-[#2b7a26]')}>{item.status === 'open' ? 'Waiting' : 'Done'}</span>
                <span className="rounded-full bg-[#f1f1ee] px-2.5 py-0.5 text-[12px] font-medium text-[#4a4c55]">{TOPIC[item.topic] || TOPIC.other}</span>
                <span className="text-[13px] text-[#6e7079]">{when(item.createdAt)}{item.status === 'done' && item.handledBy ? ` · done by ${item.handledBy.name}` : ''}</span>
              </div>
              <p className="whitespace-pre-line rounded-[10px] bg-[#f7f7f4] px-4 py-3 text-[15px] leading-6">{item.message}</p>
              <div className="flex flex-wrap items-center gap-2">
                <a href={`mailto:${item.email}?subject=${encodeURIComponent('Your message to Lokal Lens')}`} className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#bdbcb5] px-3 font-display text-[14px] font-medium hover:border-[#101115]"><Mail size={15} aria-hidden="true" />{item.email}</a>
                {item.phone && <a href={`tel:${item.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#bdbcb5] px-3 font-display text-[14px] font-medium hover:border-[#101115]"><Phone size={15} aria-hidden="true" />{item.phone}</a>}
                {item.phone && <a href={`https://wa.me/${digits(item.phone).length === 10 ? `91${digits(item.phone)}` : digits(item.phone)}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#bdbcb5] px-3 font-display text-[14px] font-medium hover:border-[#101115]"><MessageCircle size={15} aria-hidden="true" />WhatsApp</a>}
                <span className="ml-auto">
                  {item.status === 'open'
                    ? <Button type="primary" size="s" onClick={() => void change(item, 'done')} disabled={busy === item._id} icon={<Check size={16} aria-hidden="true" />}>Mark as done</Button>
                    : <Button type="secondary" size="s" onClick={() => void change(item, 'open')} disabled={busy === item._id} icon={<RotateCcw size={16} aria-hidden="true" />}>Reopen</Button>}
                </span>
              </div>
            </li>
          ))}</ul>
        )}
        {total > 20 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ecebe7] bg-[#f7f7f4] px-5 py-3 text-[14px] text-[#4a4c55]">
            <span>{(page - 1) * 20 + 1}–{Math.min(page * 20, total)} of {total}</span>
            <span className="flex items-center gap-2"><Button type="secondary" size="s" onClick={() => setPage(page - 1)} disabled={page === 1} icon={<ChevronLeft size={16} aria-hidden="true" />}>Previous</Button><span>Page {page} of {result.data?.pagination.totalPages}</span><Button type="secondary" size="s" onClick={() => setPage(page + 1)} disabled={page >= (result.data?.pagination.totalPages || 1)} icon={<ChevronRight size={16} aria-hidden="true" />} iconPosition="right">Next</Button></span>
          </div>
        )}
      </div>
    </main>
  );
};
