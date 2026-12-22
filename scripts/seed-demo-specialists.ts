import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { MongoClient, ObjectId } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "medora";

if (!uri) {
  throw new Error("MONGODB_URI is missing. Configure the backend .env before running the demo seeder.");
}

const DEMO_PASSWORD = process.env.DEMO_DOCTOR_PASSWORD;

const profiles = [
  {
    name: "Dr. Arif Hossain",
    email: "demo.arif.cardiology@medora.test",
    department: "Cardiology",
    slug: "cardiology",
    pattern: /cardio|heart/i,
    qualifications: ["MBBS", "FCPS (Cardiology)"],
    experienceYears: 12,
    consultationFee: 1000,
    bio: "Demo cardiology profile focused on preventive heart care, blood pressure review and general cardiac consultation.",
    avatarUrl: "https://randomuser.me/api/portraits/men/32.jpg",
  },
  {
    name: "Dr. Nusrat Jahan",
    email: "demo.nusrat.dermatology@medora.test",
    department: "Dermatology",
    slug: "dermatology",
    pattern: /dermat|skin/i,
    qualifications: ["MBBS", "DDV"],
    experienceYears: 9,
    consultationFee: 800,
    bio: "Demo dermatology profile for general skin, hair and allergy-related consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/women/44.jpg",
  },
  {
    name: "Dr. Tanvir Ahmed",
    email: "demo.tanvir.neurology@medora.test",
    department: "Neurology",
    slug: "neurology",
    pattern: /neuro|brain/i,
    qualifications: ["MBBS", "MD (Neurology)"],
    experienceYears: 14,
    consultationFee: 1200,
    bio: "Demo neurology profile for headache, nerve and general neurological consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/men/46.jpg",
  },
  {
    name: "Dr. Farhana Islam",
    email: "demo.farhana.pediatrics@medora.test",
    department: "Pediatrics",
    slug: "pediatrics",
    pattern: /pediatr|paediatr|child/i,
    qualifications: ["MBBS", "FCPS (Pediatrics)"],
    experienceYears: 11,
    consultationFee: 900,
    bio: "Demo pediatrics profile for general child health consultations and routine follow-up.",
    avatarUrl: "https://randomuser.me/api/portraits/women/68.jpg",
  },
  {
    name: "Dr. Mahmud Hasan",
    email: "demo.mahmud.orthopedics@medora.test",
    department: "Orthopedics",
    slug: "orthopedics",
    pattern: /ortho|bone|joint/i,
    qualifications: ["MBBS", "MS (Orthopedics)"],
    experienceYears: 10,
    consultationFee: 1000,
    bio: "Demo orthopedic profile for general bone, joint and mobility consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/men/22.jpg",
  },
  {
    name: "Dr. Sadia Rahman",
    email: "demo.sadia.gynecology@medora.test",
    department: "Gynecology",
    slug: "gynecology",
    pattern: /gynae|gyne|obstet|women/i,
    qualifications: ["MBBS", "FCPS (Obstetrics and Gynaecology)"],
    experienceYears: 13,
    consultationFee: 1100,
    bio: "Demo gynecology profile for women's health and general reproductive health consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/women/57.jpg",
  },
  {
    name: "Dr. Imran Chowdhury",
    email: "demo.imran.generalmedicine@medora.test",
    department: "General Medicine",
    slug: "general-medicine",
    pattern: /general|medicine|family/i,
    qualifications: ["MBBS", "FCPS (Medicine)"],
    experienceYears: 8,
    consultationFee: 600,
    bio: "Demo general medicine profile for primary-care consultations and common health concerns.",
    avatarUrl: "https://randomuser.me/api/portraits/men/75.jpg",
  },
  {
    name: "Dr. Samira Akter",
    email: "demo.samira.gastroenterology@medora.test",
    department: "Gastroenterology",
    slug: "gastroenterology",
    pattern: /gastro|digest/i,
    qualifications: ["MBBS", "MD (Gastroenterology)"],
    experienceYears: 9,
    consultationFee: 850,
    bio: "Demo gastroenterology profile for general digestive and stomach-related consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/women/29.jpg",
  },
  {
    name: "Dr. Faisal Karim",
    email: "demo.faisal.dental@medora.test",
    department: "Dental",
    slug: "dental",
    pattern: /dental|dent/i,
    qualifications: ["BDS", "FCPS (Conservative Dentistry)"],
    experienceYears: 7,
    consultationFee: 700,
    bio: "Demo dental profile for general oral health and dental consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/men/91.jpg",
  },
  {
    name: "Dr. Lamia Noor",
    email: "demo.lamia.ent@medora.test",
    department: "ENT",
    slug: "ent",
    pattern: /\bent\b|otolaryng|ear.*nose/i,
    qualifications: ["MBBS", "DLO"],
    experienceYears: 8,
    consultationFee: 750,
    bio: "Demo ENT profile for general ear, nose and throat consultations.",
    avatarUrl: "https://randomuser.me/api/portraits/women/12.jpg",
  },
];

