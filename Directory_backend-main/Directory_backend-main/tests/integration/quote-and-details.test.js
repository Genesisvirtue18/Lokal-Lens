import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { Category } from '../../src/models/Category.js';
import { Business } from '../../src/models/Business.js';
import { Lead } from '../../src/models/Lead.js';
import { mergeCategories } from '../../scripts/lib/merge.js';
import { applySubcategories, readCsv } from '../../scripts/lib/applySubcategories.js';
import { importGoogleData } from '../../scripts/lib/googleImport.js';
import { importListings } from '../../scripts/lib/listingImport.js';
import { fixListingCategories } from '../../scripts/lib/fixCategories.js';
import { assignByPlan } from '../../scripts/lib/assignByPlan.js';
import { syncGoogleData } from '../../scripts/lib/syncGoogleData.js';
import bcrypt from 'bcryptjs';
const bcryptCompare = (plain, hash) => bcrypt.compare(plain, hash);

const config = { NODE_ENV: 'test', CLIENT_URL: 'http://localhost:5173', CLOUDINARY_CLOUD_NAME: 'demo-cloud', JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40), JWT_ACCESS_EXPIRES_IN: '15m', JWT_REFRESH_EXPIRES_IN: '7d' };
const tokenFor = (user) => jwt.sign({ sub: String(user._id) }, config.JWT_ACCESS_SECRET, { expiresIn: '15m' });

