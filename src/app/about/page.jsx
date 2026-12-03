import Link from "next/link";
import SiteHeader from "@/components/ds/SiteHeader";
import SiteFooter from "@/components/ds/SiteFooter";
import { absoluteSiteUrl, jsonLdString } from "@/lib/business-schema";
import { BRAND } from "@/lib/brand";
import { CONTACT } from "@/lib/company";

export const metadata = {
  title: "About Lokal Lens (LokalLens): Local Business Directory for India",
  description: "Lokal Lens, also written LokalLens, is a local business directory for India at lokallens.co. Search businesses by category and city and compare phone numbers, photos, hours, services and reviews.",
  alternates: { canonical: "/about" },
};

// Plain questions and answers. Search engines and AI assistants quote this kind of text.
const faqs = [
  ["What is Lokal Lens?", "Lokal Lens (lokallens.co, also written LokalLens) is a local business directory for India. You search for a business or a service, choose a city, and see listings with phone numbers, photos, opening hours, services, offers and customer reviews."],
  ["Who is Lokal Lens for?", "It is for two groups: people who want to find a trusted local business near them, and business owners who want customers to find and contact them."],
  ["How do I find a business?", "Type what you need (a dentist, a salon, AC repair) and a city into the search box, or browse the categories. You can open a listing to call, message on WhatsApp, get directions or send an inquiry."],
  ["How do I add my business?", "Create an account, choose Add a business and fill in five short steps: basics, location, services and hours, photos and contact, then a preview. Our team reviews a new listing before it goes live."],
  ["What does the Verified badge mean?", "A listing gets the Verified badge after the owner confirms their email and our team checks a GST number or an address proof."],
  ["Does Lokal Lens take bookings or payments?", "No. Lokal Lens shows businesses so customers can find them. Customers contact the business directly, and bookings and payments happen between them."],
  ["How do I contact the Lokal Lens team?", `Use the contact page at lokallens.co/contact, or email ${CONTACT.email}.`],
];

export default function AboutPage() {
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "AboutPage", "@id": absoluteSiteUrl("/about#page"), url: absoluteSiteUrl("/about"), name: "About Lokal Lens", isPartOf: { "@id": absoluteSiteUrl("/#website") }, about: { "@id": absoluteSiteUrl("/#organization") }, inLanguage: "en-IN" },
      { "@type": "FAQPage", "@id": absoluteSiteUrl("/about#faq"), mainEntity: faqs.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) },
    ],
  };
  return (
    <main className="min-h-screen bg-[#f1f1ee] text-[#101115]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(schema) }} />
      <SiteHeader variant="compact" />
      <article className="mx-auto flex max-w-[860px] flex-col gap-8 px-4 py-8 md:py-12">
        <header className="flex flex-col gap-3">
          <p className="font-eyebrow text-[#002fa7]">About</p>
          <h1 className="text-[32px] font-semibold leading-10 tracking-[-0.02em]">About Lokal Lens</h1>
          <p className="text-[17px] leading-7 text-[#4a4c55]">{BRAND.description}</p>
        </header>

        <section className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-5 md:p-6" aria-labelledby="what">
          <h2 id="what" className="text-[20px] font-semibold leading-7 tracking-[-0.01em]">What you can do here</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-6 text-[#4a4c55]">
            <li>Search local businesses by category and city across India.</li>
            <li>Compare phone numbers, photos, services, opening hours, offers and customer reviews on one page.</li>
            <li>Call, message on WhatsApp, get directions or send an inquiry to a business.</li>
            <li>Add your own business, keep its details up to date and reply to your customers&rsquo; reviews and inquiries.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="faq">
          <h2 id="faq" className="text-[20px] font-semibold leading-7 tracking-[-0.01em]">Questions and answers</h2>
          <dl className="flex flex-col gap-3">
            {faqs.map(([question, answer]) => (
              <div key={question} className="rounded-[14px] border border-[#dcdbd5] bg-white p-4">
                <dt className="font-display text-[15px] font-semibold leading-6">{question}</dt>
                <dd className="mt-1 text-[15px] leading-6 text-[#4a4c55]">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col gap-2 rounded-[16px] bg-[#e6ebf7] p-5 md:p-6" aria-labelledby="name">
          <h2 id="name" className="text-[16px] font-semibold leading-6">The name</h2>
          <p className="text-[14px] leading-6 text-[#4a4c55]">The site is called Lokal Lens and lives at <strong className="font-semibold text-[#101115]">lokallens.co</strong>. People also write it LokalLens. It is a local business directory. It is not the same thing as products that have a similar name, such as a document scanning app or a tool for local government meetings.</p>
        </section>

        <p className="text-[14px] leading-6 text-[#4a4c55]">
          Ready to look around? <Link href="/directory" className="font-medium text-[#002fa7] hover:underline">Browse all businesses</Link>, see the <Link href="/categories" className="font-medium text-[#002fa7] hover:underline">categories</Link> or <Link href="/contact" className="font-medium text-[#002fa7] hover:underline">contact our team</Link>. We are based in {CONTACT.address.city}, {CONTACT.address.region}.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
