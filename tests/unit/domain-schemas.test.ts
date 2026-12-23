
import test from "node:test";
import assert from "node:assert/strict";

import {
  registerSchema,
  loginSchema,
} from "../../src/modules/auth/auth.schemas.js";

import {
  updateMyProfileSchema,
} from "../../src/modules/users/user.schemas.js";

import {
  applyDoctorSchema,
  reviewDoctorSchema,
  searchDoctorsQuerySchema,
} from "../../src/modules/doctors/doctor.schemas.js";

import {
  createDepartmentSchema,
  updateDepartmentSchema,
} from "../../src/modules/departments/department.schemas.js";

import {
  createClinicSchema,
  updateClinicSchema,
} from "../../src/modules/clinics/clinic.schemas.js";

import {
  createSlotSchema,
  updateSlotSchema,
} from "../../src/modules/availability/availability.schemas.js";

import {
  bookAppointmentSchema,
  appointmentStatusSchema,
  attendanceSchema,
  consultationNotesSchema,
} from "../../src/modules/appointments/appointment.schemas.js";

import {
  createCheckoutSchema,
} from "../../src/modules/payments/payment.schemas.js";

import {
  createPrescriptionSchema,
} from "../../src/modules/prescriptions/prescription.schemas.js";

import {
  createReviewSchema,
} from "../../src/modules/reviews/review.schemas.js";

import {
  triageSchema,
  matchDoctorsSchema,
} from "../../src/modules/ai/triage.schemas.js";

import {
  createSupportTicketSchema,
  updateSupportTicketSchema,
} from "../../src/modules/support/support.schemas.js";
import { updateUserRoleSchema } from "../../src/modules/admin/admin.schemas.js";
import { createContactMessageSchema, updateContactMessageSchema } from "../../src/modules/contact/contact.schemas.js";

import { uploadImageSchema } from "../../src/modules/uploads/upload.schemas.js";

const validObjectId = "507f1f77bcf86cd799439011";

// AUTH

test("register schema accepts valid registration data", () => {
  assert.equal(
    registerSchema.safeParse({
      name: "Shihab Mazumder",
      email: "shihab@example.com",
      password: "StrongPass123",
      avatarUrl: "https://i.ibb.co/example/avatar.png",
    }).success,
    true
  );
});

test("register schema rejects weak passwords and unknown fields", () => {
  assert.equal(registerSchema.safeParse({ name: "Shihab", email: "shihab@example.com", password: "weakpassword" }).success, false);
  assert.equal(registerSchema.safeParse({ name: "Shihab", email: "shihab@example.com", password: "UPPERCASE123" }).success, false);
  assert.equal(registerSchema.safeParse({ name: "Shihab", email: "shihab@example.com", password: "StrongPass123" }).success, true);

  assert.equal(
    registerSchema.safeParse({
      name: "Shihab",
      email: "shihab@example.com",
      password: "123",
    }).success,
    false
  );

  assert.equal(
    registerSchema.safeParse({
      name: "Shihab",
      email: "shihab@example.com",
      password: "StrongPass123",
      role: "ADMIN",
    }).success,
    false
  );
});

test("login schema validates credentials and optional account category", () => {
  assert.equal(
    loginSchema.safeParse({
      email: "shihab@example.com",
      password: "password123",
      role: "PATIENT",
    }).success,
    true
  );
  assert.equal(
    loginSchema.safeParse({
      email: "doctor@example.com",
      password: "password123",
      role: "DOCTOR",
    }).success,
    true
  );
  assert.equal(
    loginSchema.safeParse({
      email: "admin@example.com",
      password: "password123",
      role: "ADMIN",
    }).success,
    true
  );

  assert.equal(
    loginSchema.safeParse({
      email: "invalid-email",
      password: "password123",
      role: "PATIENT",
    }).success,
    false
  );
  assert.equal(
    loginSchema.safeParse({
      email: "shihab@example.com",
      password: "password123",
      role: "SUPER_ADMIN",
    }).success,
    false
  );
});

// USER PROFILE

test("profile update accepts valid editable fields", () => {
  assert.equal(
    updateMyProfileSchema.safeParse({
      name: "Updated Name",
      phone: "+8801712345678",
      bio: "Software engineering student",
      avatarUrl: "https://example.com/avatar.png",
    }).success,
    true
  );
});

