export interface ApplyDoctorInput {
  departmentId: string;
  clinicIds: string[];
  qualifications: string[];
  experienceYears: number;
  consultationFee: number;
  bio: string;
  licenseNumber: string;
  licenseDocumentUrl: string;
  licenseDocumentName: string;
}
