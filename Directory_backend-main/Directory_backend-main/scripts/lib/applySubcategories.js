import mongoose from 'mongoose';
import { Business } from '../../src/models/Business.js';
import { Category } from '../../src/models/Category.js';

/** A small CSV reader: quoted cells, doubled quotes and line breaks inside quotes. */
export function readCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false;
  const source = String(text).replace(/^﻿/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    // Excel saves with a semicolon instead of a comma on some computers.
    else if (char === ',' || (char === ';' && rows.length === 0 && !source.slice(0, source.indexOf('\n')).includes(','))) { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (char !== '\r') cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const header = (rows.shift() || []).map((name) => name.trim());
  return rows.filter((cells) => cells.some((value) => value.trim())).map((cells) => Object.fromEntries(header.map((name, index) => [name, (cells[index] || '').trim()])));
}

const list = (value) => String(value || '').split('|').map((item) => item.trim()).filter(Boolean);

/**
 * Puts the approved rows of the review sheet onto the listings: main category (when it changes), subcategories and services.
 * Subcategories and services are only ever added, never removed.
 */
export async function applySubcategories(rows, { apply = false, log = () => {} } = {}) {
  const totals = { updated: 0, moved: 0, unchanged: 0, skipped: 0, problems: 0 };
  const roots = new Map((await Category.find({ parentCategory: null, isActive: true }).lean()).map((item) => [item.slug, item]));
  for (const row of rows) {
    if (String(row.approve).toLowerCase() !== 'yes') { totals.skipped += 1; continue; }
    const problem = (why) => { log(`- ${row.name}: ${why}`); totals.problems += 1; };
    if (!mongoose.isValidObjectId(row.id)) { problem('the id column was changed'); continue; }
    const root = roots.get(row.new_category);
    if (!root) { problem(`unknown category "${row.new_category}"`); continue; }
    const business = await Business.collection.findOne({ _id: new mongoose.Types.ObjectId(row.id), deletedAt: null });
    if (!business) { problem('listing not found'); continue; }
    const children = await Category.find({ parentCategory: root._id, isActive: true }).lean();
    const wanted = list(row.subcategories).map((name) => ({ name, found: children.find((child) => child.name.toLowerCase() === name.toLowerCase()) }));
    const unknown = wanted.filter((item) => !item.found).map((item) => item.name);
    if (unknown.length) { problem(`no subcategory "${unknown.join('", "')}" under ${root.name}`); continue; }

    const moved = String(business.category) !== String(root._id);
    // After a move the old subcategories belonged to the old category, so they are replaced; otherwise they are kept.
    const ids = new Map((moved ? [] : business.subcategories || []).map((id) => [String(id), id]));
    for (const { found } of wanted) ids.set(String(found._id), found._id);
    const services = [...(business.services || [])];
    const have = new Set(services.map((item) => item.toLowerCase()));
    for (const service of list(row.services)) if (!have.has(service.toLowerCase())) { have.add(service.toLowerCase()); services.push(service.slice(0, 150)); }
    const subcategories = [...ids.values()];
    const changed = moved || subcategories.length !== (business.subcategories || []).length || services.length !== (business.services || []).length;
    if (!changed) { totals.unchanged += 1; continue; }
    totals.updated += 1; if (moved) totals.moved += 1;
    if (!apply) continue;
    await Business.collection.updateOne({ _id: business._id }, {
      $set: { category: root._id, subcategories, services: services.slice(0, 100), updatedAt: new Date() },
      $pull: { secondaryCategories: root._id },
    });
  }
  return totals;
}
