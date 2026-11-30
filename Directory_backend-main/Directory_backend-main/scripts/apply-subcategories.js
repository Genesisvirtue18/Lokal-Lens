// Puts the checked review sheet (subcategory and services suggestions) onto the listings. Only rows with approve = yes.
//
//   node scripts/apply-subcategories.js <sheet.csv>            shows what would change (changes nothing)
//   node scripts/apply-subcategories.js <sheet.csv> --apply    applies it to the LOCAL database
//   add --allow-remote only when you really mean the live database
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';
import { applySubcategories, readCsv } from './lib/applySubcategories.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const sheet = process.argv.slice(2).find((value) => !value.startsWith('--'));
const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!sheet) { console.error('Give the sheet: node scripts/apply-subcategories.js <sheet.csv>'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !process.argv.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  const rows = readCsv(readFileSync(sheet, 'utf8'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'} · ${rows.length} rows in the sheet`);
  if (apply) {
    const ids = rows.filter((row) => mongoose.isValidObjectId(row.id)).map((row) => new mongoose.Types.ObjectId(row.id));
    const before = await Business.collection.find({ _id: { $in: ids } }, { projection: { name: 1, category: 1, subcategories: 1, secondaryCategories: 1, services: 1 } }).toArray();
    const file = fileURLToPath(new URL(`../categories-backup-listings-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
    writeFileSync(file, JSON.stringify(before, null, 2));
    console.log(`Backup of ${before.length} listings saved to ${file}`);
  }
  const t = await applySubcategories(rows, { apply, log: console.log });
  console.log(`${apply ? 'Done' : 'Would do'}: ${t.updated} listings updated (${t.moved} move to another main category), ${t.unchanged} already right, ${t.skipped} not approved, ${t.problems} with a problem.`);
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
