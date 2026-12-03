"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronDown, Heart, LayoutDashboard, LayoutGrid, LogIn, Loader2, LogOut, MapPin, Menu, MessageCircleQuestion, Plus, Search, Store, Tag, User, X } from "lucide-react";
import { BarContainer, Button, IconButton, Logo, cx } from "@/components/ds";
import CityField from "@/components/CityField";
import { authedFetch, logout as endSession } from "@/dashboard/api";

// Header: Figma "Brand, header & footer / Header".
//  variant="desktop"  80px bar, logo + primary nav + location selector + Saved + Add Your Business + Sign In
//  variant="compact"  76px bar, logo + inline search + nav + actions (directory, profile)
// Below 1024px it becomes the 64px mobile bar with Search and Menu.
const browseItems = [["Explore businesses", "/directory", "explore", Store], ["Categories", "/categories", "categories", LayoutGrid]];
const moreItems = [["Get quotes", "/quote", "quote", MessageCircleQuestion], ["Offers near you", "/offers", "offers", Tag], ["Ask Lokal", "/ask", "ask", MessageCircleQuestion], ["Saved businesses", "/saved", "saved", Heart]];

const subscribe = (callback) => { window.addEventListener("storage", callback); return () => window.removeEventListener("storage", callback); };
const readSignedIn = () => { try { return Boolean(localStorage.getItem("directflow_access_token")); } catch { return false; } };
const apiUrl = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000/api/v1")).replace(/\/$/, "");
const dashboardHref = (role) => role === "customer" ? "/account" : ["admin", "super_admin"].includes(role) ? "/admin" : "/business-owner";
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

// Account / More menu. Signed out: "More" (Saved, Offers, Ask Lokal, Sign in). Signed in: the person's name, with Dashboard and Log out too.
function MoreMenu({ active, signedIn }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const box = useRef(null);
  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    authedFetch(`${apiUrl}/auth/me`).then(async (res) => { if (!res.ok) return; const body = await res.json(); if (live) { setName(body.data?.user?.name || ""); setRole(body.data?.user?.role || ""); } }).catch(() => {});
    return () => { live = false; };
  }, [signedIn]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    const key = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [open]);
  const logout = async () => { try { await endSession(); } catch { /* the local sign-in is cleared anyway */ } window.dispatchEvent(new Event("storage")); window.location.href = "/"; };
  const items = [...(signedIn ? [[role === "customer" ? "My account" : "Dashboard", dashboardHref(role), "dashboard", LayoutDashboard]] : []), ...browseItems, ...moreItems, ...(signedIn ? [] : [["Sign in", "/login", "login", LogIn]])];
  const current = items.some(([, , key]) => key === active);
  const first = signedIn ? name.split(/\s+/)[0] : "";
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} className={cx("flex h-11 items-center gap-2 rounded-[12px] px-3 font-display text-[15px] font-medium leading-5 transition-colors hover:bg-[#e6ebf7]", open && "bg-[#e6ebf7]", current || open ? "text-[#002fa7]" : "text-[#101115]")}>
        {signedIn && <span className="grid h-7 w-7 place-items-center rounded-full bg-[#002fa7] text-[12px] font-semibold text-white">{name ? initials(name) : <User size={14} aria-hidden="true" />}</span>}
        <span className="max-w-[110px] truncate">{signedIn ? first || "Account" : "More"}</span>
        <ChevronDown size={16} className={cx("transition", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[52px] z-50 w-[250px] rounded-[16px] border border-[#dcdbd5] bg-white p-2 shadow-[0_8px_24px_rgba(16,17,21,.12)]">
          {signedIn && <div className="px-3 pb-2 pt-1.5"><p className="truncate font-display text-[15px] font-semibold">{name || "Your account"}</p><p className="text-[12px] text-[#6e7079]">Signed in</p></div>}
          {items.map(([label, href, key, Icon]) => <Link key={key} href={href} role="menuitem" onClick={() => setOpen(false)} className={cx("flex h-11 items-center gap-3 rounded-[10px] px-3 font-display text-[14px] font-medium hover:bg-[#f1f1ee]", active === key ? "bg-[#e6ebf7] text-[#002fa7]" : "text-[#101115]")}><Icon size={18} aria-hidden="true" />{label}</Link>)}
          {signedIn && <><div className="my-1 h-px bg-[#ecebe7]" /><button type="button" role="menuitem" onClick={logout} className="flex h-11 w-full items-center gap-3 rounded-[10px] px-3 font-display text-[14px] font-medium text-[#b42318] hover:bg-[#fff6f5]"><LogOut size={18} aria-hidden="true" />Log out</button></>}
        </div>
      )}
    </div>
  );
}

