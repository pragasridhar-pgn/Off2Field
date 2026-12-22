import {
  connectToMongoDB,
  pingMongoDB,
  closeMongoDB,
  getMongoConfig,
  hasUriPlaceholder,
} from "../database/mongodb.js";

async function main() {
  const config = getMongoConfig();
  console.log("=== OFF2FIELD MongoDB Atlas Connection Test ===");
  console.log(`Database name : ${config.dbName}`);
  console.log(`GridFS bucket : ${config.bucketName}`);

  if (!config.uri) {
    console.error("Status        : NOT CONFIGURED");
    console.error("Action needed : Add your MongoDB Atlas connection string to MONGODB_URI in backend/.env");
    process.exit(1);
  }

  if (hasUriPlaceholder(config.uri)) {
    console.error("Status        : PLACEHOLDER DETECTED");
    console.error("Action needed : Replace the placeholder in MONGODB_URI (backend/.env) with your real connection string.");
    process.exit(1);
  }

  const ping = await pingMongoDB();
  if (!ping.ok) {
    console.error("Status        : CONNECTION FAILED");
    console.error(`Cluster host  : ${ping.host || "unknown"}`);
    console.error(`Error         : ${ping.error}`);
    await closeMongoDB();
    process.exit(1);
  }

  const { db, bucket } = await connectToMongoDB();
  const collections = await db.listCollections().toArray();
  const fileCount = await bucket.find({}).limit(1000).toArray();

  console.log("Status        : CONNECTED");
  console.log(`Cluster host  : ${ping.host || "unknown"}`);
  console.log(`Ping latency  : ${ping.latencyMs} ms`);
  console.log(`Collections   : ${collections.length ? collections.map(c => c.name).join(", ") : "(none yet — created on first upload)"}`);
  console.log(`GridFS images : ${fileCount.length} file(s) in "${config.bucketName}"`);

  await closeMongoDB();
  console.log("=== Connection test passed ===");
}

main().catch(async (err) => {
  console.error("Unexpected error:", err?.message || err);
  await closeMongoDB();
  process.exit(1);
});
