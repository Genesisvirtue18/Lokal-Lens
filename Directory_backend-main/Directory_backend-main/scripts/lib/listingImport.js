import mongoose from 'mongoose';
import { Business } from '../../src/models/Business.js';
import { Category } from '../../src/models/Category.js';

const slugify = (value) => value.toLowerCase().replace(/&/g, ' and ').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const text = (value) => (value === null || value === undefined || String(value).trim() === '' ? undefined : String(value).trim());

/**
 * Adds listings from an import plan: creates the subcategories it needs, then creates each listing (or refreshes one this import
 * made earlier, matched by Google Place ID or slug). Nothing is deleted. A listing that has an owner account is never touched.
 * Safe to run again.
 */
export async function importListings(plan, { apply = false, log = () => {} } = {}) {
  const totals = { categoriesCreated: 0, created: 0, updated: 0, skippedOwned: 0, skipped: 0, warnings: 0, createdIds: [] };
  const roots = new Map((await Category.find({ parentCategory: null, isActive: true }).lean()).map((item) => [item.slug, item]));
  const ids = new Map(); // "main/name" -> subcategory id
  const keyOf = (main, name) => `${main}/${name.toLowerCase()}`;

  const resolve = async (main, name) => {
    const key = keyOf(main, name);
    if (ids.has(key)) return ids.get(key);
    const root = roots.get(main);
    if (!root) return null;
    const exact = new RegExp(`^${escapeRegex(name)}$`, 'i');
    let found = await Category.findOne({ parentCategory: root._id, $or: [{ name: exact }, { keywords: exact }], isActive: true }).lean();
    if (!found) {
      const folded = await Category.findOne({ parentCategory: root._id, name: exact, mergedInto: { $ne: null } }).lean();
      if (folded) found = await Category.findOne({ _id: folded.mergedInto, isActive: true }).lean();
    }
    if (found) ids.set(key, found._id);
    return found?._id || null;
  };

  for (const wanted of plan.categories || []) {
    const root = roots.get(wanted.category);
    if (!root) { log(`- unknown main category "${wanted.category}"`); totals.skipped += 1; continue; }
    if (await resolve(wanted.category, wanted.name)) continue;
    totals.categoriesCreated += 1;
    let slug = slugify(wanted.name);
    if (await Category.exists({ slug })) slug = `${root.slug}-${slug}`;
    if (!apply) { ids.set(keyOf(wanted.category, wanted.name), new mongoose.Types.ObjectId()); continue; }
    const created = await Category.create({ name: wanted.name, slug, parentCategory: root._id, keywords: wanted.keywords || [], services: wanted.services || [], displayOrder: 500 });
    ids.set(keyOf(wanted.category, wanted.name), created._id);
  }

  for (const item of plan.listings || []) {
    const label = String(item.name || '').slice(0, 50);
    const root = roots.get(item.category);
    if (!item.name || !item.slug || !root) { log(`- ${label}: the plan row is not valid`); totals.skipped += 1; continue; }

    const subcategories = [];
    for (const name of item.subcategories || []) {
      const id = await resolve(item.category, name);
      if (id) subcategories.push(id); else { log(`- ${label}: no subcategory "${name}"`); totals.warnings += 1; }
    }
    const secondary = [];
    for (const other of item.additional || []) {
      const id = await resolve(other.category, other.name);
      if (id) secondary.push(id); else { log(`- ${label}: no category "${other.name}"`); totals.warnings += 1; }
    }

    // A listing is matched by its Google Place ID (or, without one, by its slug) so a different listing is never overwritten.
    const existing = await Business.findOne(item.googlePlaceId ? { googlePlaceId: item.googlePlaceId, deletedAt: null } : { slug: item.slug, deletedAt: null });
    if (existing?.owner) { totals.skippedOwned += 1; continue; }
    // The address (slug) must be free: when another listing already has it, a short number from the source id is added.
    let slug = item.slug;
    if (await Business.exists({ slug, ...(existing ? { _id: { $ne: existing._id } } : {}) })) slug = `${slug}-${String(item.sourceId || item.googlePlaceId || '').replace(/[^0-9a-z]/gi, '').slice(-6).toLowerCase()}`;

    const address = Object.fromEntries(Object.entries(item.address || {}).map(([key, value]) => [key, text(value)]).filter(([, value]) => value !== undefined));
    const doc = {
      name: item.name.trim().slice(0, 180), slug, category: root._id, subcategories, secondaryCategories: secondary.slice(0, 9),
      description: text(item.description), phone: text(item.phone), landline: text(item.landline), website: text(item.website), address,
      workingHours: item.workingHours || [], services: (item.services || []).slice(0, 100), serviceItems: (item.serviceItems || []).slice(0, 100),
      googlePlaceId: text(item.googlePlaceId), listingStatus: 'published', verificationStatus: 'pending',
    };
    // Photos that were already hosted (see add-photo-urls-to-plan.js) come with the plan, so a live run needs no upload.
    const images = (item.images || []).filter((url) => /^https:\/\//.test(url)).slice(0, 20);
    if (images.length) { doc.images = images; doc.photoCount = images.length; }
    if (Number.isFinite(item.latitude) && Number.isFinite(item.longitude)) { doc.location = { type: 'Point', coordinates: [item.longitude, item.latitude] }; doc.locationApproximate = Boolean(item.locationApproximate); }

    const business = existing || new Business();
    business.set(doc);
    // One bad value (a malformed phone number, say) is dropped instead of losing the whole listing.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const error = business.validateSync();
      if (!error) break;
      const bad = Object.keys(error.errors).filter((path) => !['name', 'slug', 'category'].includes(path));
      if (!bad.length) break;
      for (const path of bad) { log(`  ! ${label}: dropped invalid "${path}"`); business.set(path, undefined); totals.warnings += 1; }
    }
    const finalError = business.validateSync();
    if (finalError) { log(`  x skipped ${label}: ${finalError.message}`); totals.skipped += 1; continue; }
    if (existing) totals.updated += 1; else totals.created += 1;
    if (!apply) continue;
    await business.save();
    if (!existing) totals.createdIds.push(String(business._id));
  }
  return totals;
}
