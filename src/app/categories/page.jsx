import Link from "next/link";
import { CategoryIcon } from "@/lib/category-icons";
import { ChevronDown, Search } from "lucide-react";
import { getCategories, getBusinessCities, getCityCategories } from "@/lib/api";
import { categoryListingPath, toSeoSlug } from "@/lib/directory-data";
import SiteHeader from "@/components/ds/SiteHeader";
import SiteFooter from "@/components/ds/SiteFooter";
import { Eyebrow, cx, fieldClass, labelClass } from "@/components/ds";

export const metadata = { title: "All Business Categories | Lokal Lens", description: "Browse every kind of local business by category: doctors, salons, restaurants, repair services, schools and more.", alternates: { canonical: "/categories" } };

const idOf = (value) => String(typeof value === "object" ? value?._id || value?.id || "" : value || "");
// How many subcategories a card shows before "Show all". The rest stay in the page (search engines still see their links).
const FIRST = 8;
// Two equal columns, so every card is the same height whatever the names are.
const chip = "flex min-h-12 items-center justify-center rounded-[12px] border border-[#dcdbd5] bg-white px-3 py-1.5 text-center font-display text-[13px] font-medium leading-[18px] transition-colors hover:border-[#002fa7] hover:text-[#002fa7]";

export default async function CategoriesPage({ searchParams }) {
  const params = await searchParams;
  const search = String(params?.search || "").trim();
  const [{ items = [] }, { items: cities = [] }] = await Promise.all([getCategories({ limit: 100 }), getBusinessCities()]);
  const rootCategories = items.filter((item) => !item.parentCategory);
  const term = search.toLowerCase();
  const matches = (item) => `${item.name} ${item.description || ""}`.toLowerCase().includes(term);
  const groups = rootCategories.map((category) => {
    const all = items.filter((item) => idOf(item.parentCategory) === idOf(category));
    // A search that names the main category shows everything in it; otherwise only the matching subcategories.
    const children = !term || matches(category) ? all : all.filter(matches);
    return { ...category, children, found: !term || matches(category) || children.length > 0 };
  }).filter((category) => category.found);
  const cityNames = [...new Set(cities.map((item) => (typeof item === "string" ? item : item.name)).filter(Boolean))];
  const requestedCity = String(params?.city || "");
  const cityName = cityNames.find((name) => name.toLowerCase() === requestedCity.toLowerCase()) || "";
  const cityQuery = cityName ? `&city=${encodeURIComponent(cityName)}` : "";
  const cityPairs = cityName ? ((await getCityCategories()).items || []).filter((pair) => pair.city.toLowerCase() === cityName.toLowerCase()) : [];
  const link = (category) => (cityPairs.some((pair) => pair.categorySlug === category.slug)
    ? categoryListingPath(cityName, category)
    : `/directory?category=${encodeURIComponent(category.slug || category.name)}${cityQuery}`);

  return (
    <main className="min-h-screen bg-[#f1f1ee] text-[#101115]">
      <SiteHeader variant="desktop" active="categories" cities={cityNames} city={cityName} cityBasePath="/categories" />
      <section className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 pb-6 pt-10 md:px-8 lg:px-[72px] lg:pt-14">
        <Eyebrow>All categories</Eyebrow>
        <h1 className="text-[32px] font-semibold leading-10 tracking-[-0.0341em] md:text-[44px] md:leading-[52px]">Every kind of local business</h1>
        <p className="font-serif text-[18px] leading-7 text-[#4a4c55] md:text-[20px]">Pick a category to see businesses{cityName ? ` in ${cityName}` : " across all cities"}. Change the city at the top.</p>
        <form action="/categories" method="get" className="mt-3 flex max-w-[480px] flex-col gap-1.5">
          {cityName && <input type="hidden" name="city" value={cityName} />}
          <label htmlFor="category-search" className={labelClass}>Filter categories</label>
          <span className="relative block"><Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4a4c55]" aria-hidden="true" /><input id="category-search" name="search" defaultValue={search} placeholder="e.g. tailor, dentist, car wash" className={cx(fieldClass, "pl-11")} /></span>
        </form>
      </section>

      {!term && groups.length > 1 && (
        <nav aria-label="Jump to a category" className="mx-auto max-w-[1440px] px-4 pb-2 md:px-8 lg:px-[72px]">
          <ul className="flex gap-2 overflow-x-auto pb-2 md:flex-wrap md:overflow-visible">
            {groups.map((category) => <li key={idOf(category)} className="shrink-0"><a href={`#cat-${category.slug}`} className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-[#dcdbd5] bg-white px-3.5 font-display text-[13px] font-medium transition-colors hover:border-[#002fa7] hover:text-[#002fa7]"><span className="text-[#002fa7]"><CategoryIcon icon={category.icon} name={category.name} size={16} /></span>{category.name}</a></li>)}
          </ul>
        </nav>
      )}

      <section className="mx-auto max-w-[1440px] px-4 pb-20 pt-4 md:px-8 lg:px-[72px]">
        <div className="category-grid grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((category) => {
            const shown = term ? category.children : category.children.slice(0, FIRST);
            const rest = term ? [] : category.children.slice(FIRST);
            return (
              <article key={idOf(category)} id={`cat-${category.slug}`} style={{ scrollMarginTop: 100 }} className="flex flex-col gap-4 rounded-[16px] border border-[#dcdbd5] bg-white p-5">
                <Link href={link(category)} className="flex items-center gap-3 hover:text-[#002fa7]">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-[#f1f1ee] text-[#002fa7]"><CategoryIcon icon={category.icon} name={category.name} size={22} /></span>
                  <h2 className="font-display text-[18px] font-semibold leading-[26px] tracking-[-0.0111em]">{category.name}</h2>
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  {shown.map((child) => <Link key={idOf(child)} href={link(child)} className={chip}>{child.name}</Link>)}
                  {!category.children.length && <Link href={link(category)} className={chip}>Browse {category.name}</Link>}
                </div>
                {rest.length > 0 && (
                  <details className="group mt-auto">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 py-1 font-display text-[14px] font-medium text-[#002fa7] hover:underline">
                      <span className="group-open:hidden">Show all {category.children.length}</span><span className="hidden group-open:inline">Show fewer</span>
                      <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div className="mt-3 grid grid-cols-2 gap-2">{rest.map((child) => <Link key={idOf(child)} href={link(child)} className={chip}>{child.name}</Link>)}</div>
                  </details>
                )}
              </article>
            );
          })}
        </div>
        {!groups.length && (
          <div className="rounded-[16px] border border-[#dcdbd5] bg-white px-5 py-14 text-center"><p className="text-[16px] font-semibold">No categories match “{search}”</p><Link href="/categories" className="mt-3 inline-block text-[14px] font-medium text-[#002fa7]">Clear search</Link></div>
        )}
      </section>
      {cityNames.length > 0 && (
        <section aria-labelledby="by-city" className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 pb-16 md:px-8 lg:px-[72px]">
          <h2 id="by-city" className="text-[24px] font-semibold leading-8 tracking-[-0.0208em]">Browse by city</h2>
          <ul className="flex flex-wrap gap-2">{cityNames.map((name) => <li key={name}><Link href={`/${toSeoSlug(name)}`} className="inline-flex h-10 items-center rounded-full border border-[#dcdbd5] bg-white px-4 font-display text-[14px] font-medium hover:border-[#002fa7] hover:text-[#002fa7]">Businesses in {name}</Link></li>)}</ul>
        </section>
      )}
      <SiteFooter />
    </main>
  );
}
