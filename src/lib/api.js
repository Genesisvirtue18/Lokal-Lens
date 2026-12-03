const baseUrl = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000/api/v1")).replace(/\/$/, "");

async function request(path, query = {}, options = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== "") params.set(key, value); });
  try {
    const fetchOptions = query.lat !== undefined || options.cache ? {} : { next: { revalidate: 60 } };
    const response = await fetch(`${baseUrl}${path}${params.size ? `?${params}` : ""}`, { ...fetchOptions, ...options, signal: options.signal || AbortSignal.timeout(8000) });
    if (!response.ok) return {};
    const body = await response.json();
    return body.data || {};
  } catch { return {}; }
}

export const getBusinesses = (query) => request("/businesses", query);
export const getCategoryTree = (query) => request("/categories/tree", query);
// Every active category as one flat list (parents first, each followed by its subcategories). The tree has no page limit.
export const getCategories = async () => {
  const { items = [] } = await getCategoryTree({ lite: 1 }); // names, addresses and icons only
  return { items: items.flatMap(({ children = [], ...root }) => [root, ...children.map((child) => ({ ...child, children: undefined }))]) };
};
export const getCities = (query) => request("/locations/cities", query);
export const getBusinessCities = () => request("/locations/business-cities");
export const getCityCategories = () => request("/locations/city-categories", {}, { next: { revalidate: 600 } });
export async function getBusiness(slug) { const { item } = await request(`/businesses/${encodeURIComponent(slug)}`, {}, { next: { revalidate: 120 } }); return item; }
export async function getGoogleReviews(id, signal, ratingOnly = false) {
  const mode = ratingOnly ? "?mode=rating" : "";
  const response = await fetch(`${baseUrl}/businesses/${encodeURIComponent(id)}/google-reviews${mode}`, { cache: "no-store", signal: signal || AbortSignal.timeout(10000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Unable to load Google review information");
  return body.data?.google;
}
const VIEW_WINDOW_MS = 30 * 60 * 1000;
export async function recordBusinessView(id) {
  // One view per browser per business every 30 minutes, so refreshing the page does not inflate the count.
  try {
    const key = `ll_viewed_${id}`;
    const last = Number(sessionStorage.getItem(key) || 0);
    if (last && Date.now() - last < VIEW_WINDOW_MS) return null;
    sessionStorage.setItem(key, String(Date.now()));
  } catch { /* private mode: count normally */ }
  let token = "";
  try { token = localStorage.getItem("directflow_access_token") || ""; } catch { /* no token */ }
  const response = await fetch(`${baseUrl}/businesses/${encodeURIComponent(id)}/views`, { method: "POST", cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(8000) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Unable to record this profile view");
  return body.data;
}
export async function submitBusinessLead(id, payload) {
  // Anyone can send an inquiry. When signed in, the form is pre-filled with the account details and the inquiry is linked to the account.
  let token = "";
  try { token = localStorage.getItem("directflow_access_token") || ""; } catch { /* no token */ }
  const response = await fetch(`${baseUrl}/businesses/${encodeURIComponent(id)}/leads`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Unable to send your inquiry");
  return body.data;
}
export const getOffers = (query) => request("/offers", query);
export const getFacets = (query) => request("/businesses/facets", query);
