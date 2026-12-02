// The one public address of the site. Canonical links, the sitemap, robots.txt, share previews and shared listing links use it.
export const MAIN_SITE_URL = "https://lokallens.co";

const configured = (process.env.NEXT_PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");

// On a live build a Vercel address (or nothing, or a leftover localhost) must never be announced as the site's address:
// search engines would then rank that copy instead of the real domain.
const usableLive = configured && !/(\.vercel\.app|\/\/localhost|\/\/127\.0\.0\.1)(:\d+)?$/i.test(configured);

export const SITE_URL = process.env.NODE_ENV === "production"
  ? (usableLive ? configured : MAIN_SITE_URL)
  : configured || "http://localhost:3000";

// The designed landing page. lokallens.co itself opens the all-businesses page (see next.config.ts), so this page has its own address.
export const LANDING_PATH = "/local-business-directory";
