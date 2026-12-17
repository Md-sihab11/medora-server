
import dns from "node:dns";
import { MongoClient, type Db } from "mongodb";
import { env } from "./env.js";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const client = new MongoClient(env.MONGODB_URI);

let database: Db;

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

export const closeDatabase = async (): Promise<void> => {
    await client.close();
};
