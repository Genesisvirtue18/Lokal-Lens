// Puts the hosted photos carried by an import plan (see add-photo-urls-to-plan.js) on the listings of that plan, matched by Google Place ID.
// It also works for listings that already have an owner. It only fills listings that have no photo yet, and changes nothing else.
//
//   node scripts/attach-plan-photos.js <plan.json>            shows what would happen (changes nothing)
//   node scripts/attach-plan-photos.js <plan.json> --apply    does it on the LOCAL database
//   add --allow-remote only when you really mean the live database
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const args = process.argv.slice(2);
const file = args.find((value) => !value.startsWith('--'));
const apply = args.includes('--apply');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file) { console.error('Usage: node scripts/attach-plan-photos.js <plan.json> [--apply]'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !args.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'}`);
  const plan = JSON.parse(readFileSync(file, 'utf8')).listings.filter((item) => item.googlePlaceId && (item.images || []).some((url) => /^https:\/\//.test(url)));
  const docs = await Business.collection.find({ googlePlaceId: { $in: plan.map((item) => item.googlePlaceId) }, deletedAt: null }, { projection: { googlePlaceId: 1, slug: 1, images: 1 } }).toArray();
  const byPlace = new Map(); for (const doc of docs) byPlace.set(doc.googlePlaceId, [...(byPlace.get(doc.googlePlaceId) || []), doc]);
  const ops = []; const touched = [];
  let alreadyHave = 0; let notOnSite = 0; let photos = 0;
  for (const item of plan) {
    const candidates = byPlace.get(item.googlePlaceId) || [];
    const doc = candidates.find((d) => d.slug === item.slug) || (candidates.length === 1 ? candidates[0] : null);
    if (!doc) { notOnSite += 1; continue; }
    if ((doc.images || []).length) { alreadyHave += 1; continue; }
    const images = item.images.filter((url) => /^https:\/\//.test(url)).slice(0, 20);
    photos += images.length; touched.push({ _id: doc._id, slug: doc.slug });
    ops.push({ updateOne: { filter: { _id: doc._id, $or: [{ images: { $exists: false } }, { images: { $size: 0 } }] }, update: { $set: { images, photoCount: images.length } } } });
  }
  console.log(`In the plan with photos: ${plan.length} · on the site: ${plan.length - notOnSite} · not on the site: ${notOnSite} · already have photos: ${alreadyHave} · to fill: ${ops.length} (${photos} photos)`);
  if (apply && ops.length) {
    const log = fileURLToPath(new URL(`../photos-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url));
    writeFileSync(log, JSON.stringify({ filled: touched }));
    let written = 0;
    for (let i = 0; i < ops.length; i += 100) written += (await Business.collection.bulkWrite(ops.slice(i, i + 100), { ordered: false })).modifiedCount;
    console.log(`Done: ${written} listings got their photos. List of them (to undo): ${log}`);
  } else console.log(apply ? 'Nothing to do.' : 'Preview only. Add --apply to do it.');
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
