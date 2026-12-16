import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGO_TEST, { serverSelectionTimeoutMS: 15000 });
await client.connect();
const res = await client.db().command({ ping: 1 });
console.log('ping:', JSON.stringify(res), '| db:', client.db().databaseName);
const dbs = await client.db().admin().listDatabases();
console.log('databases:', dbs.databases.map(d => d.name).join(', '));
await client.close();
