// Hides (soft delete) the listings named in a file, and can bring them back. Nothing is erased from the database.
//
//   node scripts/remove-listings.js <list.json>                        shows what would be hidden (changes nothing)
//   node scripts/remove-listings.js <list.json> --apply                hides them on the LOCAL database
//   node scripts/remove-listings.js --undo <log.json> [--apply]        brings back what a past run hid
//   add --allow-remote only when you really mean the live database
//
// list.json: { "listings": [ { "slug": "...", "googlePlaceId": "..." } ] }. A listing is hidden only when BOTH its slug and its
// Google Place ID match, so a different listing is never touched. Its owner, reviews and photos stay as they are.
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const args = process.argv.slice(2);
const file = args.find((value) => !value.startsWith('--'));
const apply = args.includes('--apply');
const undo = args.includes('--undo');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file) { console.error('Usage: node scripts/remove-listings.js <list.json> [--apply]   or   --undo <log.json> [--apply]'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !args.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'}`);
  if (undo) {
    const { hidden = [] } = JSON.parse(readFileSync(file, 'utf8'));
    const ids = hidden.filter((item) => mongoose.isValidObjectId(item._id)).map((item) => new mongoose.Types.ObjectId(item._id));
    const found = await Business.collection.countDocuments({ _id: { $in: ids } });
    let restored = 0;
    if (apply) for (const item of hidden) restored += (await Business.collection.updateOne({ _id: new mongoose.Types.ObjectId(item._id) }, { $set: { deletedAt: item.deletedAt ?? null, listingStatus: item.listingStatus } })).modifiedCount;
    console.log(`${apply ? 'Brought back' : 'Would bring back'} ${apply ? restored : found} of ${hidden.length} listings.`);
  } else {
    const wanted = JSON.parse(readFileSync(file, 'utf8')).listings || [];
    const docs = await Business.collection.find({ googlePlaceId: { $in: wanted.map((item) => item.googlePlaceId) }, deletedAt: null }, { projection: { slug: 1, name: 1, googlePlaceId: 1, listingStatus: 1, deletedAt: 1 } }).toArray();
    const hide = [];
    for (const item of wanted) { const doc = docs.find((d) => d.googlePlaceId === item.googlePlaceId && d.slug === item.slug); if (doc && !hide.some((h) => String(h._id) === String(doc._id))) hide.push(doc); }
    console.log(`In the list: ${wanted.length} · found on this site: ${hide.length} · not found (already gone or different): ${wanted.length - hide.length}`);
    for (const doc of hide) console.log(`  - ${String(doc.name).slice(0, 70)}`);
    if (apply && hide.length) {
      const log = fileURLToPath(new URL(`../remove-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
      writeFileSync(log, JSON.stringify({ hidden: hide.map((d) => ({ _id: d._id, slug: d.slug, listingStatus: d.listingStatus, deletedAt: d.deletedAt ?? null })) }, null, 1));
      const result = await Business.collection.updateMany({ _id: { $in: hide.map((d) => d._id) } }, { $set: { deletedAt: new Date(), listingStatus: 'deleted' } });
      console.log(`Done: ${result.modifiedCount} listings hidden. List of them (to bring them back): ${log}`);
    } else console.log(apply ? 'Nothing to hide.' : 'Preview only. Add --apply to do it.');
  }
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
