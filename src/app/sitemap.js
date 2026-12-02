import { getBusinesses, getCityCategories } from "@/lib/api";
import { absoluteSiteUrl } from "@/lib/business-schema";
import { businessDetailPath, categoryListingPath } from "@/lib/directory-data";
import { groupByCity, isThinPage } from "@/lib/seo";
import { LANDING_PATH } from "@/lib/site-url";

// One URL per business, one landing page per city + category pair that has listings, and one hub page per city.
// A single sitemap holds up to 50,000 URLs. Past that, split it with generateSitemaps (see Next.js docs) and list the parts in robots.txt.
export const revalidate = 600; // new city and category pages show up within ten minutes, like the pages themselves
const PAGE_SIZE = 100;
const MAX_PAGES = 450;

export default async function sitemap() {
  const entries = [
    { url: absoluteSiteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteSiteUrl(LANDING_PATH), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteSiteUrl("/categories"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteSiteUrl("/offers"), changeFrequency: "daily", priority: 0.6 },
    { url: absoluteSiteUrl("/quote"), changeFrequency: "monthly", priority: 0.5 },
    { url: absoluteSiteUrl("/contact"), changeFrequency: "yearly", priority: 0.4 },
    { url: absoluteSiteUrl("/about"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteSiteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteSiteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
  ];

  const { items: pairs = [] } = await getCityCategories();
  for (const city of groupByCity(pairs).values()) {
    const lastModified = city.updatedAt ? new Date(city.updatedAt) : undefined;
    if (!isThinPage(city.total)) entries.push({ url: absoluteSiteUrl(`/${city.slug}`), lastModified, changeFrequency: "daily", priority: 0.85 });
    // Pages with a single listing are kept out of the sitemap (and marked noindex on the page itself).
    for (const pair of city.all.filter((item) => !isThinPage(item.count))) entries.push({ url: absoluteSiteUrl(categoryListingPath(city.name, { slug: pair.categorySlug, _id: pair.categoryId })), lastModified: pair.updatedAt ? new Date(pair.updatedAt) : undefined, changeFrequency: "daily", priority: 0.8 });
  }

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { items = [], pagination } = await getBusinesses({ page, limit: PAGE_SIZE, sort: "newest" });
    for (const business of items) entries.push({ url: absoluteSiteUrl(businessDetailPath(business)), lastModified: business.updatedAt ? new Date(business.updatedAt) : undefined, changeFrequency: "weekly", priority: 0.7 });
    const totalPages = pagination?.totalPages ?? (items.length < PAGE_SIZE ? page : page + 1);
    if (items.length < PAGE_SIZE || page >= totalPages) break;
  }
  return entries;
}
