// Makes listings carry exactly what the VPS / Google Business Profile copy has: title, description, phone, website, address line, pincode,
// opening hours, all services and the Google category names. Listings are matched by Google Place ID.
//
//   node scripts/sync-google-data.js <vps-truth.json>             shows what would change (changes nothing)
//   node scripts/sync-google-data.js <vps-truth.json> --apply     applies it to the LOCAL database
//   add --allow-remote only when you really mean the live database
//
// Our own categories, city, photos, reviews, owner and everything else stay as they are. Before anything is written, the listings that will change are
// saved as they are now in sync-backup-<time>.json (so it can be undone).
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { syncGoogleData } from './lib/syncGoogleData.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const file = process.argv.slice(2).find((value) => !value.startsWith('--'));
const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file) { console.error('Give the file: node scripts/sync-google-data.js <vps-truth.json> [--apply]'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !process.argv.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  const truths = JSON.parse(readFileSync(file, 'utf8')).listings;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'} · ${truths.length} listings in the file`);
  const backup = async (docs) => {
    const path = fileURLToPath(new URL(`../sync-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
    writeFileSync(path, JSON.stringify({ listings: docs.map((d) => ({ _id: d._id, googlePlaceId: d.googlePlaceId, name: d.name, description: d.description, phone: d.phone, landline: d.landline, alternatePhone: d.alternatePhone, website: d.website, address: d.address, workingHours: d.workingHours, services: d.services, serviceItems: d.serviceItems, googleCategories: d.googleCategories })) }));
    console.log(`Backup of ${docs.length} listings saved to ${path}`);
  };
  const r = await syncGoogleData(truths, { apply, backup, log: console.log });
  console.log(`In the file: ${r.truths} · found on this site: ${r.found} · not on this site: ${r.notOnSite} · place found but several listings and no name match: ${r.ambiguous} · already exact: ${r.alreadyExact} · to change: ${r.listingsChanged}`);
  console.log(apply ? `Done: ${r.written} listings updated.` : 'Preview only. Add --apply to do it.');
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
