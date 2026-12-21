import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { startApiTestServer } from "../helpers/api-test-server.js";

test("registration, roles and doctor approval workflow", { timeout: 120000 }, async () => {
  const api = await startApiTestServer();
  try {
    const call = async (
      path: string,
      method = "GET",
      cookie?: string,
      body?: unknown,
      origin = "http://localhost:3000"
    ) => {
      const headers: Record<string, string> = { origin };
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
      name: "Admin", email: "admin@test.local",
      passwordHash: await bcrypt.hash("AdminPassword123!", 4),
      role: "ADMIN", accountStatus: "ACTIVE", emailVerifiedAt: null,
      createdAt: now, updatedAt: now, lastLoginAt: null,
    });

    const adminLogin = await call("/api/auth/login", "POST", undefined, {
      email: "admin@test.local", password: "AdminPassword123!",
    });
    assert.equal(adminLogin.response.status, 200);
    const admin = cookie(adminLogin.response);

    const patient = await call("/api/auth/register", "POST", undefined, {
      name: "Applicant", email: "applicant@test.local", password: "Password123!",
    });
    assert.equal(patient.response.status, 201);
    assert.equal(patient.data.data.user.role, "PATIENT");
    const applicant = cookie(patient.response);

    const forged = await call("/api/auth/register", "POST", undefined, {
      name: "Bad Actor", email: "forged@test.local", password: "Password123!", role: "ADMIN",
    });
    assert.equal(forged.response.status, 400);

    const duplicate = await call("/api/auth/register", "POST", undefined, {
      name: "Applicant", email: "APPLICANT@test.local", password: "Password123!",
    });
    assert.equal(duplicate.response.status, 409);

    const department = await call("/api/departments", "POST", admin, {
      name: "Cardiology", slug: "cardiology", description: "Specialty",
    });
    assert.equal(department.response.status, 201);

    const clinic = await call("/api/clinics", "POST", admin, {
      name: "Central Clinic", address: "12 Test Road, Dhaka", city: "Dhaka",
      phone: "+8801700000000",
    });
    assert.equal(clinic.response.status, 201);

    const application = {
      departmentId: department.data.data.id,
      clinicIds: [clinic.data.data.id],
      qualifications: ["MBBS"],
      experienceYears: 5,
      consultationFee: 1200,
      bio: "Experienced specialist with more than five years of practice.",
      licenseNumber: "LICENSE-001",
    };
    const applied = await call("/api/doctors/apply", "POST", applicant, application);
    assert.equal(applied.response.status, 201);
    const doctorId = applied.data.data.id as string;

    const me = await call("/api/auth/me", "GET", applicant);
    assert.equal(me.data.data.user.role, "DOCTOR");

    const pending = await call("/api/admin/doctors/pending?page=1&limit=10", "GET", admin);
    assert.equal(pending.response.status, 200);
    assert.equal(pending.data.meta.total, 1);
    assert.equal(pending.data.data[0].licenseNumber, "LICENSE-001");

    const rejected = await call(`/api/admin/doctors/${doctorId}/review`, "PATCH", admin, {
      status: "REJECTED", note: "Please provide an updated license.",
    });
    assert.equal(rejected.response.status, 200);
    assert.equal(rejected.data.data.verificationStatus, "REJECTED");

    const resubmitted = await call("/api/doctors/apply", "POST", applicant, {
      ...application,
      licenseNumber: "LICENSE-002",
    });
    assert.equal(resubmitted.response.status, 201);
    assert.equal(resubmitted.data.data.verificationStatus, "PENDING_REVIEW");

    const approved = await call(`/api/admin/doctors/${doctorId}/review`, "PATCH", admin, {
      status: "APPROVED", note: "Updated license reviewed.",
    });
    assert.equal(approved.response.status, 200);

    const profile = await call("/api/doctors/me", "GET", applicant);
    assert.equal(profile.response.status, 200);
    assert.equal(profile.data.data.licenseNumber, "LICENSE-002");

    const publicSearch = await call("/api/doctors?q=Applicant");
    assert.equal(publicSearch.response.status, 200);
    const publicDoctor = publicSearch.data.data[0];
    assert.equal("licenseNumber" in publicDoctor, false);
    assert.equal("verificationNote" in publicDoctor, false);

    const secondApply = await call("/api/doctors/apply", "POST", applicant, application);
    assert.equal(secondApply.response.status, 409);

    const badOrigin = await call(
      "/api/users/me",
      "PATCH",
      applicant,
      { name: "Blocked" },
      "https://untrusted.example"
    );
    assert.equal(badOrigin.response.status, 403);
  } finally {
    await api.stop();
  }
});