test('quote requests, category details, review photos and subcategory filtering', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('quotes'));
    const [owner, other, customer, admin] = await Promise.all([
      User.create({ name: 'Owner', email: 'owner@example.com', role: 'business_owner', emailVerified: true }),
      User.create({ name: 'Second Owner', email: 'second@example.com', role: 'business_owner', emailVerified: true }),
      User.create({ name: 'Customer', email: 'customer@example.com', role: 'customer', emailVerified: true }),
      User.create({ name: 'Admin', email: 'admin@example.com', role: 'admin', emailVerified: true }),
    ]);
    const education = await Category.create({ name: 'Education', slug: 'education', fields: [{ key: 'fees', label: 'Fee range', type: 'text' }] });
    const schools = await Category.create({ name: 'Schools', slug: 'schools', parentCategory: education._id, fields: [
      { key: 'board', label: 'Board', type: 'multi', options: ['CBSE', 'ICSE'] },
      { key: 'students', label: 'Students', type: 'number', unit: 'students' },
    ] });
    const base = { category: education._id, subcategories: [schools._id], services: ['School admission'], description: 'A school.', phone: '9876543210', address: { addressLine1: '1 Main Road', city: 'Noida', state: 'Uttar Pradesh' }, location: { type: 'Point', coordinates: [77.3, 28.6] }, listingStatus: 'published' };
    const [mine, theirs, unowned, elsewhere] = await Promise.all([
      Business.create({ ...base, name: 'Alpha School', slug: 'alpha-school', owner: owner._id, verificationStatus: 'verified' }),
      Business.create({ ...base, name: 'Beta School', slug: 'beta-school', owner: other._id }),
      Business.create({ ...base, name: 'No Owner School', slug: 'no-owner-school' }),
      Business.create({ ...base, name: 'Delhi School', slug: 'delhi-school', owner: other._id, address: { ...base.address, city: 'Delhi' } }),
    ]);
    const app = createApp(config, { logging: false, rateLimitMax: 100000 });
    const api = (path) => `/api/v1${path}`;
    const as = (user) => ({ post: (p, b) => request(app).post(api(p)).set('Authorization', `Bearer ${tokenFor(user)}`).send(b), patch: (p, b) => request(app).patch(api(p)).set('Authorization', `Bearer ${tokenFor(user)}`).send(b) });

    // ---- who can receive a quote: published, in the city, with a real owner; verified first; no owner details leak
    const matches = (await request(app).get(api('/quotes/matches?category=schools&city=noida')).expect(200)).body.data;
    assert.deepEqual(matches.items.map((item) => item.name), ['Alpha School', 'Beta School']);
    assert.equal(matches.limit, 5);
    assert.ok(!JSON.stringify(matches).includes('@example.com'), 'owner emails never reach the customer');
    assert.equal((await request(app).get(api('/quotes/matches?category=education&city=Delhi')).expect(200)).body.data.total, 1);
    await request(app).get(api('/quotes/matches?category=nothing&city=Noida')).expect(422);
    // An owner asking for quotes does not see their own business.
    const own = (await request(app).get(api('/quotes/matches?category=schools&city=Noida')).set('Authorization', `Bearer ${tokenFor(owner)}`).expect(200)).body.data;
    assert.deepEqual(own.items.map((item) => item.name), ['Beta School']);

    const quote = { category: 'schools', city: 'Noida', name: 'Parent', phone: '9812345678', message: 'Admission for class 2, please call.', businessIds: [String(mine._id), String(theirs._id)], consent: true };
    await request(app).post(api('/quotes')).send({ ...quote, consent: false }).expect(400);
    await request(app).post(api('/quotes')).send({ ...quote, businessIds: [] }).expect(400);
    await request(app).post(api('/quotes')).send({ ...quote, businessIds: Array(6).fill(String(mine._id)) }).expect(400);
    await request(app).post(api('/quotes')).send({ ...quote, businessIds: [String(unowned._id)] }).expect(422);
    await request(app).post(api('/quotes')).send({ ...quote, businessIds: [String(elsewhere._id)] }).expect(422);
    await request(app).post(api('/quotes')).send({ ...quote, phone: '123' }).expect(400);
    assert.equal(await Lead.countDocuments(), 0, 'a refused request reaches nobody');
    const sent = (await request(app).post(api('/quotes')).send(quote).expect(201)).body.data;
    assert.equal(sent.sentTo.length, 2);
    await request(app).post(api('/quotes')).send(quote).expect(201);
    const leads = await Lead.find().lean();
    assert.equal(leads.length, 2, 'sending the same request again does not repeat it');
    assert.ok(leads.every((lead) => lead.source === 'quote' && String(lead.quoteId) === String(leads[0].quoteId)));

    // ---- category details: only known questions and offered options are kept, labels come from the category
    const answers = [
      { key: 'board', values: ['CBSE', 'Made up board'] }, { key: 'students', values: ['800'] }, { key: 'fees', values: ['₹2,000 a month'] },
      { key: 'not_a_question', values: ['x'] }, { key: 'students', values: ['9'] },
    ];
    const created = (await as(owner).post('/owner/businesses', { name: 'Gamma School', category: String(education._id), subcategories: [String(schools._id)], services: ['School admission'], description: 'Another school.', phone: '9876543211', email: 'gamma@example.com', address: { addressLine1: '2 Main Road', city: 'Noida', state: 'Uttar Pradesh' }, attributes: answers }).expect(201)).body.data.item;
    assert.deepEqual(created.attributes.map((entry) => [entry.key, entry.label, entry.values]), [['board', 'Board', ['CBSE']], ['students', 'Students', ['800']], ['fees', 'Fee range', ['₹2,000 a month']]]);
    // On an approved listing a change to the details waits for the admin, like other edits.
    const edit = (await as(owner).patch(`/owner/businesses/${mine._id}`, { attributes: [{ key: 'board', values: ['ICSE'] }] }).expect(200)).body.data;
    assert.equal(edit.sentForReview, true);
    assert.deepEqual(edit.changed, ['Category details']);
    await request(app).patch(api(`/admin/businesses/${mine._id}/changes`)).set('Authorization', `Bearer ${tokenFor(admin)}`).send({ decision: 'approve' }).expect(200);
    const live = (await request(app).get(api('/businesses/alpha-school')).expect(200)).body.data.item;
    assert.deepEqual(live.attributes.map((entry) => entry.values), [['ICSE']]);

    // ---- a subcategory filters the directory
    assert.equal((await request(app).get(api('/businesses?category=schools&city=Noida')).expect(200)).body.data.pagination.totalItems, 3);

    // ---- review photos: only our own uploaded review pictures, at most four
    const ours = 'https://res.cloudinary.com/demo-cloud/image/upload/v1/business-directory/reviews/a.jpg';
    await as(customer).post(`/businesses/${mine._id}/reviews`, { rating: 5, photos: ['https://evil.example.com/track.png'] }).expect(422);
    await as(customer).post(`/businesses/${mine._id}/reviews`, { rating: 5, photos: Array(5).fill(ours) }).expect(400);
    await as(customer).post(`/businesses/${mine._id}/reviews`, { rating: 5, comment: 'Good', photos: [ours] }).expect(201);
    const reviews = (await request(app).get(api(`/businesses/${mine._id}/reviews`)).expect(200)).body.data.items;
    assert.deepEqual(reviews[0].photos, [ours]);
    await request(app).post(api('/reviews/photos')).expect(401);
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('merged categories keep their old address and subcategories get city pages', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('merge'));
    const root = await Category.create({ name: 'Professional Services', slug: 'professional-services' });
    const lawyers = await Category.create({ name: 'Lawyers', slug: 'lawyers', parentCategory: root._id, services: ['Legal advice'] });
    const advocates = await Category.create({ name: 'Advocates', slug: 'advocates', parentCategory: root._id, services: ['Court cases', 'legal advice'] });
    const business = await Business.create({ name: 'City Law Office', slug: 'city-law-office', category: root._id, subcategories: [advocates._id], services: ['Court cases'], description: 'Law office.', phone: '9876543210', address: { addressLine1: '1 Road', city: 'Noida', state: 'Uttar Pradesh' }, location: { type: 'Point', coordinates: [77.3, 28.6] }, listingStatus: 'published' });
    const plan = [['professional-services', 'Lawyers', ['Advocates']]];
    assert.deepEqual(await mergeCategories(plan), { merged: 1, moved: 1, skipped: 0 });
    assert.equal((await Category.findById(advocates._id)).isActive, true, 'a preview changes nothing');
    await mergeCategories(plan, { apply: true });
    assert.deepEqual(await mergeCategories(plan, { apply: true }), { merged: 0, moved: 0, skipped: 1 }, 'safe to run twice');
    const kept = await Category.findById(lawyers._id).lean();
    assert.deepEqual(kept.services, ['Legal advice', 'Court cases']);
    assert.ok(kept.keywords.includes('Advocates'));
    assert.deepEqual((await Business.findById(business._id).lean()).subcategories.map(String), [String(lawyers._id)]);

    const app = createApp(config, { logging: false, rateLimitMax: 100000 });
    for (const query of ['category=lawyers', 'category=advocates', 'q=advocates']) {
      assert.equal((await request(app).get(`/api/v1/businesses?${query}`).expect(200)).body.data.pagination.totalItems, 1, query);
    }
    const tree = (await request(app).get('/api/v1/categories/tree').expect(200)).body.data.items;
    assert.deepEqual(tree[0].children.map((child) => child.slug), ['lawyers']);
    const pairs = (await request(app).get('/api/v1/locations/city-categories').expect(200)).body.data.items;
    assert.deepEqual(pairs.map((pair) => [pair.categorySlug, pair.count, Boolean(pair.parentId)]).sort(), [['lawyers', 1, true], ['professional-services', 1, false]]);
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('the review sheet sets approved subcategories and services without removing anything', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('sheet'));
    const shopping = await Category.create({ name: 'Shopping', slug: 'shopping' });
    const health = await Category.create({ name: 'Healthcare', slug: 'healthcare' });
    const dentists = await Category.create({ name: 'Dentists', slug: 'dentists', parentCategory: health._id });
    const base = { description: 'Clinic.', phone: '9876543210', address: { addressLine1: '1 Road', city: 'Noida', state: 'Uttar Pradesh' }, location: { type: 'Point', coordinates: [77.3, 28.6] }, listingStatus: 'published' };
    const wrong = await Business.create({ ...base, name: 'Smile, "Care"', slug: 'smile', category: shopping._id, services: ['Own service'] });
    const left = await Business.create({ ...base, name: 'Left Alone', slug: 'left', category: shopping._id });
    const sheet = `\uFEFFid,name,new_category,subcategories,services,approve\r\n${wrong._id},"Smile, ""Care""",healthcare,Dentists,Root canal treatment|own service,yes\r\n${left._id},Left Alone,healthcare,Dentists,,no\r\n${left._id},Left Alone,healthcare,Unknown,,yes\r\n`;
    const rows = readCsv(sheet);
    assert.equal(rows[0].name, 'Smile, "Care"');
    assert.deepEqual(await applySubcategories(rows), { updated: 1, moved: 1, unchanged: 0, skipped: 1, problems: 1 });
    assert.equal(String((await Business.findById(wrong._id).lean()).category), String(shopping._id), 'a preview changes nothing');
    await applySubcategories(rows, { apply: true });
    const after = await Business.findById(wrong._id).lean();
    assert.equal(String(after.category), String(health._id));
    assert.deepEqual(after.subcategories.map(String), [String(dentists._id)]);
    assert.deepEqual(after.services, ['Own service', 'Root canal treatment']);
    assert.equal(String((await Business.findById(left._id).lean()).category), String(shopping._id));
    assert.equal((await applySubcategories(rows, { apply: true })).unchanged, 1, 'safe to run twice');
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('the Google import adds subcategories, additional categories and services without creating listings', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('google'));
    const health = await Category.create({ name: 'Healthcare', slug: 'healthcare' });
    const beauty = await Category.create({ name: 'Beauty & Wellness', slug: 'beauty-wellness' });
    const dentists = await Category.create({ name: 'Dentists', slug: 'dentists', parentCategory: health._id, services: ['Dental check-up'] });
    const salons = await Category.create({ name: 'Salons', slug: 'salons', parentCategory: beauty._id });
    const listing = await Business.create({ name: 'Smile', slug: 'smile', category: health._id, services: ['Teeth cleaning'], serviceItems: [{ name: 'Teeth cleaning', priceFrom: 500 }], description: 'Clinic.', phone: '9876543210', address: { addressLine1: '1 Road', city: 'Noida', state: 'Uttar Pradesh' }, location: { type: 'Point', coordinates: [77.3, 28.6] }, listingStatus: 'published' });
    const plan = {
      categories: [{ category: 'healthcare', name: 'Endodontists', new: true, services: ['Root canals'] }, { category: 'healthcare', name: 'Dentists', new: false, services: ['Veneers'] }],
      listings: [{ id: String(listing._id), name: 'Smile', category: 'healthcare', subcategories: ['Dentists', 'Endodontists'], additional: [{ category: 'beauty-wellness', name: 'Salons' }], services: ['Root canals', 'teeth cleaning'] }, { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Gone', category: 'healthcare' }],
    };
    assert.deepEqual(await importGoogleData(plan), { categoriesCreated: 1, updated: 1, moved: 0, servicesAdded: 1, unchanged: 0, problems: 1 });
    assert.equal(await Category.countDocuments(), 4, 'a preview creates nothing');
    await importGoogleData(plan, { apply: true });
    const after = await Business.findById(listing._id).lean();
    const endo = await Category.findOne({ name: 'Endodontists' }).lean();
    assert.deepEqual(after.subcategories.map(String).sort(), [String(dentists._id), String(endo._id)].sort());
    assert.deepEqual(after.secondaryCategories.map(String), [String(salons._id)]);
    assert.deepEqual(after.services, ['Teeth cleaning', 'Root canals']);
    assert.deepEqual(after.serviceItems.map((item) => item.name), ['Teeth cleaning', 'Root canals']);
    assert.deepEqual((await Category.findById(dentists._id).lean()).services, ['Dental check-up', 'Veneers']);
    const again = await importGoogleData(plan, { apply: true });
    assert.equal(again.categoriesCreated, 0); assert.equal(again.unchanged, 1);
    assert.equal(await Business.countDocuments(), 1);
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('the listing import adds new listings once, creates its subcategories and leaves owned listings alone', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('listings'));
    const health = await Category.create({ name: 'Healthcare', slug: 'healthcare' });
    const shopping = await Category.create({ name: 'Shopping', slug: 'shopping' });
    const eye = await Category.create({ name: 'Eye care', slug: 'eye-care', parentCategory: health._id });
    const opticians = await Category.create({ name: 'Opticians', slug: 'opticians', parentCategory: shopping._id });
    const owner = await User.create({ name: 'Owner', email: 'eyeowner@example.com', role: 'business_owner', emailVerified: true });
    const owned = await Business.create({ name: 'Owned Eye Clinic', slug: 'owned-eye', category: health._id, owner: owner._id, googlePlaceId: 'ChIJowned', phone: '9876500001', listingStatus: 'published', description: 'Mine.' });
    const hours = [{ day: 'monday', isClosed: false, opens: '09:00', closes: '18:00' }, { day: 'tuesday', isClosed: true }];
    const plan = {
      categories: [{ category: 'healthcare', name: 'Cataract surgery centres', keywords: ['Cataract surgery'] }],
      listings: [
        { name: 'Eye Hospital Hyderabad', slug: 'eye-hospital-hyderabad', category: 'healthcare', subcategories: ['Eye care', 'Cataract surgery centres', 'Missing one'], additional: [{ category: 'shopping', name: 'Opticians' }], description: 'Eye hospital.', phone: '9240214612', website: 'https://example.com/', address: { addressLine1: '1 Road', city: 'Hyderabad', state: 'Telangana', postalCode: '500059', country: 'IN' }, workingHours: hours, services: ['Cataract care'], serviceItems: [{ name: 'Cataract care', description: 'Surgery.' }], googlePlaceId: 'ChIJnew', latitude: 17.4, longitude: 78.4, locationApproximate: true },
        { name: 'Landline Clinic', slug: 'landline-clinic', category: 'healthcare', subcategories: ['Eye care'], phone: '', landline: '044 4900 1800', address: { city: 'Chennai', country: 'IN' }, googlePlaceId: 'ChIJlandline' },
        { name: 'Owned Eye Clinic', slug: 'owned-eye', category: 'healthcare', subcategories: ['Eye care'], googlePlaceId: 'ChIJowned', phone: '9000000000' },
      ],
    };
    const preview = await importListings(plan);
    assert.equal(preview.created, 2); assert.equal(preview.skippedOwned, 1); assert.equal(preview.categoriesCreated, 1); assert.equal(preview.warnings, 1);
    assert.equal(await Business.countDocuments(), 1, 'a preview adds nothing');
    assert.equal(await Category.countDocuments(), 4, 'a preview creates no category');
    const done = await importListings(plan, { apply: true });
    assert.equal(done.createdIds.length, 2);
    const added = await Business.findOne({ slug: 'eye-hospital-hyderabad' }).lean();
    const cataract = await Category.findOne({ name: 'Cataract surgery centres' }).lean();
    assert.equal(added.listingStatus, 'published'); assert.equal(added.verificationStatus, 'pending');
    assert.deepEqual(added.subcategories.map(String), [String(eye._id), String(cataract._id)]);
    assert.deepEqual(added.secondaryCategories.map(String), [String(opticians._id)]);
    assert.deepEqual(added.location.coordinates, [78.4, 17.4]); assert.equal(added.locationApproximate, true);
    assert.equal(added.workingHours.length, 2); assert.equal(added.serviceItems[0].description, 'Surgery.');
    assert.equal((await Business.findOne({ slug: 'landline-clinic' }).lean()).landline, '044 4900 1800');
    assert.equal((await Business.findById(owned._id).lean()).phone, '9876500001', 'a listing with an owner is not changed');
    const again = await importListings(plan, { apply: true });
    assert.equal(again.created, 0); assert.equal(again.updated, 2);
    assert.equal(await Business.countDocuments(), 3, 'running it again adds no duplicates');
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('wrong categories can be taken off a listing without touching anything else', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('fixcats'));
    const education = await Category.create({ name: 'Education', slug: 'education' });
    const beauty = await Category.create({ name: 'Beauty & Wellness', slug: 'beauty-wellness' });
    const tutors = await Category.create({ name: 'Home tutors', slug: 'home-tutors', parentCategory: education._id });
    const hobby = await Category.create({ name: 'Hobby classes', slug: 'hobby-classes', parentCategory: education._id });
    const fitness = await Category.create({ name: 'Fitness studios', slug: 'fitness-studios', parentCategory: beauty._id });
    const listing = await Business.create({ name: 'Home Tuitions', slug: 'home-tuitions', category: education._id, subcategories: [tutors._id, hobby._id], secondaryCategories: [fitness._id], listingStatus: 'published', phone: '9876500002' });
    const rows = [{ id: String(listing._id), name: 'Home Tuitions', removeAdditional: ['fitness studios'], removeSubcategories: ['Hobby classes'] }, { id: '000000000000000000000000', name: 'Missing', removeAdditional: ['Fitness studios'] }];
    assert.deepEqual(await fixListingCategories(rows), { listings: 1, removed: 2, notFound: 1, noChange: 0 });
    assert.equal((await Business.findById(listing._id).lean()).secondaryCategories.length, 1, 'a preview changes nothing');
    await fixListingCategories(rows, { apply: true });
    const after = await Business.findById(listing._id).lean();
    assert.deepEqual(after.subcategories.map(String), [String(tutors._id)]);
    assert.deepEqual(after.secondaryCategories, []);
    assert.equal(await Category.countDocuments(), 5, 'no category is deleted');
    assert.equal((await fixListingCategories(rows, { apply: true })).noChange, 1, 'running it again changes nothing');
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('listings of a plan go to one owner account, by brand, and listings with an owner are left alone', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('assign'));
    const health = await Category.create({ name: 'Healthcare', slug: 'healthcare' });
    const existing = await User.create({ name: 'Someone', email: 'someone@example.com', role: 'business_owner', emailVerified: true });
    const make = (name, placeId, owner) => Business.create({ name, slug: name.toLowerCase().replace(/\s+/g, '-'), category: health._id, googlePlaceId: placeId, listingStatus: 'published', phone: '9876500003', ...(owner ? { owner } : {}) });
    const [a1, a2] = await Promise.all([make('Apollo One', 'ChIJa1'), make('Apollo Two', 'ChIJa2')]);
    await make('Apollo Owned', 'ChIJa3', existing._id);
    const p1 = await make('Paras One', 'ChIJp1');
    const plan = { listings: [{ googlePlaceId: 'ChIJa1', brand: 'apollo' }, { googlePlaceId: 'ChIJa2', brand: 'apollo' }, { googlePlaceId: 'ChIJa3', brand: 'apollo' }, { googlePlaceId: 'ChIJp1', brand: 'paras' }, { googlePlaceId: 'ChIJmissing', brand: 'apollo' }] };
    const options = { email: 'apollo@example.com', name: 'Apollo Dental', brand: 'apollo' };
    assert.deepEqual(await assignByPlan(plan, options), { inPlan: 4, onSite: 3, alreadyOwned: 1, toAssign: 2, assigned: 0, account: 'will be created', created: false, passwordSet: false });
    assert.equal(await User.countDocuments({ email: 'apollo@example.com' }), 0, 'a preview creates nothing');
    const done = await assignByPlan(plan, { ...options, apply: true });
    assert.equal(done.assigned, 2); assert.equal(done.created, true);
    const owner = await User.findOne({ email: 'apollo@example.com' }).lean();
    assert.equal(owner.platformManaged, true); assert.equal(owner.role, 'business_owner');
    assert.equal(String((await Business.findById(a1._id).lean()).owner), String(owner._id));
    assert.equal(String((await Business.findById(a2._id).lean()).owner), String(owner._id));
    assert.equal((await Business.findById(p1._id).lean()).owner, undefined, 'another brand is not touched');
    assert.equal(String((await Business.findOne({ googlePlaceId: 'ChIJa3' }).lean()).owner), String(existing._id), 'an existing owner stays');
    assert.equal(owner.passwordHash, undefined, 'without a password the account signs in with an email code'); assert.equal(owner.emailVerified, false);
    const withPassword = await assignByPlan(plan, { email: 'paras@example.com', name: 'Paras', brand: 'paras', password: 'Default@12345', apply: true });
    assert.equal(withPassword.created, true); assert.equal(withPassword.passwordSet, true); assert.equal(withPassword.assigned, 1);
    const paras = await User.findOne({ email: 'paras@example.com' }).select('+passwordHash').lean();
    assert.equal(await bcryptCompare('Default@12345', paras.passwordHash), true); assert.equal(paras.emailVerified, true); assert.notEqual(paras.passwordHash, 'Default@12345');
    await assert.rejects(() => assignByPlan(plan, { email: 'short@example.com', name: 'x', password: 'abc', apply: true }), /at least 8/);
    const again = await assignByPlan(plan, { email: 'paras@example.com', name: 'Paras', brand: 'paras', password: 'Other@12345', apply: true });
    assert.equal(again.passwordSet, false, 'an existing account keeps its password unless asked');
    assert.equal((await assignByPlan(plan, { ...options, apply: true })).assigned, 0, 'running it again changes nothing');
    await assert.rejects(() => assignByPlan(plan, { email: 'someone@example.com', name: 'x', brand: 'apollo' }).then(() => User.updateOne({ email: 'someone@example.com' }, { role: 'customer' })).then(() => assignByPlan(plan, { email: 'someone@example.com', name: 'x', brand: 'apollo' })), /already exists as/);
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});

