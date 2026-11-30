"use client";

import Link from "next/link";
import { useFooterData } from "@/components/ds/FooterData";

// A row of plain text links, Justdial style.
function LinkRow({ title, items }) {
  if (!items.length) return null;
  return (
    <nav aria-label={title} className="flex flex-col gap-3">
      <p className="font-eyebrow text-[#6e7079]">{title}</p>
      <ul className="flex flex-wrap gap-y-1 text-[14px] leading-5">
        {items.map(([label, href], index) => (
          <li key={href} className="flex items-center">
            <Link href={href} prefetch={false} className="py-1.5 text-[#101115] hover:text-[#002fa7]">{label}</Link>
            {index < items.length - 1 && <span className="px-2.5 text-[#bdbcb5]" aria-hidden="true">|</span>}
          </li>
        ))}
      </ul>
    </nav>
  );
}

// "Popular searches", "Popular categories" and "Popular cities". Every link opens a page that really has listings.
export default function FooterLinks() {
  const { searches, categories, cities } = useFooterData();
  if (!searches.length && !categories.length && !cities.length) return null;
  return (
    <div className="flex flex-col gap-6 border-t border-[#dcdbd5] pt-8">
      <LinkRow title="Popular searches" items={searches} />
      <LinkRow title="Popular categories" items={categories} />
      <LinkRow title="Popular cities" items={cities} />
    </div>
  );
}