test("profile update requires a field and does not allow removing an avatar", () => {
  assert.equal(updateMyProfileSchema.safeParse({}).success, false);
  assert.equal(updateMyProfileSchema.safeParse({ avatarUrl: null }).success, false);
  assert.equal(updateMyProfileSchema.safeParse({ avatarUrl: "http://example.com/avatar.png" }).success, false);
});

test("profile update rejects protected or unknown fields", () => {
  assert.equal(
    updateMyProfileSchema.safeParse({
      role: "ADMIN",
    }).success,
    false
  );
});

// DEPARTMENT

test("department schema accepts valid slug and rejects unknown trusted fields", () => {
  assert.equal(
    createDepartmentSchema.safeParse({
      name: "Cardiology",
      slug: "cardiology",
      description: "",
      imageUrl: "https://i.ibb.co/example/cardiology.png",
    }).success,
    true
  );

  assert.equal(
    createDepartmentSchema.safeParse({
      name: "Cardiology",
      slug: "cardiology",
      imageUrl: "http://example.com/cardiology.png",
    }).success,
    false
  );

  assert.equal(
    createDepartmentSchema.safeParse({
      name: "Cardiology",
      slug: "Cardiology",
      role: "ADMIN",
    }).success,
    false
  );
});

test("department card image is required on creation and cannot be cleared", () => {
  assert.equal(createDepartmentSchema.safeParse({
    name: "Cardiology", slug: "cardiology", description: ""
  }).success, false);
  assert.equal(updateDepartmentSchema.safeParse({ imageUrl: null }).success, false);
});

test("department update requires at least one allowed field", () => {
  assert.equal(
    updateDepartmentSchema.safeParse({}).success,
    false
  );

  assert.equal(
    updateDepartmentSchema.safeParse({
      isActive: false,
    }).success,
    true
  );

  assert.equal(
    updateDepartmentSchema.safeParse({
      imageUrl: "https://i.ibb.co/example/updated-cardiology.png",
    }).success,
    true
  );
});

// CLINIC

test("clinic schema requires a meaningful address", () => {
  assert.equal(
    createClinicSchema.safeParse({
      name: "Central Clinic",
      description: "",
      address: "12 Main Road",
      city: "Dhaka",
      phone: "+8801000000000",
      logoUrl: "https://i.ibb.co/example/logo.png",
      coverImageUrl: "https://i.ibb.co/example/cover.png",
    }).success,
    true
  );

  assert.equal(
    createClinicSchema.safeParse({
      name: "A",
      address: "x",
      city: "D",
      phone: "1",
    }).success,
    false
  );
  assert.equal(createClinicSchema.safeParse({
    name: "Central Clinic", description: "", address: "12 Main Road",
    city: "Dhaka", phone: "+8801000000000"
  }).success, false);
  assert.equal(updateClinicSchema.safeParse({ logoUrl: null }).success, false);
  assert.equal(updateClinicSchema.safeParse({ coverImageUrl: null }).success, false);
});

// DOCTOR

test("doctor application cannot supply review status or reviewer fields", () => {
  const valid = {
    departmentId: validObjectId,
    clinicIds: ["507f1f77bcf86cd799439012"],
    qualifications: ["MBBS"],
    experienceYears: 4,
    consultationFee: 800,
    bio: "Experienced medical professional with clinical practice.",
    licenseNumber: "BMDC-1234",
    licenseDocumentUrl: "https://i.ibb.co/example/bmdc-card.png",
    licenseDocumentName: "BMDC licence scan",
  };

  assert.equal(
    applyDoctorSchema.safeParse(valid).success,
    true
  );

  assert.equal(
    applyDoctorSchema.safeParse({
      ...valid,
      verificationStatus: "APPROVED",
    }).success,
    false
  );

  assert.equal(
    reviewDoctorSchema.safeParse({
      status: "APPROVED",
      note: "Verified",
    }).success,
    true
  );
});

test("doctor search accepts valid query filters", () => {
  const result = searchDoctorsQuerySchema.safeParse({
    q: "heart",
    city: "Dhaka",
    minFee: "500",
    maxFee: "2000",
    minExperience: "2",
    maxExperience: "20",
    sort: "fee-low",
    page: "1",
    limit: "10",
  });

  assert.equal(result.success, true);
});

