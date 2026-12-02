import bcrypt from 'bcryptjs';
import { Business } from '../../src/models/Business.js';
import { User } from '../../src/models/User.js';

/**
 * Gives the listings of an import plan (matched by Google Place ID, optionally only one brand) to one owner account.
 * The account is created when it does not exist yet, marked platform-managed so the real business can claim its listings.
 * Listings that already have an owner are never touched.
 *
 * password: when given, a NEW account is created with that password (and a confirmed email) so it can sign in with it at once.
 * setPassword: also sets it on an account that already exists.
 */
export async function assignByPlan(plan, { email, name, brand, password, setPassword = false, apply = false } = {}) {
  const wanted = (plan.listings || []).filter((item) => item.googlePlaceId && (!brand || item.brand === brand));
  const placeIds = [...new Set(wanted.map((item) => item.googlePlaceId))];
  const found = await Business.find({ googlePlaceId: { $in: placeIds }, deletedAt: null }).select('owner').lean();
  const free = found.filter((item) => !item.owner);
  const result = { inPlan: placeIds.length, onSite: found.length, alreadyOwned: found.length - free.length, toAssign: free.length, assigned: 0, account: 'none', created: false, passwordSet: false };
  if (password !== undefined && String(password).length < 8) throw new Error('The password must have at least 8 characters.');
  let user = await User.findOne({ email });
  if (user && user.role !== 'business_owner') throw new Error(`${email} already exists as "${user.role}". Use a different email, or change that account first.`);
  result.account = user ? 'exists' : 'will be created';
  if (!apply) return result;
  if (!user) {
    user = await User.create({ name, email, role: 'business_owner', status: 'active', platformManaged: true, ...(password ? { passwordHash: await bcrypt.hash(password, 12), emailVerified: true } : { emailVerified: false }) });
    result.created = true; result.account = 'created'; result.passwordSet = Boolean(password);
  } else if (password && setPassword) {
    await User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(password, 12), emailVerified: true } });
    result.passwordSet = true;
  }
  if (!user.platformManaged) { user.platformManaged = true; await user.save(); }
  if (free.length) result.assigned = (await Business.updateMany({ _id: { $in: free.map((item) => item._id) }, $or: [{ owner: null }, { owner: { $exists: false } }] }, { $set: { owner: user._id } })).modifiedCount;
  return result;
}
