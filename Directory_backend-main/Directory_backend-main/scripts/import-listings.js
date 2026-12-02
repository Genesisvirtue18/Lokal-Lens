// Adds listings from an import plan (for example the Maxivision plan) to the directory.
//
//   node scripts/import-listings.js <plan.json>            shows what would happen (changes nothing)
//   node scripts/import-listings.js <plan.json> --apply    adds them to the LOCAL database
//   add --allow-remote only when you really mean the live database
//   node scripts/import-listings.js --undo <log.json> [--apply]   hides the listings a past run created (soft delete)
//
// Nothing is deleted by an import. Listings that have an owner account are never changed. Photos are added afterwards with
// scripts/attach-business-photos.js.
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';
import { importListings } from './lib/listingImport.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const args = process.argv.slice(2);
const file = args.find((value) => !value.startsWith('--'));
const apply = args.includes('--apply');
const undo = args.includes('--undo');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file) { console.error('Give the plan: node scripts/import-listings.js <plan.json>'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !args.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'}`);
  if (undo) {
    const { createdIds = [] } = JSON.parse(readFileSync(file, 'utf8'));
    const ids = createdIds.filter((id) => mongoose.isValidObjectId(id));
    const found = await Business.countDocuments({ _id: { $in: ids }, deletedAt: null, owner: { $exists: false } });
    if (apply) await Business.updateMany({ _id: { $in: ids }, owner: { $exists: false } }, { $set: { deletedAt: new Date(), listingStatus: 'deleted' } });
    console.log(`${apply ? 'Hidden' : 'Would hide'} ${found} of ${ids.length} listings from the log.`);
  } else {
    const plan = JSON.parse(readFileSync(file, 'utf8'));
    console.log(`${plan.listings.length} listings in the plan`);
    const t = await importListings(plan, { apply, log: console.log });
    if (apply && t.createdIds.length) {
      const logFile = fileURLToPath(new URL(`../import-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
      writeFileSync(logFile, JSON.stringify({ createdIds: t.createdIds }, null, 1));
      console.log(`Log of the new listings (to undo them): ${logFile}`);
    }
    console.log(`${apply ? 'Done' : 'Would do'}: ${t.categoriesCreated} new subcategories, ${t.created} listings added, ${t.updated} refreshed, ${t.skippedOwned} left alone (they have an owner), ${t.skipped} skipped, ${t.warnings} warnings.`);
  }
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
