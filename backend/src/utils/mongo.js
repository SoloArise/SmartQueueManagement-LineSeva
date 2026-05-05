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
  if (!env.mongodbUri) {
    console.warn(
      "[smart-queue] MONGODB_URI is not set — starting without MongoDB (persistence & doctors APIs need a URI)."
    );
    return;
  }
  const database = await getDb();
  const existingCollections = await database.listCollections({}, { nameOnly: true }).toArray();
  const existingCollectionNames = new Set(existingCollections.map((item) => item.name));

  const requiredCollections = ["organizations", "tokens", "history", "queue_metrics", "doctors"];
  for (const name of requiredCollections) {
    if (!existingCollectionNames.has(name)) {
      await database.createCollection(name);
    }
  }

  const tokens = database.collection("tokens");
  await tokens.createIndex({ org_id: 1, status: 1, created_at: -1 });
  await tokens.createIndex({ org_id: 1, user_id: 1, status: 1 });
  await tokens.createIndex({ org_id: 1, doctor_id: 1, status: 1 });
  await tokens.createIndex({ org_id: 1, service_type: 1, status: 1 });
  await tokens.createIndex({ tokenId: 1 }, { sparse: true });
  await tokens.createIndex({ token_id: 1 }, { sparse: true });

  try {
    await tokens.createIndex(
      { org_id: 1, user_id: 1 },
      {
        unique: true,
        partialFilterExpression: {
          status: "WAITING",
          user_id: { $exists: true, $type: "string" },
        },
      },
    );
  } catch {
    // Index might already exist with different options during iterative dev.
  }

  await database.collection("queue_metrics").createIndex({ org_id: 1, timestamp: -1 });
  await database.collection("queue_metrics").createIndex({ org_id: 1, service_type: 1, timestamp: -1 });
  await database.collection("history").createIndex({ orgId: 1, createdAt: -1 });
  await database.collection("doctors").createIndex({ org_id: 1, name: 1 });
  await database.collection("doctors").createIndex({ org_id: 1, is_available: 1 });
}
