import { categoryListingPath } from "@/lib/directory-data";
import { groupByCity } from "@/lib/seo";

/** The footer's link rows, built from the city + category pairs that have listings (nothing leads to an empty page). */
export function footerLinks(pairs = []) {
  const cities = [...groupByCity(pairs).values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const link = (pair) => [`${pair.categoryName} in ${pair.city}`, categoryListingPath(pair.city, { slug: pair.categorySlug, _id: pair.categoryId })];
  // Narrow searches ("Dentists in Noida") first, then the broader ones, busiest first.
  const ranked = [...pairs].sort((a, b) => Number(Boolean(b.parentId)) - Number(Boolean(a.parentId)) || b.count - a.count || a.categoryName.localeCompare(b.categoryName));
  const categories = new Map();
  for (const pair of pairs) if (!pair.parentId) categories.set(pair.categorySlug, { name: pair.categoryName, count: (categories.get(pair.categorySlug)?.count || 0) + pair.count });
  return {
    searches: ranked.slice(0, 24).map(link),
    categories: [...categories.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 18).map(([slug, item]) => [item.name, `/categories#cat-${slug}`]),
    cities: cities.slice(0, 20).map((city) => [city.name, `/${city.slug}`]),
  };
}
