import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { startApiTestServer } from "../helpers/api-test-server.js";

test("booking is atomic under concurrency and cancellation releases its slot", { timeout: 120000 }, async () => {
  const api = await startApiTestServer();
  try {
    const call = async (path: string, method = "GET", cookie?: string, body?: unknown) => {
      const headers: Record<string, string> = { origin: "http://localhost:3000" };
      if (cookie) headers.cookie = cookie;
      if (body !== undefined) headers["content-type"] = "application/json";
      const response = await fetch(api.baseUrl + path, {
        method, headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { response, data: await response.json() as Record<string, any> };
    };
    const cookie = (response: Response) => {
      const value = response.headers.get("set-cookie");
      assert.ok(value);
      return value.split(";")[0]!;
    };

    const now = new Date();
    const users = await import("../../src/modules/users/index.js");
    await users.insertUser({
      name: "Admin", email: "admin@booking.test",
      passwordHash: await bcrypt.hash("AdminPassword123!", 4),
      role: "ADMIN", accountStatus: "ACTIVE", emailVerifiedAt: null,
      createdAt: now, updatedAt: now, lastLoginAt: null,
    });

    const adminLogin = await call("/api/auth/login", "POST", undefined, {
      email: "admin@booking.test", password: "AdminPassword123!",
    });
    const admin = cookie(adminLogin.response);

    const doctorRegistration = await call("/api/auth/register", "POST", undefined, {
      name: "Approved Doctor", email: "doctor@booking.test", password: "Password123!",
    });
    const doctor = cookie(doctorRegistration.response);

    const patientRegistration = await call("/api/auth/register", "POST", undefined, {
      name: "Patient", email: "patient@booking.test", password: "Password123!",
    });
    const patient = cookie(patientRegistration.response);

    const department = await call("/api/departments", "POST", admin, {
      name: "Family Medicine", slug: "family-medicine",
    });
    const clinic = await call("/api/clinics", "POST", admin, {
      name: "North Clinic", address: "20 North Road, Dhaka", city: "Dhaka",
      phone: "+8801700000000",
    });

    const application = await call("/api/doctors/apply", "POST", doctor, {
      departmentId: department.data.data.id,
      clinicIds: [clinic.data.data.id],
      qualifications: ["MBBS"],
      experienceYears: 4,
      consultationFee: 1000,
      bio: "Experienced family doctor with patient-focused clinical practice.",
      licenseNumber: "BOOKING-LICENSE",
    });
    const doctorId = application.data.data.id as string;
    const approval = await call(`/api/admin/doctors/${doctorId}/review`, "PATCH", admin, {
      status: "APPROVED",
    });
    assert.equal(approval.response.status, 200);

    const makeSlot = async (hoursAhead: number) => {
      const start = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 30 * 60 * 1000);
      return call("/api/availability", "POST", doctor, {
        clinicId: clinic.data.data.id,
        startAt: start.toISOString(),
        endAt: end.toISOString(),
      consultationFee: 1200,
      consultationMode: "IN_PERSON",
      });
    };

    const slot = await makeSlot(3);
    assert.equal(slot.response.status, 201);
    const slotId = slot.data.data.id as string;

    const overlap = await call("/api/availability", "POST", doctor, {
      clinicId: clinic.data.data.id,
      startAt: new Date(Date.parse(slot.data.data.startAt) + 5 * 60 * 1000).toISOString(),
      endAt: new Date(Date.parse(slot.data.data.endAt) + 10 * 60 * 1000).toISOString(),
      consultationFee: 1200,
      consultationMode: "IN_PERSON",
    });
    assert.equal(overlap.response.status, 409);

    const race = await Promise.all([
      call("/api/appointments", "POST", patient, { slotId, reason: "Routine consultation" }),
      call("/api/appointments", "POST", patient, { slotId, reason: "Routine consultation" }),
    ]);
    assert.equal(race.filter((result) => result.response.status === 201).length, 1);
    assert.equal(race.filter((result) => result.response.status === 409).length, 1);

    const created = race.find((result) => result.response.status === 201)!;
    const appointmentId = created.data.data.id as string;
    const cancellation = await call(`/api/appointments/${appointmentId}/status`, "PATCH", patient, {
      status: "CANCELLED",
    });
    assert.equal(cancellation.response.status, 200);

    const slotDocument = await api.database.collection("slots").findOne({
      _id: new ObjectId(slotId),
    });
    assert.equal(slotDocument?.status, "AVAILABLE");

    const invalidPage = await call("/api/appointments/me?page=0", "GET", patient);
    assert.equal(invalidPage.response.status, 400);

    const listing = await call("/api/appointments/me?page=1&limit=10", "GET", patient);
    assert.equal(listing.response.status, 200);
    assert.equal(listing.data.meta.total, 1);
  } finally {
    await api.stop();
  }
});