test("doctor search rejects invalid ranges and sort values", () => {
  assert.equal(
    searchDoctorsQuerySchema.safeParse({
      minFee: "2000",
      maxFee: "500",
    }).success,
    false
  );

  assert.equal(
    searchDoctorsQuerySchema.safeParse({
      sort: "random",
    }).success,
    false
  );
});

// AVAILABILITY

test("slot schema requires end time after start time", () => {
  assert.equal(
    createSlotSchema.safeParse({
      clinicId: "507f1f77bcf86cd799439012",
      startAt: "2030-01-01T10:00:00.000Z",
      endAt: "2030-01-01T10:30:00.000Z",
    }).success,
    true
  );

  assert.equal(
    createSlotSchema.safeParse({
      clinicId: "507f1f77bcf86cd799439012",
      startAt: "2030-01-01T10:30:00.000Z",
      endAt: "2030-01-01T10:00:00.000Z",
    }).success,
    false
  );
});

test("slot update requires at least one valid time field", () => {
  assert.equal(
    updateSlotSchema.safeParse({}).success,
    false
  );

  assert.equal(
    updateSlotSchema.safeParse({
      startAt: "2030-01-01T10:00:00.000Z",
    }).success,
    true
  );
  assert.equal(updateSlotSchema.safeParse({ consultationFee: 1200, mode: "ONLINE" }).success, true);

  assert.equal(
    updateSlotSchema.safeParse({
      unknownField: true,
    }).success,
    false
  );
});

// APPOINTMENTS

test("appointment booking accepts a slot reference and rejects client-owned identifiers", () => {
  assert.equal(
    bookAppointmentSchema.safeParse({
      slotId: "507f1f77bcf86cd799439012",
      reason: "Regular consultation",
    }).success,
    true
  );

  assert.equal(
    bookAppointmentSchema.safeParse({
      slotId: "507f1f77bcf86cd799439012",
      reason: "Regular consultation",
      patientId: "507f1f77bcf86cd799439013",
    }).success,
    false
  );
});

test("appointment status schema only accepts supported state transitions", () => {
  assert.equal(
    appointmentStatusSchema.safeParse({
      status: "COMPLETED",
    }).success,
    true
  );

  assert.equal(
    appointmentStatusSchema.safeParse({
      status: "CANCELLED",
    }).success,
    true
  );
  assert.equal(appointmentStatusSchema.safeParse({ status: "IN_PROGRESS" }).success, true);
  assert.equal(attendanceSchema.safeParse({ attendanceStatus: "PRESENT" }).success, true);
  assert.equal(consultationNotesSchema.safeParse({ consultationNotes: "Clinical findings and follow-up plan." }).success, true);

  assert.equal(
    appointmentStatusSchema.safeParse({
      status: "PAID",
    }).success,
    false
  );

  assert.equal(
    appointmentStatusSchema.safeParse({
      status: "CANCELLED",
      paymentStatus: "PAID",
    }).success,
    false
  );
});

// PAYMENTS

test("payment checkout schema accepts a valid appointment ID only", () => {
  assert.equal(
    createCheckoutSchema.safeParse({
      appointmentId: validObjectId,
    }).success,
    true
  );

  assert.equal(
    createCheckoutSchema.safeParse({
      appointmentId: "not-an-object-id",
    }).success,
    false
  );

  assert.equal(
    createCheckoutSchema.safeParse({
      appointmentId: validObjectId,
      amount: 1,
    }).success,
    false
  );
});

// PRESCRIPTIONS

test("prescription schema validates medicine instructions", () => {
  assert.equal(
    createPrescriptionSchema.safeParse({
      appointmentId: validObjectId,
      diagnosisNotes: "Clinical notes",
      medicines: [
        {
          name: "Example",
          dosage: "1 tablet",
          frequency: "Twice daily",
          duration: "5 days",
          instructions: "After food",
        },
      ],
      advice: "Follow up",
    }).success,
    true
  );
});

// REVIEWS

test("review schema restricts ratings to one through five", () => {
  assert.equal(
    createReviewSchema.safeParse({
      appointmentId: validObjectId,
      rating: 5,
      comment: "Good care",
    }).success,
    true
  );

  assert.equal(
    createReviewSchema.safeParse({
      appointmentId: validObjectId,
      rating: 6,
    }).success,
    false
  );
});

// AI TRIAGE

test("triage schema bounds symptom input", () => {
  assert.equal(
    triageSchema.safeParse({
      symptoms: "I have had a headache for three days.",
    }).success,
    true
  );

  assert.equal(
    triageSchema.safeParse({
      symptoms: "short",
    }).success,
    false
  );
});

