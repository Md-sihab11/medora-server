import { MongoClient, type Db } from "mongodb";
import { env } from "./env.js";

const client = new MongoClient(env.MONGODB_URI, {
  connectTimeoutMS: 10_000,
  serverSelectionTimeoutMS: 10_000,
  maxPoolSize: 30,
  minPoolSize: 0,
});

let database: Db | undefined;

export const connectDatabase = async (): Promise<void> => {
  await client.connect();

  database = client.db(env.DB_NAME);
  await database.command({ ping: 1 });

  console.log(`MongoDB connected: ${env.DB_NAME}`);
};

export const getDatabase = (): Db => {
  if (!database) {
    throw new Error("Database is not connected");
  }
  return database;
};

export const getMongoClient = (): MongoClient => client;

export const closeDatabase = async (): Promise<void> => {
  database = undefined;
  await client.close();
};
