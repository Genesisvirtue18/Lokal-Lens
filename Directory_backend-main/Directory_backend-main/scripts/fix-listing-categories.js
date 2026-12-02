// Takes wrong categories off listings, from a small list file.
//
//   node scripts/fix-listing-categories.js <fixes.json>            shows what would change (changes nothing)
//   node scripts/fix-listing-categories.js <fixes.json> --apply    applies it to the LOCAL database
//   add --allow-remote only when you really mean the live database
//
// fixes.json: [{ "id": "<listing id>", "name": "...", "removeAdditional": ["Liquor stores"], "removeSubcategories": ["Eye care"] }]
// A backup of the affected listings (their categories as they were) is written first: categories-backup-fix-*.json.
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';
import { fixListingCategories } from './lib/fixCategories.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const file = process.argv.slice(2).find((value) => !value.startsWith('--'));
const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file) { console.error('Give the list: node scripts/fix-listing-categories.js <fixes.json>'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !process.argv.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'} · ${rows.length} listings in the list`);
  if (apply) {
    const ids = rows.filter((row) => mongoose.isValidObjectId(row.id)).map((row) => new mongoose.Types.ObjectId(row.id));
    const before = await Business.collection.find({ _id: { $in: ids } }, { projection: { name: 1, category: 1, subcategories: 1, secondaryCategories: 1 } }).toArray();
    const backup = fileURLToPath(new URL(`../categories-backup-fix-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
    writeFileSync(backup, JSON.stringify({ listings: before }, null, 2));
    console.log(`Backup saved to ${backup}`);
  }
  const t = await fixListingCategories(rows, { apply, log: console.log });
  console.log(`${apply ? 'Done' : 'Would do'}: ${t.removed} wrong categories taken off ${t.listings} listings, ${t.noChange} already clean, ${t.notFound} not found.`);
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
