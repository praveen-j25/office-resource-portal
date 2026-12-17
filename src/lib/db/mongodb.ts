import dns from "node:dns";
import mongoose from "mongoose";

// Prefer IPv4 DNS resolution on Windows/Atlas SRV lookups to avoid IPv6 stalls.
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore in Edge/non-Node runtimes
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

const globalForMongoose = globalThis as unknown as {
  mongoose?: MongooseCache;
};

let cached = globalForMongoose.mongoose;

if (!cached) {
  cached = globalForMongoose.mongoose = { conn: null, promise: null };
}

export function isDatabaseConnectionError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  return /MongoServerSelectionError|MongoNetworkError|Could not connect to any servers|SSL alert number 80|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|whitelist/i.test(
    msg,
  );
}

export function friendlyDatabaseErrorMessage(error: unknown): string {
  if (isDatabaseConnectionError(error)) {
    return "Cannot connect to MongoDB Atlas database. Check Atlas Network Access IP Whitelist (allow 0.0.0.0/0 or your current IP) and outbound firewall port 27017, then try again.";
  }
  return error instanceof Error ? error.message : "Database error";
}

async function connectOnce(mongoUri: string) {
  const opts = {
    bufferCommands: false,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    socketTimeoutMS: 45000,
    family: 4,
  };
  return await mongoose.connect(mongoUri, opts);
}

async function dbConnect() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error(
      "Please define the MONGODB_URI environment variable inside .env.local",
    );
  }

  if (cached!.conn && mongoose.connection.readyState === 1) {
    return cached!.conn;
  }

  if (!cached!.promise) {
    cached!.promise = connectOnce(mongoUri).catch(async (firstErr) => {
      // One fast retry for transient DNS/TLS hiccups before failing cleanly
      if (isDatabaseConnectionError(firstErr)) {
        await new Promise((r) => setTimeout(r, 400));
        return await connectOnce(mongoUri);
      }
      throw firstErr;
    });
  }

  try {
    cached!.conn = await cached!.promise;
  } catch (error) {
    cached!.promise = null;
    cached!.conn = null;
    throw error;
  }

  return cached!.conn;
}

export default dbConnect;
export { mongoose };
