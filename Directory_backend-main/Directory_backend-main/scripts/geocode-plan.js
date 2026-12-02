// Adds map coordinates to the listings in an import plan, using OpenStreetMap Nominatim (1 request/second).
// Street-level matches are exact; when only the area or city can be found the pin is marked approximate.
//   node scripts/geocode-plan.js <plan.json>
// Safe to stop and run again: listings that already have coordinates are skipped, and the plan file is saved as it goes.
import { readFileSync, writeFileSync } from 'node:fs';
import { geocodeAddress } from '../src/services/geocodingService.js';

const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/geocode-plan.js <plan.json>'); process.exit(1); }
const plan = JSON.parse(readFileSync(file, 'utf8'));
const todo = plan.listings.filter((item) => !(Number.isFinite(item.latitude) && Number.isFinite(item.longitude)));
console.log(`${todo.length} of ${plan.listings.length} listings need coordinates`);
let exact = 0; let approximate = 0; let failed = 0; let done = 0;
for (const item of todo) {
  const a = item.address || {};
  try {
    let point = await geocodeAddress({ addressLine1: a.addressLine1, locality: a.locality, city: a.city, state: a.state, postalCode: a.postalCode, country: a.country || 'IN' });
    let isApproximate = false;
    if (!point) { point = await geocodeAddress({ locality: a.locality, city: a.city, state: a.state, postalCode: a.postalCode, country: a.country || 'IN' }); isApproximate = true; }
    if (!point && a.city) { point = await geocodeAddress({ city: a.city, state: a.state, country: a.country || 'IN' }); isApproximate = true; }
    if (!point) { failed += 1; console.log('no match:', item.name.slice(0, 60)); continue; }
    item.latitude = point.lat; item.longitude = point.lng; item.locationApproximate = isApproximate;
    if (isApproximate) approximate += 1; else exact += 1;
  } catch (error) { failed += 1; console.log('error:', item.name.slice(0, 50), error.message); }
  done += 1;
  if (done % 10 === 0) { writeFileSync(file, JSON.stringify(plan, null, 1)); console.log(`  ${done}/${todo.length} (exact ${exact}, approximate ${approximate}, failed ${failed})`); }
}
writeFileSync(file, JSON.stringify(plan, null, 1));
console.log(`done: exact=${exact} approximate=${approximate} failed=${failed}`);
