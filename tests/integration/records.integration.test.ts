import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { startApiTestServer } from "../helpers/api-test-server.js";

test("completed appointments support prescriptions, reviews and payment guards", { timeout: 120000 }, async () => {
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
      name: "Admin", email: "admin@records.test",
      passwordHash: await bcrypt.hash("AdminPassword123!", 4),
      role: "ADMIN", accountStatus: "ACTIVE", emailVerifiedAt: null,
      createdAt: now, updatedAt: now, lastLoginAt: null,
    });

    const adminLogin = await call("/api/auth/login", "POST", undefined, {
      email: "admin@records.test", password: "AdminPassword123!",
    });
    const admin = cookie(adminLogin.response);
    const doctorLogin = await call("/api/auth/register", "POST", undefined, {
      name: "Doctor", email: "doctor@records.test", password: "Password123!",
    });
    const doctor = cookie(doctorLogin.response);
    const patientLogin = await call("/api/auth/register", "POST", undefined, {
      name: "Patient", email: "patient@records.test", password: "Password123!",
    });
    const patient = cookie(patientLogin.response);

    const department = await call("/api/departments", "POST", admin, {
      name: "General Practice", slug: "general-practice",
    });
    const clinic = await call("/api/clinics", "POST", admin, {
      name: "Records Clinic", address: "1 Test Street, Dhaka", city: "Dhaka",
      phone: "+8801700000000",
    });

    const application = await call("/api/doctors/apply", "POST", doctor, {
      departmentId: department.data.data.id,
      clinicIds: [clinic.data.data.id],
      qualifications: ["MBBS"],
      experienceYears: 3,
      consultationFee: 900,
      bio: "A qualified practitioner with experience in general consultations.",
      licenseNumber: "RECORDS-LICENSE",
    });
    const doctorId = application.data.data.id as string;
    const approved = await call(`/api/admin/doctors/${doctorId}/review`, "PATCH", admin, {
      status: "APPROVED",
    });
    assert.equal(approved.response.status, 200);

    const start = new Date(Date.now() + 4 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const slot = await call("/api/availability", "POST", doctor, {
      clinicId: clinic.data.data.id,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      consultationFee: 900,
      consultationMode: "ONLINE",
    });
    assert.equal(slot.response.status, 201);

    const booking = await call("/api/appointments", "POST", patient, {
      slotId: slot.data.data.id, reason: "Follow-up visit",
    });
    assert.equal(booking.response.status, 201);
    const appointmentId = booking.data.data.id as string;

    await api.database.collection("appointments").updateOne(
      { _id: new ObjectId(appointmentId) },
      { $set: {
        startAt: new Date(Date.now() - 60 * 60 * 1000),
        endAt: new Date(Date.now() - 15 * 60 * 1000),
      } }
    );

    const inProgress = await call(`/api/appointments/${appointmentId}/status`, "PATCH", doctor, {
      status: "IN_PROGRESS",
    });
    assert.equal(inProgress.response.status, 200);

    const completed = await call(`/api/appointments/${appointmentId}/status`, "PATCH", doctor, {
      status: "COMPLETED",
    });
    assert.equal(completed.response.status, 200);

    const prescription = {
      appointmentId,
      diagnosisNotes: "Integration record notes.",
      medicines: [{
        name: "Example",
        dosage: "One tablet",
        frequency: "Once daily",
        duration: "Three days",
        instructions: "As directed",
      }],
      advice: "Attend the scheduled follow-up.",
    };
    const createdPrescription = await call("/api/prescriptions", "POST", doctor, prescription);
    assert.equal(createdPrescription.response.status, 201);

    const duplicatePrescription = await call("/api/prescriptions", "POST", doctor, prescription);
    assert.equal(duplicatePrescription.response.status, 409);

    const prescriptions = await call("/api/prescriptions/me?page=1&limit=10", "GET", patient);
    assert.equal(prescriptions.response.status, 200);
    assert.equal(prescriptions.data.meta.total, 1);
    assert.equal(prescriptions.data.data[0].diagnosisNotes, "Integration record notes.");

    const review = await call("/api/reviews", "POST", patient, {
      appointmentId, rating: 5, comment: "Helpful consultation.",
    });
    assert.equal(review.response.status, 201);

    const duplicateReview = await call("/api/reviews", "POST", patient, {
      appointmentId, rating: 4, comment: "Duplicate review.",
    });
    assert.equal(duplicateReview.response.status, 409);

    const publicReviews = await call(`/api/reviews/doctor/${doctorId}?page=1&limit=10`);
    assert.equal(publicReviews.response.status, 200);
    assert.equal(publicReviews.data.data.rating.average, 5);
    assert.equal(publicReviews.data.meta.total, 1);

    const disabledCheckout = await call("/api/payments/checkout", "POST", patient, {
      appointmentId,
    });
    assert.equal(disabledCheckout.response.status, 503);

    const analytics = await call("/api/analytics/operator", "GET", admin);
    assert.equal(analytics.response.status, 200);
    assert.equal(analytics.data.data.totalAppointments, 1);
  } finally {
    await api.stop();
  }
});
