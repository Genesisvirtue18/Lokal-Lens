import mongoose from 'mongoose';
import { Business } from '../../src/models/Business.js';
import { Category } from '../../src/models/Category.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Takes wrong categories off listings. Each row: { id, name, removeAdditional: ["Liquor stores"], removeSubcategories: ["Eye care"] }.
 * Only those categories are removed from that listing; nothing else changes and no category itself is deleted.
 */
export async function fixListingCategories(rows, { apply = false, log = () => {} } = {}) {
  const totals = { listings: 0, removed: 0, notFound: 0, noChange: 0 };
  const idsByName = new Map();
  const idsFor = async (name) => {
    if (!idsByName.has(name)) {
      const found = await Category.find({ name: new RegExp(`^${escapeRegex(name)}$`, 'i'), parentCategory: { $ne: null } }).select('_id').lean();
      idsByName.set(name, new Set(found.map((item) => String(item._id))));
    }
    return idsByName.get(name);
  };
  for (const row of rows) {
    if (!mongoose.isValidObjectId(row.id)) { log(`- ${row.name}: not a valid id`); totals.notFound += 1; continue; }
    const business = await Business.collection.findOne({ _id: new mongoose.Types.ObjectId(row.id), deletedAt: null });
    if (!business) { log(`- ${row.name}: listing not found`); totals.notFound += 1; continue; }
    const dropAdditional = new Set(); const dropSubs = new Set();
    for (const name of row.removeAdditional || []) for (const id of await idsFor(name)) dropAdditional.add(id);
    for (const name of row.removeSubcategories || []) for (const id of await idsFor(name)) dropSubs.add(id);
    const secondaryCategories = (business.secondaryCategories || []).filter((id) => !dropAdditional.has(String(id)));
    const subcategories = (business.subcategories || []).filter((id) => !dropSubs.has(String(id)));
    const removed = ((business.secondaryCategories || []).length - secondaryCategories.length) + ((business.subcategories || []).length - subcategories.length);
    if (!removed) { totals.noChange += 1; continue; }
    totals.listings += 1; totals.removed += removed;
    log(`  ${business.name.slice(0, 50)}: removes ${removed}`);
    if (apply) await Business.collection.updateOne({ _id: business._id }, { $set: { secondaryCategories, subcategories, updatedAt: new Date() } });
  }
  return totals;
}