function dateInDhaka(offsetDays: number, hour: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const base = new Date(Date.UTC(
    Number(part("year")),
    Number(part("month")) - 1,
    Number(part("day")) + offsetDays
  ));
  const date = base.toISOString().slice(0, 10);
  return new Date(`${date}T${String(hour).padStart(2, "0")}:00:00+06:00`);
}

async function main() {
  const client = new MongoClient(uri!);
  await client.connect();

  try {
    const database = client.db(dbName);
    const users = database.collection("users");
    const departments = database.collection("departments");
    const clinics = database.collection("clinics");
    const doctors = database.collection("doctors");
    const slots = database.collection("slots");

    const activeClinics = await clinics.find({ isActive: true }).toArray();
    if (activeClinics.length === 0) {
      throw new Error("No active clinics found. Add at least one active clinic before seeding specialists.");
    }

    const admin = await users.findOne({ role: "ADMIN" });
    const now = new Date();
    const passwordToHash = DEMO_PASSWORD || randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(passwordToHash, 12);

    let createdDoctors = 0;
    let updatedDoctors = 0;
    let createdSlots = 0;

    for (const [index, profile] of profiles.entries()) {
      let department = await departments.findOne({
        isActive: true,
        $or: [
          { name: { $regex: profile.pattern } },
          { slug: { $regex: profile.pattern } },
        ],
      });

      if (!department) {
        const departmentId = new ObjectId();
        department = {
          _id: departmentId,
          name: profile.department,
          slug: profile.slug,
          description: `Demo department record for ${profile.department} specialists.`,
          imageUrl: null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
        await departments.insertOne(department);
      }

      const clinic = activeClinics[index % activeClinics.length];
      const email = profile.email.toLowerCase();
      let user = await users.findOne({ email });

      if (user && user.role !== "DOCTOR") {
        throw new Error(`Cannot seed ${email}: an account with this email already exists with a non-doctor role.`);
      }

      if (!user) {
        const userId = new ObjectId();
        const userDoc = {
          _id: userId,
          name: profile.name,
          email,
          passwordHash,
          phone: null,
          bio: profile.bio,
          avatarUrl: profile.avatarUrl,
          role: "DOCTOR",
          accountStatus: "ACTIVE",
          emailVerifiedAt: now,
          createdAt: now,
          updatedAt: now,
          lastLoginAt: null,
        };
        await users.insertOne(userDoc);
        user = userDoc;
      } else {
        await users.updateOne(
          { _id: user._id },
          {
            $set: {
              name: profile.name,
              avatarUrl: profile.avatarUrl,
              bio: profile.bio,
              role: "DOCTOR",
              accountStatus: "ACTIVE",
              updatedAt: now,
            },
          }
        );
      }

      const existingDoctor = await doctors.findOne({ userId: user._id });
      const doctorId = existingDoctor?._id ?? new ObjectId();
      const doctorDoc = {
        _id: doctorId,
        userId: user._id,
        departmentId: department._id,
        clinicIds: [clinic._id],
        qualifications: profile.qualifications,
        experienceYears: profile.experienceYears,
        consultationFee: profile.consultationFee,
        bio: profile.bio,
        licenseNumber: `DEMO-LIC-${String(index + 1).padStart(4, "0")}`,
        verificationStatus: "APPROVED",
        verificationNote: "Demo profile generated by the Medora demo data seeder.",
        createdAt: existingDoctor?.createdAt ?? now,
        updatedAt: now,
        reviewedAt: now,
        reviewedBy: admin?._id ?? null,
      };

      const { _id: _doctorId, ...doctorFields } = doctorDoc;
      await doctors.updateOne(
        { userId: user._id },
        { $set: doctorFields, $setOnInsert: { _id: doctorId } },
        { upsert: true }
      );

      if (existingDoctor) updatedDoctors += 1;
      else createdDoctors += 1;

      for (const offset of [1, 2, 4]) {
        for (const hour of [10, 15]) {
          const startAt = dateInDhaka(offset, hour);
          const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);
          const existingSlot = await slots.findOne({ doctorId, startAt });
          if (existingSlot) continue;

          await slots.insertOne({
            _id: new ObjectId(),
            doctorId,
            clinicId: clinic._id,
            startAt,
            endAt,
            status: "AVAILABLE",
            createdAt: now,
            updatedAt: now,
          });
          createdSlots += 1;
        }
      }
    }

    console.log("Medora demo data seed complete.");
    console.log(`Doctors created: ${createdDoctors}`);
    console.log(`Doctors updated: ${updatedDoctors}`);
    console.log(`Future booking slots created: ${createdSlots}`);
    console.log("Demo email addresses use @medora.test and profiles are marked with DEMO-LIC.");
    if (!DEMO_PASSWORD) {
      console.log("Doctor demo passwords were generated randomly and were not printed. Set DEMO_DOCTOR_PASSWORD before running if doctor logins are needed.");
    }
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error("Medora demo seed failed:", error);
  process.exitCode = 1;
});
