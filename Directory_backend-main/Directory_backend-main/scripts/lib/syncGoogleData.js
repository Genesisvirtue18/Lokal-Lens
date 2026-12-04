import { Business } from '../../src/models/Business.js';

// Makes listings carry exactly what the Google Business Profile copy (VPS) has: title, description, phone, website, address line, pincode,
// opening hours, ALL services, and the Google category names. Matched by Google Place ID. Nothing is cleaned or shortened.
// Kept as they are: our own categories, city and photos (city pages and search depend on them), and anything else on the listing.
export const FIELDS = ['name', 'description', 'phone', 'website', 'address', 'workingHours', 'services', 'serviceItems', 'googleCategories'];

const text = (value) => String(value ?? '').trim();
const show = (value) => JSON.stringify(value ?? '').slice(0, 60);
const norm = (value) => text(value).toLowerCase().replace(/[^a-z0-9]+/g, '');
const tail = (value) => String(value ?? '').replace(/\D/g, '').slice(-9);
const mobile = (value) => { let d = String(value ?? '').replace(/\D/g, ''); if (d.startsWith('91') && d.length === 12) d = d.slice(2); if (d.startsWith('0') && d.length === 11) d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : ''; };
const hoursKey = (list) => JSON.stringify((list || []).map((h) => [h.day, Boolean(h.isClosed), Boolean(h.is24Hours), h.opens || '', h.closes || '', h.breakStart || '', h.breakEnd || '']));
const itemsKey = (list) => JSON.stringify((list || []).map((i) => [i.name, i.description || '']));

/** What would change on one listing so it equals the truth. Returns { set, unset, changed: { field: [before, after] } }. */
export function planForListing(truth, doc) {
  const set = {}, unset = {}, changed = {};
  const note = (field, before, after) => { changed[field] = [before, after]; };

  if (text(truth.name) && text(doc.name) !== truth.name) { set.name = truth.name; note('name', doc.name, truth.name); }
  if (text(doc.description) !== text(truth.description)) { set.description = truth.description; note('description', text(doc.description).length, truth.description.length); }
  if (text(doc.website) !== text(truth.website) && text(truth.website)) { set.website = truth.website; note('website', doc.website, truth.website); }

  // Phone: only when the number really differs (a number written another way is the same number). A mobile goes in "phone"; any other number is the landline.
  if (tail(truth.phone) && tail(truth.phone) !== tail(doc.phone) && tail(truth.phone) !== tail(doc.landline)) {
    const m = mobile(truth.phone);
    if (m) { set.phone = m; note('phone', doc.phone, m); }
    else if (/^[0-9+\-\s()]{6,20}$/.test(truth.phone)) { set.landline = truth.phone; note('phone', doc.phone || doc.landline || '', `landline ${truth.phone}`); }
  }
  const extra = (truth.morePhones || []).map(mobile).find(Boolean);
  if (extra && extra !== tail(doc.phone) && tail(extra) !== tail(doc.alternatePhone) && !set.phone) { set.alternatePhone = extra; note('phone', doc.alternatePhone || '', `also ${extra}`); }

  // Address line exactly as Google writes it.
  const addr = doc.address || {};
  if (text(truth.addressLine1) && text(addr.addressLine1) !== truth.addressLine1) { set['address.addressLine1'] = truth.addressLine1; note('address', addr.addressLine1, truth.addressLine1); }
  if (text(truth.postalCode) && text(addr.postalCode) !== truth.postalCode) { set['address.postalCode'] = truth.postalCode; if (!changed.address) note('address', addr.postalCode, truth.postalCode); }
  // City and state as Google writes them. Only a difference in capital letters, or a state written in another script (the same state), is left alone.
  if (text(truth.city) && text(addr.city).toLowerCase() !== truth.city.toLowerCase()) { set['address.city'] = truth.city; note('address', `city ${addr.city}`, `city ${truth.city}`); }
  if (/^[ -~]+$/.test(text(truth.state)) && text(addr.state).toLowerCase() !== truth.state.toLowerCase()) { set['address.state'] = truth.state; if (!changed.address) note('address', `state ${addr.state}`, `state ${truth.state}`); }
  // Our extra area name is not part of Google's address, so it is taken off: the address then reads exactly like Google's.
  if (text(addr.locality) && text(truth.addressLine1)) { unset['address.locality'] = ''; if (!changed.address) note('address', `area "${addr.locality}" added by us`, '(taken off)'); }

  if (hoursKey(doc.workingHours) !== hoursKey(truth.workingHours || [])) { set.workingHours = truth.workingHours || []; note('workingHours', (doc.workingHours || []).length, (truth.workingHours || []).length); }
  if (JSON.stringify(doc.services || []) !== JSON.stringify(truth.services || [])) { set.services = truth.services; note('services', (doc.services || []).length, truth.services.length); }
  if (itemsKey(doc.serviceItems) !== itemsKey(truth.serviceItems)) { set.serviceItems = truth.serviceItems; note('serviceItems', (doc.serviceItems || []).length, truth.serviceItems.length); }
  const gc = doc.googleCategories || {};
  if (text(gc.primary) !== text(truth.googleCategories?.primary) || JSON.stringify(gc.additional || []) !== JSON.stringify(truth.googleCategories?.additional || [])) { set.googleCategories = truth.googleCategories; note('googleCategories', [gc.primary, ...(gc.additional || [])].filter(Boolean).length, 1 + (truth.googleCategories?.additional || []).length); }
  return { set, unset, changed };
}

