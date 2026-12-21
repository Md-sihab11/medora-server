import { once } from "node:events";
import { MongoMemoryReplSet } from "mongodb-memory-server";

export const startApiTestServer = async () => {
  const replicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  let server: import("node:http").Server | undefined;
  let closeDatabase: (() => Promise<void>) | undefined;

  try {
    process.env.NODE_ENV = "test";
    process.env.MONGODB_URI = replicaSet.getUri();
    process.env.DB_NAME = "medora_integration";
    process.env.JWT_SECRET = "integration-test-secret-with-more-than-32-characters";
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.CLIENT_URL = "http://localhost:3000";
    process.env.GOOGLE_API_KEY = "";
    process.env.STRIPE_SECRET_KEY = "";
    process.env.STRIPE_WEBHOOK_SECRET = "";
    process.env.STRIPE_PUBLISHABLE_KEY = "";

    const [
      { default: app },
      database,
      users,
      departments,
      clinics,
      doctors,
      availability,
      appointments,
      payments,
      prescriptions,
      reviews,
      medicalRecords,
    ] = await Promise.all([
      import("../../src/app.js"),
      import("../../src/config/database.js"),
      import("../../src/modules/users/index.js"),
      import("../../src/modules/departments/index.js"),
      import("../../src/modules/clinics/index.js"),
      import("../../src/modules/doctors/index.js"),
      import("../../src/modules/availability/index.js"),
      import("../../src/modules/appointments/index.js"),
      import("../../src/modules/payments/index.js"),
      import("../../src/modules/prescriptions/index.js"),
      import("../../src/modules/reviews/index.js"),
      import("../../src/modules/medical-records/index.js"),
    ]);

    closeDatabase = database.closeDatabase;
    await database.connectDatabase();

    await Promise.all([
      users.ensureUserIndexes(),
      departments.ensureDepartmentIndexes(),
      clinics.ensureClinicIndexes(),
      doctors.ensureDoctorIndexes(),
      availability.ensureAvailabilityIndexes(),
      appointments.ensureAppointmentIndexes(),
      payments.ensurePaymentIndexes(),
      prescriptions.ensurePrescriptionIndexes(),
      reviews.ensureReviewIndexes(),
      medicalRecords.ensureMedicalRecordIndexes(),
    ]);

    server = app.listen(0);
    await once(server, "listening");
    const address = server.address();

    if (!address || typeof address === "string") {
      throw new Error("Could not determine integration test server port");
    }

    return {
      baseUrl: `http://127.0.0.1:${address.port}`,
      database: database.getDatabase(),
      stop: async () => {
        if (server) {
          await new Promise<void>((resolve, reject) =>
            server!.close((error) => error ? reject(error) : resolve())
          );
          server = undefined;
        }
        if (closeDatabase) await closeDatabase();
        await replicaSet.stop();
      },
    };
  } catch (error) {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    if (closeDatabase) await closeDatabase();
    await replicaSet.stop();
    throw error;
  }
};
