import type { ObjectId } from "mongodb";

export type TriageUrgency = "ROUTINE_REVIEW" | "EMERGENCY";
export type TriageSource = "GEMINI_AI" | "RULE_BASED_FALLBACK";

export interface SymptomLogDocument {
  _id: ObjectId;
  patientId: ObjectId;
  symptoms: string;
  age: number | null;
  duration: string | null;
  suggestedDepartments: string[];
  urgency: TriageUrgency;
  source: TriageSource;
  createdAt: Date;
}