/**
 * truths: the entries of vps-truth.json. apply=false only reports. backup(docs) is called with the listings as they are, before anything is written.
 */
export async function syncGoogleData(truths, { apply = false, backup, log = () => {} } = {}) {
  const ids = [...new Set(truths.map((t) => t.googlePlaceId).filter(Boolean))];
  const docs = await Business.collection.find({ googlePlaceId: { $in: ids }, deletedAt: null }).toArray();
  const byPlace = new Map();
  for (const d of docs) byPlace.set(d.googlePlaceId, [...(byPlace.get(d.googlePlaceId) || []), d]);
  const truthsAt = new Map();
  for (const t of truths) truthsAt.set(t.googlePlaceId, (truthsAt.get(t.googlePlaceId) || 0) + 1);
  const taken = new Set();
  const result = { truths: truths.length, found: 0, notOnSite: 0, ambiguous: 0, listingsChanged: 0, alreadyExact: 0, fields: Object.fromEntries(FIELDS.map((f) => [f, 0])), written: 0 };
  const ops = [], touched = [], examples = {};
  for (const truth of truths) {
    // Matched by Google Place ID, and by name when one place has several listings. A renamed listing still matches when it is the only one on that place.
    const candidates = byPlace.get(truth.googlePlaceId) || [];
    let doc = candidates.find((d) => !taken.has(String(d._id)) && norm(d.name) === norm(truth.name));
    if (!doc && candidates.length === 1 && truthsAt.get(truth.googlePlaceId) === 1 && !taken.has(String(candidates[0]._id))) doc = candidates[0];
    if (!doc) { result[candidates.length ? 'ambiguous' : 'notOnSite'] += 1; continue; }
    taken.add(String(doc._id));
    result.found += 1;
    const { set, unset, changed } = planForListing(truth, doc);
    const fields = Object.keys(changed);
    if (!fields.length) { result.alreadyExact += 1; continue; }
    result.listingsChanged += 1;
    for (const f of fields) { result.fields[f] += 1; (examples[f] ||= []).length < 2 && examples[f].push(`${text(doc.name).slice(0, 40)}: ${show(changed[f][0])} -> ${show(changed[f][1])}`); }
    touched.push(doc);
    ops.push({ updateOne: { filter: { _id: doc._id }, update: { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) } } });
  }
  for (const f of FIELDS) if (result.fields[f]) log(`  ${f}: ${result.fields[f]} listings${examples[f] ? ` (e.g. ${examples[f][0]})` : ''}`);
  if (apply && ops.length) {
    if (backup) await backup(touched);
    for (let i = 0; i < ops.length; i += 50) result.written += (await Business.collection.bulkWrite(ops.slice(i, i + 50), { ordered: false })).modifiedCount;
  }
  return result;
}