// AI DOCTOR MATCHING

test("AI doctor matching accepts valid matching preferences", () => {
  assert.equal(
    matchDoctorsSchema.safeParse({
      departmentNames: ["Cardiology"],
      city: "Dhaka",
      maxFee: 2000,
      minExperience: 3,
      limit: 10,
    }).success,
    true
  );
});

test("AI doctor matching rejects invalid preferences", () => {
  assert.equal(
    matchDoctorsSchema.safeParse({
      departmentNames: [],
    }).success,
    false
  );

  assert.equal(
    matchDoctorsSchema.safeParse({
      departmentNames: ["Cardiology"],
      maxFee: -100,
    }).success,
    false
  );
});

// SUPPORT TICKETS

test("support ticket creation accepts valid ticket data", () => {
  assert.equal(
    createSupportTicketSchema.safeParse({
      subject: "Billing question",
      category: "BILLING",
      message: "I need help with my appointment payment.",
      appointmentId: validObjectId,
    }).success,
    true
  );
});

test("support ticket creation rejects invalid or privileged fields", () => {
  assert.equal(
    createSupportTicketSchema.safeParse({
      subject: "Help",
      category: "BILLING",
      message: "Short",
    }).success,
    false
  );

  assert.equal(
    createSupportTicketSchema.safeParse({
      subject: "Billing question",
      category: "BILLING",
      message: "I need help with my appointment payment.",
      status: "RESOLVED",
    }).success,
    false
  );
});

test("support ticket update requires at least one allowed field", () => {
  assert.equal(
    updateSupportTicketSchema.safeParse({}).success,
    false
  );

  assert.equal(
    updateSupportTicketSchema.safeParse({
      status: "RESOLVED",
    }).success,
    true
  );

  assert.equal(
    updateSupportTicketSchema.safeParse({
      adminReply: "We are checking your issue.",
    }).success,
    true
  );
});

test("support ticket update rejects unsupported status and unknown fields", () => {
  assert.equal(
    updateSupportTicketSchema.safeParse({
      status: "PENDING",
    }).success,
    false
  );

  assert.equal(
    updateSupportTicketSchema.safeParse({
      status: "CLOSED",
      role: "PATIENT",
    }).success,
    false
  );
});


// IMAGE UPLOADS

test("ImgBB upload schema accepts supported image payload metadata", () => {
  assert.equal(uploadImageSchema.safeParse({ imageBase64: "A".repeat(100), mimeType: "image/png", fileName: "clinic.png" }).success, true);
  assert.equal(uploadImageSchema.safeParse({ imageBase64: "A".repeat(100), mimeType: "image/svg+xml" }).success, false);
  assert.equal(uploadImageSchema.safeParse({ imageBase64: "A".repeat(100), mimeType: "image/png", extra: true }).success, false);
});


// ADMIN ACCESS
test("Admin role management accepts only Patient or Doctor categories", () => {
  assert.equal(updateUserRoleSchema.safeParse({ role: "PATIENT" }).success, true);
  assert.equal(updateUserRoleSchema.safeParse({ role: "DOCTOR" }).success, true);
  assert.equal(updateUserRoleSchema.safeParse({ role: "ADMIN" }).success, false);
});


// PUBLIC CONTACT ENQUIRIES
test("public contact message validates name, email, subject and message", () => {
  assert.equal(createContactMessageSchema.safeParse({
    name: "Test Patient",
    email: "patient@example.com",
    subject: "Question about a booking",
    message: "Please let me know how to change my appointment.",
  }).success, true);
  assert.equal(createContactMessageSchema.safeParse({
    name: "T",
    email: "not-an-email",
    subject: "Help",
    message: "Short",
  }).success, false);
});

test("contact message admin update requires status or reply and rejects unknown fields", () => {
  assert.equal(updateContactMessageSchema.safeParse({ status: "IN_REVIEW" }).success, true);
  assert.equal(updateContactMessageSchema.safeParse({ adminReply: "We are reviewing this enquiry." }).success, true);
  assert.equal(updateContactMessageSchema.safeParse({}).success, false);
  assert.equal(updateContactMessageSchema.safeParse({ status: "DELETED" }).success, false);
  assert.equal(updateContactMessageSchema.safeParse({ status: "RESOLVED", role: "ADMIN" }).success, false);
});
