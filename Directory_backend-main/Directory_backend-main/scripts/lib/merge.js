import { Category } from '../../src/models/Category.js';
import { Business } from '../../src/models/Business.js';

const union = (a = [], b = []) => {
  const seen = new Set(a.map((item) => item.toLowerCase()));
  return [...a, ...b.filter((item) => !seen.has(item.toLowerCase()) && seen.add(item.toLowerCase()))];
};

/** Folds each extra subcategory into the one that stays. Safe to run twice. */
export async function mergeCategories(plan, { apply = false, log = () => {} } = {}) {
  const totals = { merged: 0, moved: 0, skipped: 0 };
  for (const [rootSlug, keepName, extras] of plan) {
    const root = await Category.findOne({ slug: rootSlug });
    const keep = root && await Category.findOne({ parentCategory: root._id, name: keepName, isActive: true });
    if (!keep) { log(`- ${rootSlug} / ${keepName}: not found, skipped`); totals.skipped += extras.length; continue; }
    for (const name of extras) {
      const extra = await Category.findOne({ parentCategory: root._id, name, isActive: true });
      if (!extra) { totals.skipped += 1; continue; }
      const filter = { $or: [{ subcategories: extra._id }, { secondaryCategories: extra._id }] };
      const affected = await Business.collection.countDocuments(filter);
      log(`- ${name}  ->  ${keepName}${affected ? ` (${affected} listing${affected === 1 ? '' : 's'})` : ''}`);
      totals.merged += 1; totals.moved += affected;
      if (!apply) continue;
      keep.services = union(keep.services, extra.services);
      keep.keywords = union(keep.keywords, [name, ...(extra.keywords || [])]).map((item) => item.slice(0, 80));
      const have = new Set((keep.fields || []).map((field) => field.key));
      for (const field of extra.fields || []) if (!have.has(field.key)) keep.fields.push(field);
      await keep.save();
      // Add the one that stays first, then take the old one out, so a listing never ends up without it.
      for (const list of ['subcategories', 'secondaryCategories']) {
        await Business.collection.updateMany({ [list]: extra._id }, { $addToSet: { [list]: keep._id } });
        await Business.collection.updateMany({ [list]: extra._id }, { $pull: { [list]: extra._id } });
      }
      extra.isActive = false;
      extra.mergedInto = keep._id;
      await extra.save();
    }
  }
  return totals;
}
