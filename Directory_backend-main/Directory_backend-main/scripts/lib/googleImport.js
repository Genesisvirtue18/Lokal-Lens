import mongoose from 'mongoose';
import { Business } from '../../src/models/Business.js';
import { Category } from '../../src/models/Category.js';

const slugify = (value) => value.toLowerCase().replace(/&/g, ' and ').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const addNew = (current, extra, max) => {
  const result = [...(current || [])];
  const have = new Set(result.map((item) => String(item).toLowerCase()));
  for (const item of extra) if (result.length < max && !have.has(item.toLowerCase())) { have.add(item.toLowerCase()); result.push(item.slice(0, 150)); }
  return result;
};

/**
 * Applies an import plan: creates the subcategories it needs, then adds categories and services to listings that are already
 * on the site. Nothing is removed (except old subcategories when a listing moves to another main category), and no listing
 * is created. Safe to run again.
 */
export async function importGoogleData(plan, { apply = false, log = () => {} } = {}) {
  const totals = { categoriesCreated: 0, updated: 0, moved: 0, servicesAdded: 0, unchanged: 0, problems: 0 };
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
    if (!root) { log(`- unknown main category "${wanted.category}"`); totals.problems += 1; continue; }
    const id = await resolve(wanted.category, wanted.name);
    if (id) {
      if (apply && wanted.services?.length) {
        const category = await Category.findById(id);
        category.services = addNew(category.services, wanted.services, 100);
        await category.save();
      }
      continue;
    }
    totals.categoriesCreated += 1;
    let slug = slugify(wanted.name);
    if (await Category.exists({ slug })) slug = `${root.slug}-${slug}`;
    if (!apply) { ids.set(keyOf(wanted.category, wanted.name), new mongoose.Types.ObjectId()); continue; }
    const created = await Category.create({ name: wanted.name, slug, parentCategory: root._id, services: wanted.services || [], displayOrder: 500 });
    ids.set(keyOf(wanted.category, wanted.name), created._id);
  }

  for (const row of plan.listings || []) {
    const problem = (why) => { log(`- ${row.name}: ${why}`); totals.problems += 1; };
    const root = roots.get(row.category);
    if (!mongoose.isValidObjectId(row.id) || !root) { problem('the plan row is not valid'); continue; }
    const business = await Business.collection.findOne({ _id: new mongoose.Types.ObjectId(row.id), deletedAt: null });
    if (!business) { problem('listing not found'); continue; }

    const moved = String(business.category) !== String(root._id);
    const subcategories = new Map((moved ? [] : business.subcategories || []).map((id) => [String(id), id]));
    for (const name of row.subcategories || []) {
      const id = await resolve(row.category, name);
      if (!id) problem(`no subcategory "${name}"`);
      else if (subcategories.size < 30) subcategories.set(String(id), id);
    }
    const secondary = new Map((business.secondaryCategories || []).map((id) => [String(id), id]));
    for (const other of row.additional || []) {
      const id = await resolve(other.category, other.name);
      if (!id) problem(`no category "${other.name}"`);
      else if (secondary.size < 9) secondary.set(String(id), id);
    }
    secondary.delete(String(root._id));
    for (const id of subcategories.keys()) secondary.delete(id);

    const services = addNew(business.services, row.services || [], 100);
    const added = services.length - (business.services || []).length;
    const same = (list, map) => (list || []).length === map.size && (list || []).every((id) => map.has(String(id)));
    if (!moved && !added && same(business.subcategories, subcategories) && same(business.secondaryCategories, secondary)) { totals.unchanged += 1; continue; }
    totals.updated += 1; totals.servicesAdded += added; if (moved) totals.moved += 1;
    if (!apply) continue;
    const set = { category: root._id, subcategories: [...subcategories.values()], secondaryCategories: [...secondary.values()], services, updatedAt: new Date() };
    // A listing with a priced service list shows that list, so the new names go on its end too.
    if (added && business.serviceItems?.length) {
      const have = new Set(business.serviceItems.map((item) => String(item.name).toLowerCase()));
      set.serviceItems = [...business.serviceItems, ...services.filter((name) => !have.has(name.toLowerCase())).map((name) => ({ name }))].slice(0, 100);
    }
    await Business.collection.updateOne({ _id: business._id }, { $set: set });
  }
  return totals;
}