test('the Google sync makes a listing carry exactly what Google has, once, and leaves our own categories alone', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('googlesync'));
    const health = await Category.create({ name: 'Healthcare', slug: 'healthcare' });
    const eye = await Category.create({ name: 'Eye care', slug: 'eye-care', parentCategory: health._id });
    const listing = await Business.create({
      name: 'Old Name', slug: 'old-name', category: health._id, subcategories: [eye._id], listingStatus: 'published', phone: '9876543210', googlePlaceId: 'place-1', description: 'old text',
      services: ['Cataract surgery'], address: { addressLine1: 'Sector 5', locality: 'Madhapur', city: 'Hyderabad', state: 'Telangana', postalCode: '500081', country: 'IN' },
      workingHours: [{ day: 'monday', isClosed: false, opens: '09:00', closes: '18:00' }],
    });
    const many = Array.from({ length: 270 }, (_, i) => `Service number ${i + 1} in Hyderabad`);
    const truth = [{
      googlePlaceId: 'place-1', name: 'Exact Google Title | Branch', description: 'Exactly what Google says.', phone: '098765 43210', morePhones: ['+91 70929 55500'], website: 'https://example.com/',
      addressLine1: 'Plot 1, Hitech City Rd, Madhapur', city: 'Madhapur', state: 'Telangana', postalCode: '500081',
      workingHours: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((day) => day === 'sunday' ? { day, isClosed: true } : { day, isClosed: false, opens: '09:00', closes: '20:00', breakStart: '13:00', breakEnd: '16:00' }),
      services: many, serviceItems: many.map((name) => ({ name })), googleCategories: { primary: 'Ophthalmologist', additional: ['Lasik surgeon', 'Eye Care Clinic'] },
    }, { googlePlaceId: 'not-on-this-site', name: 'x' }];
    const preview = await syncGoogleData(truth);
    assert.equal(preview.found, 1); assert.equal(preview.notOnSite, 1); assert.equal(preview.listingsChanged, 1);
    assert.equal((await Business.findById(listing._id).lean()).name, 'Old Name', 'a preview changes nothing');
    const done = await syncGoogleData(truth, { apply: true, backup: async (docs) => assert.equal(docs.length, 1) });
    assert.equal(done.written, 1);
    const after = await Business.findById(listing._id).lean();
    assert.equal(after.name, 'Exact Google Title | Branch');
    assert.equal(after.description, 'Exactly what Google says.');
    assert.equal(after.services.length, 270, 'every service is kept, none cut or renamed');
    assert.equal(after.services[269], 'Service number 270 in Hyderabad');
    assert.equal(after.address.addressLine1, 'Plot 1, Hitech City Rd, Madhapur');
    assert.equal(after.address.locality, undefined, 'the area name that the address line already says is not repeated');
    assert.equal(after.address.city, 'Madhapur', 'the city is the one Google writes');
    assert.equal(after.address.state, 'Telangana');
    assert.equal(String(after.category), String(health._id)); assert.deepEqual(after.subcategories.map(String), [String(eye._id)]);
    assert.equal(after.workingHours.find((h) => h.day === 'monday').breakStart, '13:00', 'a two-shift day keeps its break');
    assert.equal(after.workingHours.find((h) => h.day === 'sunday').isClosed, true);
    assert.equal(after.phone, '9876543210', 'the same number written another way is not changed');
    assert.equal(after.alternatePhone, '7092955500');
    assert.deepEqual(after.googleCategories, { primary: 'Ophthalmologist', additional: ['Lasik surgeon', 'Eye Care Clinic'] });
    const again = await syncGoogleData(truth, { apply: true });
    assert.equal(again.listingsChanged, 0); assert.equal(again.alreadyExact, 1);
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});
