import React from 'react';
import Link from 'next/link';
import { BarChart3, LayoutDashboard, LogOut, MessageSquare, Plus, Search, Settings, Star, Tag } from 'lucide-react';
import { Logo, cx } from '@/components/ds';
import { OwnerTab } from '../types';

interface OwnerSidebarProps {
  active: OwnerTab;
  onSelect: (tab: OwnerTab) => void;
  newLeads: number;
  reviewCount: number;
  onAddBusiness: () => void;
  onLogout: () => void;
}

// Left navigation of the owner dashboard (desktop). Phones use the bottom bar instead.
export const OwnerSidebar: React.FC<OwnerSidebarProps> = ({ active, onSelect, newLeads, reviewCount, onAddBusiness, onLogout }) => {
  const items: { id: OwnerTab; label: string; icon: React.ComponentType<{ size?: number }>; badge?: number }[] = [
    { id: 'business', label: 'Overview', icon: LayoutDashboard },
    { id: 'leads', label: 'Inquiries', icon: MessageSquare, badge: newLeads },
    { id: 'reviews', label: 'Reviews', icon: Star, badge: reviewCount },
    { id: 'offers', label: 'Offers', icon: Tag },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Account settings', icon: Settings },
  ];
  const linkClass = 'flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 font-display text-[13px] font-medium text-[#4a4c55] transition-colors hover:bg-[#f1f1ee] hover:text-[#101115]';
  return (
    <aside className="sticky top-0 hidden h-dvh w-[208px] shrink-0 flex-col border-r border-[#dcdbd5] bg-white lg:flex" aria-label="Owner navigation">
      <div className="flex h-12 shrink-0 items-center border-b border-[#dcdbd5] px-4"><Link href="/" aria-label="Lokal Lens home"><Logo /></Link></div>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 py-2">
        <p className="px-2.5 pb-1 pt-2 font-eyebrow text-[#6e7079]">Manage</p>
        {items.map(({ id, label, icon: Icon, badge }) => (
          <button key={id} type="button" onClick={() => onSelect(id)} aria-current={active === id ? 'page' : undefined} className={cx('flex h-9 items-center gap-2.5 rounded-[8px] px-2.5 text-left font-display text-[13px] font-medium transition-colors', active === id ? 'bg-[#e6ebf7] text-[#002fa7]' : 'text-[#4a4c55] hover:bg-[#f1f1ee] hover:text-[#101115]')}>
            <Icon size={17} />
            <span className="flex-1">{label}</span>
            {badge ? <span title={id === 'leads' ? `${badge} new ${badge === 1 ? 'inquiry' : 'inquiries'}` : `${badge} ${badge === 1 ? 'review needs' : 'reviews need'} a reply`} className={cx('grid h-[18px] min-w-[18px] place-items-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums', id === 'leads' ? 'bg-[#002fa7] text-white' : 'bg-[#f2a93b] text-[#3d2a00]')}>{badge > 99 ? '99+' : badge}</span> : null}
          </button>
        ))}
        <p className="px-2.5 pb-1 pt-4 font-eyebrow text-[#6e7079]">Quick actions</p>
        <button type="button" onClick={onAddBusiness} aria-current={active === 'form' ? 'page' : undefined} className={cx(linkClass, 'text-left', active === 'form' && 'bg-[#e6ebf7] text-[#002fa7]')}><Plus size={17} />Add a business</button>
        <Link href="/directory" className={linkClass}><Search size={17} />Browse directory</Link>
      </nav>
      <div className="shrink-0 border-t border-[#dcdbd5] p-2.5">
        <button type="button" onClick={onLogout} className="flex h-9 w-full items-center justify-center gap-2 rounded-[8px] border border-[#f1c9c4] bg-[#fff6f5] font-display text-[13px] font-semibold text-[#b42318] transition-colors hover:bg-[#fde8e5]"><LogOut size={16} />Log out</button>
      </div>
    </aside>
  );
};
