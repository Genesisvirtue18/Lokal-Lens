import { DM_Mono, DM_Sans, Newsreader, Poppins } from "next/font/google";
import "./globals.css";
import LocationPermissionOnEntry from "@/components/LocationPermissionOnEntry";
import { ConfirmProvider } from "@/components/ConfirmProvider";
import NavigationProgress from "@/components/NavigationProgress";
import { SITE_URL } from "@/lib/site-url";
import { getCityCategories } from "@/lib/api";
import { footerLinks } from "@/lib/footer-links";
import { FooterDataProvider } from "@/components/ds/FooterData";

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
