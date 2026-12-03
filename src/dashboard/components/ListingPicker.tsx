import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Check, ChevronDown, LayoutGrid, Search, Store } from 'lucide-react';
import { cx } from '@/components/ds';
import { BusinessListing } from '../types';

const photoOf = (business: BusinessListing) => business.images?.[0] || business.logo || '';
// Street and city, so two listings with the same name can still be told apart.
const placeOf = (business: BusinessListing) => [business.address?.addressLine1, business.location].filter(Boolean).join(', ');
const MAX_SHOWN = 50;

function Thumb({ business, size = 32 }: { business: BusinessListing; size?: number }) {
  const image = photoOf(business);
  return (
    <span className="relative shrink-0 overflow-hidden rounded-[8px] bg-[#f1f1ee]" style={{ width: size, height: size }}>
      {image ? <Image src={image} alt="" unoptimized fill sizes={`${size}px`} className="object-cover" /> : <span className="grid h-full place-items-center text-[#6e7079]"><Store size={Math.round(size / 2)} aria-hidden="true" /></span>}
    </span>
  );
}

interface Props {
  businesses: BusinessListing[];
  value: string;
  onChange: (id: string) => void;
  /** When set, the list starts with this choice (value ''), e.g. "All listings (7)". */
  allLabel?: string;
  label?: string;
  align?: 'left' | 'right';
}

/** A listing chooser you can type into. Each row shows the photo, the name, and the street and city. */
export const ListingPicker: React.FC<Props> = ({ businesses, value, onChange, allLabel, label, align = 'right' }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const selected = businesses.find((business) => business.id === value);

  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = businesses.filter((business) => {
      const text = [business.name, business.category, business.location, business.address?.addressLine1, business.address?.postalCode].filter(Boolean).join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    });
    return { items: found.slice(0, MAX_SHOWN), total: found.length };
  }, [businesses, query]);
  const showAll = Boolean(allLabel) && !query.trim();
  const count = rows.items.length + (showAll ? 1 : 0);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    input.current?.focus();
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function pick(id: string) { onChange(id); setOpen(false); setQuery(''); }
  function pickAt(index: number) { if (showAll) { if (index === 0) pick(''); else pick(rows.items[index - 1].id); } else if (rows.items[index]) pick(rows.items[index].id); }
  function onKey(event: React.KeyboardEvent) {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((index) => Math.min(index + 1, count - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((index) => Math.max(index - 1, 0)); }
    else if (event.key === 'Enter') { event.preventDefault(); pickAt(active); }
  }

  const rowClass = (on: boolean, current: boolean) => cx('flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left', on ? 'bg-[#e6ebf7]' : 'hover:bg-[#f7f7f4]', current && 'font-semibold');
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => { setOpen(!open); setActive(0); }} aria-haspopup="listbox" aria-expanded={open} aria-label={label || 'Choose a listing'} className={cx('group flex h-11 max-w-[300px] items-center gap-2.5 rounded-[12px] border bg-white py-1 pl-1.5 pr-3 text-left shadow-[0_1px_2px_rgba(16,17,21,.04)] transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002fa7]/30', open ? 'border-[#002fa7] shadow-[0_0_0_3px_rgba(0,47,167,.12)]' : 'border-[#dcdbd5] hover:border-[#9a9ba3]')}>
        {selected ? <Thumb business={selected} size={32} /> : <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-[#002fa7] text-white"><LayoutGrid size={16} aria-hidden="true" /></span>}
        <span className="min-w-0 flex-1"><span className="block text-[10px] font-semibold uppercase leading-3 tracking-[0.08em] text-[#6e7079]">Showing</span><span className="block truncate font-display text-[14px] font-semibold leading-5">{selected ? selected.name : allLabel || 'Choose a listing'}</span></span>
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#f1f1ee] text-[#4a4c55] transition-colors group-hover:bg-[#e6ebf7] group-hover:text-[#002fa7]"><ChevronDown size={14} className={cx('transition-transform', open && 'rotate-180')} aria-hidden="true" /></span>
      </button>
      {open && (
        <div className={cx('absolute top-11 z-40 w-[340px] max-w-[calc(100vw-32px)] rounded-[16px] border border-[#dcdbd5] bg-white p-2 shadow-[0_8px_24px_rgba(16,17,21,.14)]', align === 'right' ? 'right-0' : 'left-0')}>
          <label className="flex h-10 items-center gap-2 rounded-[10px] border border-[#dcdbd5] px-3 focus-within:border-[#002fa7]">
            <Search size={16} className="shrink-0 text-[#6e7079]" aria-hidden="true" />
            <input ref={input} value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onKey} placeholder="Search by name, city or address" aria-label="Search your listings" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#9a9ba3]" />
          </label>
          <ul role="listbox" aria-label="Listings" className="mt-2 flex max-h-[320px] flex-col gap-0.5 overflow-y-auto">
            {showAll && (
              <li role="option" aria-selected={!value}>
                <button type="button" onMouseEnter={() => setActive(0)} onClick={() => pick('')} className={rowClass(active === 0, !value)}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#e6ebf7] text-[#002fa7]"><LayoutGrid size={16} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[14px] leading-5">{allLabel}</span><span className="block text-[12px] font-normal leading-4 text-[#6e7079]">All together</span></span>
                  {!value && <Check size={16} className="shrink-0 text-[#002fa7]" aria-hidden="true" />}
                </button>
              </li>
            )}
            {rows.items.map((business, index) => {
              const position = index + (showAll ? 1 : 0);
              return (
                <li key={business.id} role="option" aria-selected={business.id === value}>
                  <button type="button" onMouseEnter={() => setActive(position)} onClick={() => pick(business.id)} className={rowClass(active === position, business.id === value)}>
                    <Thumb business={business} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] leading-5">{business.name}</span><span className="block truncate text-[12px] font-normal leading-4 text-[#6e7079]">{placeOf(business) || business.category}</span></span>
                    {business.id === value && <Check size={16} className="shrink-0 text-[#002fa7]" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
            {rows.total === 0 && <li className="px-3 py-6 text-center text-[13px] text-[#6e7079]">No listing matches “{query}”.</li>}
            {rows.total > MAX_SHOWN && <li className="px-3 py-2 text-center text-[12px] text-[#6e7079]">Showing {MAX_SHOWN} of {rows.total}. Type more to narrow it down.</li>}
          </ul>
        </div>
      )}
    </div>
  );
};
