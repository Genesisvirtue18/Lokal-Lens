import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { ContactMessage } from '../../src/models/ContactMessage.js';

const config = { NODE_ENV: 'test', CLIENT_URL: 'http://localhost:5173', CLOUDINARY_CLOUD_NAME: 'demo-cloud', JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40), JWT_ACCESS_EXPIRES_IN: '15m', JWT_REFRESH_EXPIRES_IN: '7d' };
const tokenFor = (user) => jwt.sign({ sub: String(user._id) }, config.JWT_ACCESS_SECRET, { expiresIn: '15m' });
const api = (path) => `/api/v1${path}`;

test('the contact form reaches the admin panel, hides robots, and only admins can read or close messages', { timeout: 180000 }, async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await connectDatabase(mongo.getUri('contact'));
    const [admin, customer] = await Promise.all([
      User.create({ name: 'Admin', email: 'admin@example.com', role: 'admin', emailVerified: true }),
      User.create({ name: 'Customer', email: 'customer@example.com', role: 'customer', emailVerified: true }),
    ]);
    const app = createApp(config, { logging: false, rateLimitMax: 100000 });
    const send = (body) => request(app).post(api('/contact')).send(body);
    const good = { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', topic: 'listing', message: 'Please correct the opening hours of my listing.' };

    // Anyone can write, with or without a phone number; the message waits for the team.
    await send(good).expect(201);
    await send({ name: 'Ravi', email: 'ravi@example.com', message: 'How do I add my shop to the directory?' }).expect(201);
    assert.equal(await ContactMessage.countDocuments({ status: 'open' }), 2);
    assert.equal((await ContactMessage.findOne({ email: 'ravi@example.com' }).lean()).topic, 'other');

    // Bad input is refused, and a message with the hidden robot field filled in is dropped without a trace.
    await send({ ...good, message: 'short' }).expect(400);
    await send({ ...good, email: 'not-an-email' }).expect(400);
    await send({ ...good, phone: '123' }).expect(400);
    await send({ ...good, extra: 'x' }).expect(400);
    await send({ ...good, email: 'bot@example.com', website: 'http://spam.example' }).expect(201);
    assert.equal(await ContactMessage.countDocuments({ email: 'bot@example.com' }), 0);

    // One address cannot pile up unanswered messages.
    for (let index = 0; index < 4; index += 1) await send({ ...good, message: `Another question number ${index} about my listing.` }).expect(201);
    await send({ ...good, message: 'One more question about my listing please.' }).expect(429);

    // Only admins read the list.
    await request(app).get(api('/admin/contact-messages')).expect(401);
    await request(app).get(api('/admin/contact-messages')).set('Authorization', `Bearer ${tokenFor(customer)}`).expect(403);
    const asAdmin = (req) => req.set('Authorization', `Bearer ${tokenFor(admin)}`);
    const list = (await asAdmin(request(app).get(api('/admin/contact-messages?status=open'))).expect(200)).body.data;
    assert.equal(list.pagination.totalItems, 6);
    assert.equal(list.items[0].status, 'open');
    assert.equal((await asAdmin(request(app).get(api('/admin/stats'))).expect(200)).body.data.openMessages, 6);
    assert.equal((await asAdmin(request(app).get(api('/admin/contact-messages?search=opening'))).expect(200)).body.data.items.length, 1);

    // Closing and re-opening.
    const id = list.items[0]._id;
    await request(app).patch(api(`/admin/contact-messages/${id}`)).set('Authorization', `Bearer ${tokenFor(customer)}`).send({ status: 'done' }).expect(403);
    await asAdmin(request(app).patch(api(`/admin/contact-messages/${id}`)).send({ status: 'done' })).expect(200);
    assert.equal((await asAdmin(request(app).get(api('/admin/contact-messages?status=open'))).expect(200)).body.data.pagination.totalItems, 5);
    const done = (await asAdmin(request(app).get(api('/admin/contact-messages?status=done'))).expect(200)).body.data.items;
    assert.equal(done.length, 1); assert.equal(done[0].handledBy.name, 'Admin');
    await asAdmin(request(app).patch(api(`/admin/contact-messages/${id}`)).send({ status: 'open' })).expect(200);
    assert.equal((await asAdmin(request(app).get(api('/admin/contact-messages?status=all'))).expect(200)).body.data.pagination.totalItems, 6);
    await asAdmin(request(app).patch(api('/admin/contact-messages/000000000000000000000000')).send({ status: 'done' })).expect(404);
  } finally {
    await disconnectDatabase();
    await mongo.stop();
  }
});
