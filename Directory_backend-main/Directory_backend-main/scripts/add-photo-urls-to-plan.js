// Copies the hosted photo links of listings already in the LOCAL database into an import plan (matched by slug),
// so the same plan can later be imported on the live database without uploading the photos again.
//   node scripts/add-photo-urls-to-plan.js <plan.json>
import dotenv from 'dotenv';
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Business } from '../src/models/Business.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const file = process.argv[2];
const uri = process.env.MONGODB_URI || '';
if (!file) { console.error('Usage: node scripts/add-photo-urls-to-plan.js <plan.json>'); process.exit(1); }
if (!/\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri)) { console.error('This reads the LOCAL database only.'); process.exit(1); }
try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  const plan = JSON.parse(readFileSync(file, 'utf8'));
  let withPhotos = 0; let total = 0;
  for (const item of plan.listings) {
    const business = await Business.findOne({ slug: item.slug, deletedAt: null }).select('images').lean();
    const images = (business?.images || []).filter((url) => /^https:\/\//.test(url));
    if (images.length) { item.images = images; withPhotos += 1; total += images.length; } else delete item.images;
  }
  writeFileSync(file, JSON.stringify(plan, null, 1));
  console.log(`${withPhotos} of ${plan.listings.length} listings now carry their hosted photos (${total} links).`);
} finally {
  await mongoose.disconnect();
}
