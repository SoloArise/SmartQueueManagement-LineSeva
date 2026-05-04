import { MongoClient } from "mongodb";
import { env } from "../config/env.js";

let client;
let db;

const clientOptions = {
  serverSelectionTimeoutMS: 10_000,
  connectTimeoutMS: 10_000,
  socketTimeoutMS: 45_000,
  maxPoolSize: 10,
};

export async function invalidateMongoConnection() {
  try {
    if (client) {
      await client.close();
    }
  } catch {
    // ignore close errors on dead sockets
  }
  client = undefined;
  db = undefined;
}

export async function getDb() {
  if (db) return db;
  if (!env.mongodbUri) {
    throw new Error("MONGODB_URI is missing in environment");
  }
  client = new MongoClient(env.mongodbUri, clientOptions);
  await client.connect();
  db = client.db(env.mongodbDb);
  return db;
}

export async function ensureMongoSetup() {
  const database = await getDb();
  const existingCollections = await database.listCollections({}, { nameOnly: true }).toArray();
  const existingCollectionNames = new Set(existingCollections.map((item) => item.name));

  const requiredCollections = ["organizations", "tokens", "history", "queue_metrics"];
  for (const name of requiredCollections) {
    if (!existingCollectionNames.has(name)) {
      await database.createCollection(name);
    }
  }

  await database.collection("tokens").createIndex({ orgId: 1, status: 1, createdAt: 1 });
  await database
    .collection("tokens")
    .createIndex({ orgId: 1, queueType: 1, status: 1, priorityScore: -1, createdAt: 1 });
  await database.collection("queue_metrics").createIndex({ org_id: 1, timestamp: -1 });
  await database.collection("history").createIndex({ orgId: 1, createdAt: -1 });
}