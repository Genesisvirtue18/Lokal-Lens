// Adds the categories and services from a Google Business Profile import plan to listings that are already on the site.
//
//   node scripts/import-google-data.js <plan.json>            shows what would change (changes nothing)
//   node scripts/import-google-data.js <plan.json> --apply    applies it to the LOCAL database
//   add --allow-remote only when you really mean the live database
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';
import { Category } from '../src/models/Category.js';
import { importGoogleData } from './lib/googleImport.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const file = process.argv.slice(2).find((value) => !value.startsWith('--'));
const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file) { console.error('Give the plan: node scripts/import-google-data.js <plan.json>'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !process.argv.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  const plan = JSON.parse(readFileSync(file, 'utf8'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'} · ${plan.listings.length} listings in the plan`);
  if (apply) {
    const ids = plan.listings.filter((row) => mongoose.isValidObjectId(row.id)).map((row) => new mongoose.Types.ObjectId(row.id));
    const listings = await Business.collection.find({ _id: { $in: ids } }, { projection: { name: 1, category: 1, subcategories: 1, secondaryCategories: 1, services: 1, serviceItems: 1 } }).toArray();
    const backup = fileURLToPath(new URL(`../categories-backup-google-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
    writeFileSync(backup, JSON.stringify({ categories: await Category.find().lean(), listings }, null, 2));
    console.log(`Backup saved to ${backup}`);
  }
  const t = await importGoogleData(plan, { apply, log: console.log });
  console.log(`${apply ? 'Done' : 'Would do'}: ${t.categoriesCreated} new subcategories, ${t.updated} listings updated (${t.moved} move to another main category), ${t.servicesAdded} services added, ${t.unchanged} already up to date, ${t.problems} problems.`);
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
