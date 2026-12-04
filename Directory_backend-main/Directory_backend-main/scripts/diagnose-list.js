// Read-only: asks the directory list the same question the website asks and prints WHY it fails (never prints the database address).
//   $env:MONGODB_URI = '<live URI>' ; node scripts/diagnose-list.js ; Remove-Item Env:MONGODB_URI
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { parseEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import '../src/models/User.js';
import '../src/models/Category.js';
import '../src/models/Business.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const safe = (text) => String(text).replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, '[redacted URI]').slice(0, 400);
const exec = mongoose.Aggregate.prototype.exec;
mongoose.Aggregate.prototype.exec = async function (...args) { try { return await exec.apply(this, args); } catch (error) { console.log(`  aggregate failed: ${error.name} ${error.codeName || ''} ${safe(error.message)}`); throw error; } };
const find = mongoose.Query.prototype.exec;
mongoose.Query.prototype.exec = async function (...args) { try { return await find.apply(this, args); } catch (error) { console.log(`  query failed: ${error.name} ${error.codeName || ''} ${safe(error.message)}`); throw error; } };
try {
  const config = parseEnv();
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  const app = createApp(config);
  const server = app.listen(0);
  const port = server.address().port;
  for (const path of ['businesses?limit=10&page=1', 'businesses?limit=5&category=healthcare', 'businesses?limit=5&sort=rating']) {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/${path}`);
    console.log(`${response.status} ${path}`);
  }
  server.close();
} catch (error) { console.log('Failed:', safe(error.message)); }
finally { await mongoose.disconnect(); }
