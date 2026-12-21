import test from "node:test";
import assert from "node:assert/strict";
import { createDepartmentSchema, updateDepartmentSchema } from "../../src/modules/departments/department.schemas.js";
import { createClinicSchema } from "../../src/modules/clinics/clinic.schemas.js";
import { applyDoctorSchema, reviewDoctorSchema } from "../../src/modules/doctors/doctor.schemas.js";
import { createSlotSchema } from "../../src/modules/availability/availability.schemas.js";
import { bookAppointmentSchema, appointmentStatusSchema } from "../../src/modules/appointments/appointment.schemas.js";
import { createCheckoutSchema } from "../../src/modules/payments/payment.schemas.js";
import { createPrescriptionSchema } from "../../src/modules/prescriptions/prescription.schemas.js";
import { createReviewSchema } from "../../src/modules/reviews/review.schemas.js";
import { triageSchema } from "../../src/modules/ai/triage.schemas.js";

test("department schema accepts valid slug and rejects unknown trusted fields", () => {
  assert.equal(createDepartmentSchema.safeParse({ name: "Cardiology", slug: "cardiology", description: "" }).success, true);
  assert.equal(createDepartmentSchema.safeParse({ name: "Cardiology", slug: "Cardiology", role: "ADMIN" }).success, false);
});

test("department update requires at least one allowed field", () => {
  assert.equal(updateDepartmentSchema.safeParse({}).success, false);
  assert.equal(updateDepartmentSchema.safeParse({ isActive: false }).success, true);
});

test("clinic schema requires a meaningful address", () => {
  assert.equal(createClinicSchema.safeParse({ name: "Central Clinic", description: "", address: "12 Main Road", city: "Dhaka", phone: "+8801000000000" }).success, true);
  assert.equal(createClinicSchema.safeParse({ name: "A", address: "x", city: "D", phone: "1" }).success, false);
});

test("doctor application cannot supply review status or reviewer fields", () => {
  const valid = { departmentId: "507f1f77bcf86cd799439011", clinicIds: ["507f1f77bcf86cd799439012"], qualifications: ["MBBS"], experienceYears: 4, consultationFee: 800, bio: "Experienced medical professional with clinical practice.", licenseNumber: "BMDC-1234" };
  assert.equal(applyDoctorSchema.safeParse(valid).success, true);
  assert.equal(applyDoctorSchema.safeParse({ ...valid, verificationStatus: "APPROVED" }).success, false);
  assert.equal(reviewDoctorSchema.safeParse({ status: "APPROVED", note: "Verified" }).success, true);
});

test("slot schema requires end time after start time", () => {
  assert.equal(createSlotSchema.safeParse({ clinicId: "507f1f77bcf86cd799439012", startAt: "2030-01-01T10:00:00.000Z", endAt: "2030-01-01T10:30:00.000Z", consultationFee: 1000, consultationMode: "ONLINE" }).success, true);
  assert.equal(createSlotSchema.safeParse({ clinicId: "507f1f77bcf86cd799439012", startAt: "2030-01-01T10:30:00.000Z", endAt: "2030-01-01T10:00:00.000Z", consultationFee: 1000, consultationMode: "ONLINE" }).success, false);
});

test("appointment booking accepts a slot reference and rejects client-owned identifiers", () => {
  assert.equal(bookAppointmentSchema.safeParse({ slotId: "507f1f77bcf86cd799439012", reason: "Regular consultation" }).success, true);
  assert.equal(bookAppointmentSchema.safeParse({ slotId: "507f1f77bcf86cd799439012", reason: "Regular consultation", patientId: "507f1f77bcf86cd799439013" }).success, false);
});

test("appointment status schema only accepts supported state transitions", () => {
  assert.equal(appointmentStatusSchema.safeParse({ status: "COMPLETED" }).success, true);
  assert.equal(appointmentStatusSchema.safeParse({ status: "CANCELLED" }).success, true);
  assert.equal(appointmentStatusSchema.safeParse({ status: "PAID" }).success, false);
  assert.equal(appointmentStatusSchema.safeParse({ status: "CANCELLED", paymentStatus: "PAID" }).success, false);
});

test("payment checkout schema accepts a valid appointment ID only", () => {
  assert.equal(createCheckoutSchema.safeParse({ appointmentId: "507f1f77bcf86cd799439012" }).success, true);
  assert.equal(createCheckoutSchema.safeParse({ appointmentId: "not-an-object-id" }).success, false);
  assert.equal(createCheckoutSchema.safeParse({ appointmentId: "507f1f77bcf86cd799439012", amount: 1 }).success, false);
});

test("prescription schema validates medicine instructions", () => {
  assert.equal(createPrescriptionSchema.safeParse({ appointmentId: "507f1f77bcf86cd799439012", diagnosisNotes: "Clinical notes", medicines: [{ name: "Example", dosage: "1 tablet", frequency: "Twice daily", duration: "5 days", instructions: "After food" }], advice: "Follow up" }).success, true);
});

test("review schema restricts ratings to one through five", () => {
  assert.equal(createReviewSchema.safeParse({ appointmentId: "507f1f77bcf86cd799439012", rating: 5, comment: "Good care" }).success, true);
  assert.equal(createReviewSchema.safeParse({ appointmentId: "507f1f77bcf86cd799439012", rating: 6 }).success, false);
});

test("triage schema bounds symptom input", () => {
  assert.equal(triageSchema.safeParse({ symptoms: "I have had a headache for three days." }).success, true);
  assert.equal(triageSchema.safeParse({ symptoms: "short" }).success, false);
});
