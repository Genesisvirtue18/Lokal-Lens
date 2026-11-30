import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import SiteHeader from "@/components/ds/SiteHeader";
import SiteFooter from "@/components/ds/SiteFooter";
import { absoluteSiteUrl, jsonLdString } from "@/lib/business-schema";
import { CONTACT, mapLink, whatsappLink } from "@/lib/company";

export const metadata = {
  title: "Contact Us | Lokal Lens",
  description: `Email ${CONTACT.email}, call or WhatsApp ${CONTACT.phoneText}, or visit us at ${CONTACT.addressText}.`,
  alternates: { canonical: "/contact" },
};

const ways = [
  { icon: Mail, label: "Email", value: CONTACT.email, href: `mailto:${CONTACT.email}`, action: "Write to us" },
  { icon: Phone, label: "Call", value: CONTACT.phoneText, href: `tel:${CONTACT.phone}`, action: "Call now" },
  { icon: MessageCircle, label: "Chat", value: `WhatsApp: ${CONTACT.phoneText}`, href: whatsappLink(), action: "Open WhatsApp", external: true },
  { icon: MapPin, label: "Address", value: CONTACT.addressText, href: mapLink(), action: "Open in Maps", external: true },
];

export default function ContactPage() {
  const schema = {
    "@context": "https://schema.org", "@type": "Organization", name: "Lokal Lens", url: absoluteSiteUrl("/"),
    email: CONTACT.email, telephone: CONTACT.phone,
    address: { "@type": "PostalAddress", streetAddress: CONTACT.address.street, addressLocality: CONTACT.address.city, addressRegion: CONTACT.address.region, addressCountry: CONTACT.address.country },
    contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT.email, telephone: CONTACT.phone, areaServed: "IN" },
  };
  return (
    <main className="min-h-screen bg-[#f1f1ee] text-[#101115]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(schema) }} />
      <SiteHeader variant="compact" />
      <section className="mx-auto flex max-w-[860px] flex-col gap-6 px-4 py-8 md:py-12">
        <div className="flex flex-col gap-2">
          <h1 className="text-[32px] font-semibold leading-10 tracking-[-0.02em]">Contact us</h1>
          <p className="text-[16px] leading-6 text-[#4a4c55]">Questions about a listing, your business or the site? Reach us any of these ways.</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {ways.map(({ icon: Icon, label, value, href, action, external }) => (
            <li key={label}>
              <a href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})} className="group flex h-full flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-5 transition-colors hover:border-[#002fa7]">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-[#e6ebf7] text-[#002fa7]"><Icon size={20} aria-hidden="true" /></span>
                <span className="flex flex-col gap-1"><span className="font-eyebrow text-[#6e7079]">{label}</span><span className="break-words font-display text-[17px] font-semibold leading-6">{value}</span></span>
                <span className="mt-auto font-display text-[14px] font-medium text-[#002fa7] group-hover:underline">{action}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="text-[14px] leading-6 text-[#4a4c55]">To report a wrong listing, use the Report link on that listing’s page. See also our <Link href="/terms" className="font-medium text-[#002fa7] underline">terms</Link> and <Link href="/privacy" className="font-medium text-[#002fa7] underline">privacy policy</Link>.</p>
      </section>
      <SiteFooter />
    </main>
  );
}
