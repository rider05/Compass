/* Copy Compass data from the Render Postgres (PG_TARGET) into MongoDB (MONGODB_URI). */
import pg from 'pg';
import { MongoClient } from 'mongodb';

const pgUrl = new URL(process.env.PG_TARGET);
const pgClient = new pg.Client({
  host: pgUrl.hostname,
  port: pgUrl.port || 5432,
  database: pgUrl.pathname.slice(1),
  user: decodeURIComponent(pgUrl.username),
  password: decodeURIComponent(pgUrl.password),
  ssl: { rejectUnauthorized: false }
});
await pgClient.connect();

const mongo = new MongoClient(process.env.MONGODB_URI);
const db = mongo.db();

const reports = await pgClient.query('select id, submitted_at, meta, answers, answers_count, status, notes from reports');
for (const r of reports.rows) {
  await db.collection('reports').replaceOne(
    { _id: r.id },
    {
      submittedAt: r.submitted_at,
      meta: r.meta,
      answers: r.answers,
      answersCount: r.answers_count,
      status: r.status || 'new',
      notes: r.notes ?? ''
    },
    { upsert: true }
  );
}
console.log('reports migrated:', reports.rowCount);

const settings = await pgClient.query('select key, value, updated_at from settings').catch(() => ({ rows: [] }));
for (const s of settings.rows) {
  await db.collection('settings').replaceOne({ _id: s.key }, { value: s.value, updatedAt: s.updated_at }, { upsert: true });
}
console.log('settings migrated:', settings.rows.length);

console.log('mongo now holds:', await db.collection('reports').countDocuments(), 'reports,', await db.collection('settings').countDocuments(), 'settings');

await pgClient.end();
await mongo.close();
