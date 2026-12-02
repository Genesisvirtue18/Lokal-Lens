// Gives the listings of an import plan to one owner account (created if needed, platform-managed so the business can claim them later).
//
//   node scripts/assign-listings-by-plan.js <plan.json> --email=<owner email> --name="<owner name>" [--brand=apollo]
//        shows what would happen (changes nothing)
//   add --apply to do it on the LOCAL database, and --allow-remote as well for the live database
//
// Listings are matched by their Google Place ID. A listing that already has an owner is never changed.
//
// Password: set OWNER_PASSWORD in the terminal first (it is never typed on the command line or saved). A NEW owner account gets that
// password and can sign in with it at once. Add --set-password to also set it on an account that already exists.
import dotenv from 'dotenv';
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { assignByPlan } from './lib/assignByPlan.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const args = process.argv.slice(2);
const file = args.find((value) => !value.startsWith('--'));
const option = (key) => (args.find((value) => value.startsWith(`--${key}=`)) || '').slice(key.length + 3).trim();
const email = option('email').toLowerCase();
const name = option('name') || 'Business owner';
const brand = option('brand') || undefined;
const apply = args.includes('--apply');
const password = process.env.OWNER_PASSWORD || undefined;
const setPassword = args.includes('--set-password');
const uri = process.env.MONGODB_URI || '';
const isLocal = /\/\/(?:[^@/]*@)?(?:127\.0\.0\.1|localhost)[:/]/.test(uri);
if (!file || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('Usage: node scripts/assign-listings-by-plan.js <plan.json> --email=<owner email> --name="<owner name>" [--brand=apollo] [--apply]'); process.exit(1); }
if (!uri) { console.error('MONGODB_URI is not set.'); process.exit(1); }
if (apply && !isLocal && !args.includes('--allow-remote')) { console.error('This is not the local database. Add --allow-remote if you really mean to change it.'); process.exit(1); }

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  console.log(`Database: ${isLocal ? 'local' : 'REMOTE'} · ${apply ? 'applying' : 'preview only'} · owner ${email}${brand ? ` · brand ${brand}` : ''}`);
  const r = await assignByPlan(JSON.parse(readFileSync(file, 'utf8')), { email, name, brand, password, setPassword, apply });
  console.log(`In the plan: ${r.inPlan} · on the site: ${r.onSite} · already have an owner: ${r.alreadyOwned} · owner account ${r.account}${password ? (apply ? (r.passwordSet ? ' · password set' : ' · password NOT changed (account already existed)') : ' · password will be set on a new account') : ' · no password (email-code sign-in)'}`);
  console.log(`${apply ? 'Done' : 'Would do'}: ${apply ? r.assigned : r.toAssign} listings go to ${email}.`);
} catch (error) {
  console.error('Failed:', error.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
