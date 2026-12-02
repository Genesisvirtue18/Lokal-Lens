import { notFound, permanentRedirect } from "next/navigation";
import DirectoryPage from "@/app/directory/page";
import { getCategories, getBusiness, getCityCategories } from "@/lib/api";
import { groupByCity, isThinPage, pageTitle } from "@/lib/seo";
import { absoluteSiteUrl } from "@/lib/business-schema";
import { businessDetailPath, categoryListingPath } from "@/lib/directory-data";

function displayWords(value = "") {
  return value.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export async function generateMetadata({ params, searchParams }) {
  const { city, term, entry } = await params;
  const query = await searchParams;
  const hasCoordinates = query?.lat !== undefined || query?.lng !== undefined;
  const termSlug = term.toLowerCase();
  // The old business address (without the category) only forwards, so it needs no details of its own.
  if (entry.endsWith("_BZDET")) return {};
  const { items = [] } = await getCategories({ limit: 100 });
  const category = items.find((item) => item.slug === termSlug);
  const categoryName = category?.name || displayWords(term);
  // The city's real spelling (Göteborg, not "Goteborg") comes from its listings; the address only has the plain-letter form.
  const { items: pairs = [] } = await getCityCategories();
  const cityEntry = groupByCity(pairs).get(String(city).toLowerCase());
  const cityName = cityEntry?.name || displayWords(city);
  const pair = cityEntry?.all.find((item) => item.categorySlug === termSlug);
  const thin = Boolean(pair) && isThinPage(pair.count);
  const title = pageTitle(`${categoryName} in ${cityName}`);
  const description = `Find ${categoryName.toLowerCase()} in ${cityName}. Compare local listings with phone numbers, addresses, photos and opening hours on Lokal Lens.`;
  return {
    title,
    description,
    openGraph: { type: "website", title, description, images: [absoluteSiteUrl("/opengraph-image")] },
    alternates: category ? { canonical: absoluteSiteUrl(categoryListingPath(cityName, category)) } : undefined,
    ...(!category || hasCoordinates || thin ? { robots: { index: false, follow: Boolean(category) } } : {}),
  };
}

export default async function SeoDirectoryRoute({ params, searchParams }) {
  const { city, term, entry } = await params;
  const termSlug = term.toLowerCase();
  // Old business links (/city/name/id) lead to the new address, which includes the category, with a permanent redirect.
  if (entry.endsWith("_BZDET")) {
    const business = await getBusiness(termSlug);
    if (!business) notFound();
    permanentRedirect(businessDetailPath(business));
  }
  if (!entry.startsWith("nct-")) notFound();
  // A category page exists only for a city that really has listings in that category, at the address built from the category id.
  const { items: pairs = [] } = await getCityCategories();
  const cityEntry = groupByCity(pairs).get(String(city).toLowerCase());
  const pair = cityEntry?.all.find((item) => item.categorySlug === termSlug);
  if (!pair) notFound();
  const canonical = categoryListingPath(cityEntry.name, { slug: pair.categorySlug, _id: pair.categoryId });
  if (decodeURIComponent(canonical).toLowerCase() !== decodeURIComponent(`/${city}/${term}/${entry}`).toLowerCase()) permanentRedirect(canonical);
  return <DirectoryPage searchParams={searchParams} routeCity={city} routeCityName={cityEntry.name} routeCategory={termSlug} />;
}
