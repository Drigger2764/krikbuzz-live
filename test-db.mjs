import { createDb } from './server/db/index.js';

const db = await createDb('postgresql://postgres.caggsroqmjyiptiufwtd:YOUR_PASSWORD@aws-1-eu-west-1.pooler.supabase.com:5432/postgres');
console.log('DB kind:', db.kind);