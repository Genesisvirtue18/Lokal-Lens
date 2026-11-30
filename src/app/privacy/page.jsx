import SupportingFooter from "@/components/SupportingFooter";
import SiteHeader from "@/components/ds/SiteHeader";

export const metadata = {
  title: "Privacy Policy | Lokal Lens",
  description: "Learn how Lokal Lens collects, uses, and protects personal information.",
  alternates: { canonical: "/privacy" },
};

const sections = [
  {
    title: "Information we collect",
    paragraphs: [
      "When you create or use an account, we may process your name, email address, phone number, account credentials, and account activity. Passwords are stored as password hashes, not as plain text.",
      "If you create or manage a business listing, we process the information you provide, which may include the business name, description, address, location, contact details, services, opening hours, photos, and related listing content. Published listing details are visible to the public.",
      "If you send an inquiry through a business profile, we collect the name and phone number you provide, along with any optional email or service selection and your message. The inquiry is stored in the platform and made available to the owner of the business you contacted.",
      "If you choose to use location features, your browser may ask for permission to provide your device location. With permission, Lokal Lens uses coordinates to help find nearby businesses and may save them in your browser storage for later visits. You can remove saved location data from your browser storage or revoke location permission in your browser settings.",
      "We also receive technical information needed to operate and protect the service, such as request, device, and security information handled by our application and infrastructure.",
    ],
  },
  {
    title: "How we use information",
    paragraphs: [
      "We use information to provide business search and discovery, create and manage listings, operate accounts and dashboards, respond to requests, improve reliability, and protect the service from abuse.",
      "If a business owner provides a Google Place ID, we use it to request available rating and review information from Google Places when a visitor opens that business profile. We store the Place ID and its name-and-address match state, but Google review text is not stored in the business database.",
    ],
  },
  {
    title: "When information is shared",
    paragraphs: [
      "Business information that you publish is shared publicly so people can discover and contact the business. Do not include personal or confidential information in a public listing unless you intend it to be public.",
      "We use service providers to host and operate the platform, store application data, process images, and support location or Google Places features. Google may process Place IDs and the requested listing data under its own terms and privacy practices.",
      "We may also disclose information when required by law, to protect users and the service, or as part of a business transfer. We do not sell personal information.",
    ],
  },
  {
    title: "Storage, security, and retention",
    paragraphs: [
      "Account session tokens and saved location preferences may be stored in your browser. You can sign out to clear the app's local session and clear browser storage to remove locally saved preferences.",
      "We use reasonable safeguards designed to protect information. No website or storage system can be guaranteed completely secure.",
      "Google rating and review content is cached temporarily in server memory to reduce repeat requests and is not saved in Lokal Lens business records.",
      "We retain information for as long as needed to provide the service, meet legal obligations, resolve disputes, and enforce our agreements. Public listing information may remain visible until it is changed, unpublished, or removed.",
    ],
  },
  {
    title: "Your choices and requests",
    paragraphs: [
      "You can choose whether to grant location permission, and you can manage listing information through the available owner tools. Depending on where you live, you may have rights to access, correct, delete, or restrict certain personal information. Contact us to submit a privacy request.",
    ],
  },
  {
    title: "Children and external services",
    paragraphs: [
      "Lokal Lens is a business discovery and management service, not a service directed to children. Some features link to or rely on external services; their own terms and privacy policies apply when you use them.",
    ],
  },
  {
    title: "Changes and contact",
    paragraphs: [
      "We may update this policy as the service changes. The effective date above indicates when this version was published. For questions or privacy requests, contact us through the contact links on the Lokal Lens website.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <><main className="min-h-screen bg-[#f7f7f4] text-[#101115]">
      <SiteHeader />

      <article className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#002fa7]">Lokal Lens</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-[#4a4c55]">Effective date: October 27, 2026</p>
        <p className="mt-6 leading-7 text-[#4a4c55]">
          This policy explains how Lokal Lens handles information when you browse local businesses,
          create an account, or manage a business listing.
        </p>

        <div className="mt-8 space-y-8">
          {sections.map(({ title, paragraphs }) => (
            <section key={title}>
              <h2 className="text-xl font-semibold text-[#101115]">{title}</h2>
              <div className="mt-3 space-y-3">
                {paragraphs.map((paragraph) => (
                  <p key={paragraph} className="leading-7 text-[#4a4c55]">{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-10 border-t border-[#e4e3de] pt-5 text-sm leading-6 text-[#4a4c55]">
          This policy describes the service at a general level and is not legal advice. Please review
          it for your organization and applicable privacy requirements before publication.
        </p>
      </article>
    </main><SupportingFooter/></>
  );
}
