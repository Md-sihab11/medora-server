import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "medora";
const LOOKAHEAD_DAYS = 45;
const DAILY_HOURS = [10, 15] as const;
const SLOT_DURATION_MINUTES = 30;

if (!uri) {
  throw new Error(
    "MONGODB_URI is missing. Configure the production database in your local .env before running this script."
  );
}

function dateInDhaka(dayOffset: number, hour: number): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";

  const base = new Date(
    Date.UTC(
      Number(part("year")),
      Number(part("month")) - 1,
      Number(part("day")) + dayOffset
    )
  );

  const date = base.toISOString().slice(0, 10);
  return new Date(
    `${date}T${String(hour).padStart(2, "0")}:00:00+06:00`
  );
}

async function main() {
  const client = new MongoClient(uri!);
  await client.connect();

  try {
    const database = client.db(dbName);
    const doctors = database.collection("doctors");
    const clinics = database.collection("clinics");
    const slots = database.collection("slots");

    const approvedDoctors = await doctors
      .find({ verificationStatus: "APPROVED" })
      .sort({ _id: 1 })
      .toArray();

    if (approvedDoctors.length === 0) {
      throw new Error(
        "No approved doctors found. Approve at least one doctor before creating demo availability."
      );
    }

    const now = new Date();
    let createdSlots = 0;
    let existingSlots = 0;
    let skippedDoctors = 0;

    console.log(`Approved doctors found: ${approvedDoctors.length}`);
    console.log(
      `Creating missing availability for the next ${LOOKAHEAD_DAYS} days (10:00 AM and 3:00 PM, Asia/Dhaka).`
    );

    for (const doctor of approvedDoctors) {
      const doctorId = doctor._id as ObjectId;
      const clinicIds = Array.isArray(doctor.clinicIds)
        ? (doctor.clinicIds as ObjectId[])
        : [];

      const clinic = clinicIds.length
        ? await clinics.findOne({
            _id: { $in: clinicIds },
            isActive: true,
          })
        : null;

      if (!clinic) {
        skippedDoctors += 1;
        console.log(
          `Skipped ${doctorId.toString()}: no assigned active clinic.`
        );
        continue;
      }

      let doctorCreated = 0;

      for (let dayOffset = 1; dayOffset <= LOOKAHEAD_DAYS; dayOffset += 1) {
        for (const hour of DAILY_HOURS) {
          const startAt = dateInDhaka(dayOffset, hour);
          if (startAt <= now) continue;

          const existing = await slots.findOne({
            doctorId,
            startAt,
          });

          // Preserve existing slots, including slots already booked.
          if (existing) {
            existingSlots += 1;
            continue;
          }

          const endAt = new Date(
            startAt.getTime() + SLOT_DURATION_MINUTES * 60 * 1000
          );

          await slots.insertOne({
            _id: new ObjectId(),
            doctorId,
            clinicId: clinic._id,
            startAt,
            endAt,
            status: "AVAILABLE",
            consultationFee: doctor.consultationFee,
            mode: "IN_PERSON",
            createdAt: now,
            updatedAt: now,
          });

          createdSlots += 1;
          doctorCreated += 1;
        }
      }

      console.log(
        `Doctor ${doctorId.toString()}: ${doctorCreated} new slots added.`
      );
    }

    console.log("Medora demo availability setup complete.");
    console.log(`New available slots created: ${createdSlots}`);
    console.log(`Existing slots preserved: ${existingSlots}`);
    console.log(`Doctors skipped (no active assigned clinic): ${skippedDoctors}`);
    console.log(
      "No users, doctor profiles, existing appointments, or booked slots were changed."
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error("Medora demo availability setup failed:", error);
  process.exitCode = 1;
});
