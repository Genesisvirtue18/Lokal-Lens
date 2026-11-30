import Link from "next/link";
import SiteHeader from "@/components/ds/SiteHeader";
import SiteFooter from "@/components/ds/SiteFooter";
import { Button } from "@/components/ds";

export const metadata = {
  title: "About Lokal Lens",
  description: "Lokal Lens is a directory of local businesses across India: find them, see what they offer and contact them directly.",
  alternates: { canonical: "/about" },
};

// Only things the site really does; nothing about the company that we can't back up.
const sections = [
  ["What Lokal Lens is", "A directory that helps people find local businesses and contact them directly. Listings show photos, opening hours, services, reviews and contact details. We do not take payments or bookings."],
  ["How listings get here", "Businesses add their own listings or ask to take over an existing one. New listings are reviewed before they go live, and later changes to a live listing are checked before they appear."],
  ["What “Verified” means", "A Verified badge means our team checked documents the business provided. It is not a guarantee of quality or price."],
  ["Your details", "When you send an inquiry or ask for quotes, your name and number go only to the business or businesses you choose."],
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[#f1f1ee] text-[#101115]">
      <SiteHeader variant="compact" />
      <section className="mx-auto flex max-w-[760px] flex-col gap-6 px-4 py-8 md:py-12">
        <h1 className="text-[32px] font-semibold leading-10 tracking-[-0.02em]">About Lokal Lens</h1>
        {sections.map(([title, text]) => (
          <div key={title} className="flex flex-col gap-2 rounded-[16px] border border-[#dcdbd5] bg-white p-5">
            <h2 className="text-[20px] font-semibold leading-7">{title}</h2>
            <p className="text-[16px] leading-7 text-[#2d2f36]">{text}</p>
          </div>
        ))}
        <p className="text-[15px] leading-6 text-[#4a4c55]">Read the <Link href="/terms" className="font-medium text-[#002fa7] underline">terms</Link> and the <Link href="/privacy" className="font-medium text-[#002fa7] underline">privacy policy</Link>.</p>
        <div className="flex flex-wrap gap-3"><Button type="primary" size="s" href="/add-business">Add Your Business</Button><Button type="secondary" size="s" href="/categories">Browse categories</Button><Button type="secondary" size="s" href="/contact">Contact us</Button></div>
      </section>
      <SiteFooter />
    </main>
  );
}
