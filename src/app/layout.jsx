import { DM_Mono, DM_Sans, Newsreader, Poppins } from "next/font/google";
import "./globals.css";
import LocationPermissionOnEntry from "@/components/LocationPermissionOnEntry";
import { ConfirmProvider } from "@/components/ConfirmProvider";
import NavigationProgress from "@/components/NavigationProgress";
import { SITE_URL } from "@/lib/site-url";
import { getCityCategories } from "@/lib/api";
import { footerLinks } from "@/lib/footer-links";
import { FooterDataProvider } from "@/components/ds/FooterData";
import { BRAND } from "@/lib/brand";
import { CONTACT } from "@/lib/company";
import { jsonLdString } from "@/lib/business-schema";

// Fonts from the Lokal Lens Figma foundations: Poppins (headings/UI), DM Sans (body), DM Mono (labels), Newsreader Italic (editorial).
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins", display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap", axes: ["opsz"] });
const dmMono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-dm-mono", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader", display: "swap", axes: ["opsz"] });


export const viewport = { themeColor: "#002fa7", width: "device-width", initialScale: 1 };

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Lokal Lens | Find Trusted Local Businesses Near You",
  description: "Search local businesses across India by category and city. Compare verified listings, phone numbers, photos, hours and reviews on Lokal Lens.",
  applicationName: "Lokal Lens",
  manifest: "/manifest.webmanifest",
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  formatDetection: { telephone: false },
  openGraph: { type: "website", siteName: "Lokal Lens", locale: "en_IN", title: "Lokal Lens | Find Trusted Local Businesses Near You", description: "Search local businesses across India by category and city. Compare verified listings, phone numbers, photos, hours and reviews." },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
};

// Tells search engines and AI assistants what this site is and what its name is.
const siteSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: BRAND.name, alternateName: BRAND.alternateNames, url: `${SITE_URL}/`,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon.png`, width: 192, height: 192 }, description: BRAND.description, slogan: BRAND.tagline, areaServed: { "@type": "Country", name: "India" },
      email: CONTACT.email, address: { "@type": "PostalAddress", streetAddress: CONTACT.address.street, addressLocality: CONTACT.address.city, addressRegion: CONTACT.address.region, addressCountry: CONTACT.address.country },
      ...(BRAND.sameAs.length ? { sameAs: BRAND.sameAs } : {}),
    },
    {
      "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: BRAND.name, alternateName: BRAND.alternateNames, description: BRAND.description, inLanguage: "en-IN", publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/directory?q={search_term_string}` }, "query-input": "required name=search_term_string" },
    },
  ],
};

export default async function RootLayout({ children }) {
  const { items: cityCategories = [] } = await getCityCategories();
  return (
    <html
      lang="en-IN"
      className={`${poppins.variable} ${dmSans.variable} ${dmMono.variable} ${newsreader.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Listing photos load from these hosts; connecting early makes the first image appear sooner. */}
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(siteSchema) }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ConfirmProvider>
          <NavigationProgress />
          <LocationPermissionOnEntry />
          <FooterDataProvider value={footerLinks(cityCategories)}>{children}</FooterDataProvider>
        </ConfirmProvider>
      </body>
    </html>
  );
}
