// Folds repeated subcategories into one (data/category-merges.js). Nothing is deleted: the extra one is switched off and
// remembers where it went, so its old address and name still lead to the right place. Listings that used it are moved.
//
//   node scripts/merge-categories.js            shows what would change (changes nothing)
//   node scripts/merge-categories.js --apply    applies it to the LOCAL database
//   add --allow-remote only when you really mean the live database
import dotenv from 'dotenv';
import { writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Category } from '../src/models/Category.js';
import { Business } from '../src/models/Business.js';
import { MERGES } from './data/category-merges.js';
import { mergeCategories } from './lib/merge.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !process.argv.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'}`);
  if (apply) {
    const file = fileURLToPath(new URL(`../categories-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
    const listings = await Business.collection.find({ $or: [{ subcategories: { $ne: [] } }, { secondaryCategories: { $ne: [] } }] }, { projection: { subcategories: 1, secondaryCategories: 1 } }).toArray();
    writeFileSync(file, JSON.stringify({ categories: await Category.find().lean(), listings }, null, 2));
    console.log(`Backup saved to ${file}`);
  }
  const result = await mergeCategories(MERGES, { apply, log: console.log });
  console.log(`${apply ? 'Done' : 'Would do'}: ${result.merged} categories folded in, ${result.moved} listing references moved, ${result.skipped} already done or not found.`);
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
