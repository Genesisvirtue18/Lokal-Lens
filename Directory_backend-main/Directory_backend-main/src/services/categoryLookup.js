import { Category } from '../models/Category.js';

/**
 * The category a web address (slug) stands for. A category that was merged into another one is switched off, but its old
 * address keeps working: it answers with the category that took it in.
 */
export async function findCategoryBySlug(slug, fields = '_id name slug') {
  const found = await Category.findOne({ slug }).select(`${fields} isActive mergedInto`).lean();
  if (!found) return null;
  if (found.isActive) return found;
  return found.mergedInto ? Category.findOne({ _id: found.mergedInto, isActive: true }).select(fields).lean() : null;
}
