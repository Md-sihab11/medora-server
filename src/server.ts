
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, closeDatabase } from "./config/database.js";
import { ensureUserIndexes } from "./modules/users/index.js";
import { ensureDepartmentIndexes } from "./modules/departments/index.js";
import { ensureClinicIndexes } from "./modules/clinics/index.js";
import { ensureDoctorIndexes } from "./modules/doctors/index.js";
import { ensureAvailabilityIndexes } from "./modules/availability/index.js";
import { ensureAppointmentIndexes } from "./modules/appointments/index.js";
import { ensurePrescriptionIndexes } from "./modules/prescriptions/index.js";
import { ensureReviewIndexes } from "./modules/reviews/index.js";
import { ensurePaymentIndexes } from "./modules/payments/index.js";
import { ensureSupportIndexes } from "./modules/support/index.js";
import { ensureMedicalRecordIndexes } from "./modules/medical-records/index.js";

const startServer = async (): Promise<void> => {
    try {
        await connectDatabase();
        await ensureUserIndexes();
        await ensureDepartmentIndexes();
        await ensureClinicIndexes();
        await ensureDoctorIndexes();
        await ensureAvailabilityIndexes();
        await ensureAppointmentIndexes();
        await ensurePaymentIndexes();
        await ensurePrescriptionIndexes();
        await ensureReviewIndexes();
        await ensureSupportIndexes();
        await ensureMedicalRecordIndexes();

        const server = app.listen(env.PORT, () => {
            console.log(`CareSync API running on port ${env.PORT}`);
        });

        const shutdown = async () => {
            console.log("Shutting down CareSync API...");

            server.close(async () => {
                await closeDatabase();
                process.exit(0);
            });
        };

        process.on("SIGINT", shutdown);
        process.on("SIGTERM", shutdown);
    } catch (error) {
        console.error("Failed to start CareSync API:", error);
        process.exit(1);
    }
};

void startServer();