function InlineSearch({ query = "", city = "", cities = [] }) {
  const form = useRef(null);
  const input = useRef(null);
  const timer = useRef(null);
  const sent = useRef(query);
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(query);
  // On the directory page the results follow what is typed. Anywhere else the Search button opens the directory.
  const live = pathname === "/directory";

  // The address changed from outside (back button, a category link): show it in the box. Our own updates are skipped, so typing is never overwritten.
  useEffect(() => { if (query !== sent.current) { sent.current = query; setText(query); } }, [query]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(over = {}) {
    if (!live || !form.current) return;
    clearTimeout(timer.current);
    const data = new FormData(form.current);
    const q = String(over.q ?? data.get("q") ?? "").trim();
    const c = String(over.city ?? data.get("city") ?? "").trim();
    const params = new URLSearchParams(window.location.search);
    if (q) params.set("q", q); else params.delete("q");
    if (c) params.set("city", c); else params.delete("city");
    params.delete("page");
    sent.current = q;
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `/directory?${qs}` : "/directory", { scroll: false }));
  }
  function onType(event) {
    const value = event.target.value;
    setText(value);
    if (!live) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value }), 350);
  }
  function clearText() {
    flushSync(() => setText(""));
    input.current?.focus();
    if (live) apply({ q: "" }); else if (query) form.current?.requestSubmit();
  }
  function onSubmit(event) { if (live) { event.preventDefault(); apply(); } }

  return (
    <form ref={form} action="/directory" method="get" role="search" onSubmit={onSubmit} className="flex h-12 w-full items-center rounded-full border border-[#bdbcb5] bg-white pl-4 pr-1.5 transition-shadow focus-within:border-[#002fa7] focus-within:ring-2 focus-within:ring-[#002fa7]/20">
      <Search size={18} className="shrink-0 text-[#002fa7]" aria-hidden="true" />
      <input ref={input} name="q" value={text} onChange={onType} placeholder="Search" aria-label="Search for a business or service" autoComplete="off" className="ml-[10px] min-w-0 flex-1 bg-transparent text-[16px] leading-6 text-[#101115] outline-none placeholder:text-[#6e7079]" />
      {text ? <button type="button" onClick={clearText} aria-label="Clear search" title="Clear search" className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[#6e7079] transition-colors hover:bg-[#ecebe7] hover:text-[#101115]"><X size={14} aria-hidden="true" /></button> : null}
      <span className="mx-2 h-5 w-px shrink-0 bg-[#dcdbd5]" aria-hidden="true" />
      <span className="flex shrink-0 items-center" style={{ gap: 6 }}>
        <MapPin size={16} className="shrink-0 text-[#002fa7]" aria-hidden="true" />
        <CityField key={city} name="city" defaultValue={city} cities={cities} width="clamp(96px, 9vw, 140px)" className="gap-1" inputClassName="text-[16px] text-[#101115]" clearable onCommit={live ? (next) => apply({ city: next }) : undefined} />
      </span>
      <button type="submit" aria-busy={pending} className="ml-2 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#002fa7] px-4 font-display text-[14px] font-medium text-white transition-colors hover:bg-[#00248a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#002fa7]/40 focus-visible:ring-offset-2">{pending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Search size={15} className="sm:hidden" aria-hidden="true" />}<span className="hidden sm:inline">{pending ? "Searching" : "Search"}</span><span className="sr-only sm:hidden">Search</span></button>
    </form>
  );
}

// One header on every page. Desktop: logo, a centred search with city, then Categories, Add Your Business and Sign in (or the account menu).
// Phone and tablet: the logo and a menu button on top, the same search underneath, and everything else inside the menu.
export default function SiteHeader({ active = "", cities = [], city = "", query = "" }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const signedIn = useSyncExternalStore(subscribe, readSignedIn, () => false);
  const menuLinks = [...browseItems, ...moreItems].map(([label, href, key]) => [label, href, key]);
  menuLinks.push(signedIn ? ["My account", "/account", "dashboard"] : ["Sign in", "/login", "login"]);

  return (
    <header className="relative z-40 border-b border-[#dcdbd5] bg-[#f1f1ee] lg:sticky lg:top-0">
      <BarContainer>
        <div className="flex h-16 items-center gap-3 lg:h-20 lg:gap-6">
          <Link href="/" aria-label="Lokal Lens home" className="shrink-0"><Logo /></Link>

          <div className="hidden min-w-0 flex-1 justify-center lg:flex"><div className="w-full" style={{ maxWidth: 640 }}><InlineSearch query={query} city={city} cities={cities} /></div></div>

          <nav aria-label="Primary" className="ml-auto hidden shrink-0 items-center gap-2 lg:flex">
            <Link href={city ? `/directory?city=${encodeURIComponent(city)}` : "/directory"} aria-current={active === "explore" ? "page" : undefined} className={cx("flex h-10 items-center whitespace-nowrap rounded-[10px] px-3 font-display text-[15px] font-medium leading-5 transition-colors hover:bg-white", active === "explore" ? "text-[#002fa7]" : "text-[#101115]")}>All businesses</Link>
            <Link href="/categories" aria-current={active === "categories" ? "page" : undefined} className={cx("flex h-10 items-center whitespace-nowrap rounded-[10px] px-3 font-display text-[15px] font-medium leading-5 transition-colors hover:bg-white", active === "categories" ? "text-[#002fa7]" : "text-[#101115]")}>Categories</Link>
            <Button type="secondary" size="s" href="/add-business" icon={<Plus size={18} aria-hidden="true" />}>Add Your Business</Button>
            {signedIn ? <MoreMenu active={active} signedIn={signedIn} /> : <Button type="primary" size="s" href="/login">Sign in</Button>}
          </nav>

          <div className="ml-auto flex items-center lg:hidden">
            <IconButton label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} className="border-transparent bg-transparent" onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}</IconButton>
          </div>
        </div>

        <div className="pb-3 lg:hidden"><InlineSearch query={query} city={city} cities={cities} /></div>
      </BarContainer>

      {menuOpen && (
        <div className="border-t border-[#dcdbd5] bg-[#f1f1ee] lg:hidden">
          <BarContainer className="flex flex-col gap-1 py-3">
            {menuLinks.map(([label, href]) => <Link key={label} href={href} onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center border-b border-[#ecebe7] font-display text-[16px] font-medium text-[#101115] last:border-0">{label}</Link>)}
            <div className="pt-3"><Button type="primary" size="m" href="/add-business" className="w-full" icon={<Plus size={18} aria-hidden="true" />}>Add Your Business</Button></div>
          </BarContainer>
        </div>
      )}
    </header>
  );
}
