import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { MongoMemoryReplSet } from "mongodb-memory-server";

test("API starts against a MongoDB replica set", { timeout: 120000 }, async () => {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  let server: import("node:http").Server | undefined;
  let closeDatabase: (() => Promise<void>) | undefined;

  try {
    process.env.NODE_ENV = "test";
    process.env.MONGODB_URI = replicaSet.getUri();
    process.env.DB_NAME = "medora_integration";
    process.env.JWT_SECRET = "integration-test-secret-with-more-than-32-characters";
    process.env.CLIENT_URL = "http://localhost:3000";
    process.env.GOOGLE_API_KEY = "";
    process.env.STRIPE_SECRET_KEY = "";
    process.env.STRIPE_WEBHOOK_SECRET = "";

    const [{ default: app }, database] = await Promise.all([
      import("../../src/app.js"),
      import("../../src/config/database.js"),
    ]);
    closeDatabase = database.closeDatabase;
    await database.connectDatabase();

    server = app.listen(0);
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const response = await fetch(`http://127.0.0.1:${address.port}/health`);
    const body = await response.json() as { success: boolean; database: string };
    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.database, "connected");
  } finally {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server!.close((error) => error ? reject(error) : resolve())
      );
    }
    if (closeDatabase) await closeDatabase();
    await replicaSet.stop();
  }
});
