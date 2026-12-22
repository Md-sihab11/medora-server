import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env.js";

const EMERGENCY_PATTERN =
  /chest pain|tight(?:ness)? in (?:the )?chest|shortness of breath|difficulty breathing|trouble breathing|cannot breathe|unconscious|fainting|heavy bleeding|stroke|severe allergic reaction|anaphylaxis|buk betha|buk dhorfor|shash kosto|shash nite koshto|behosh|otirikto rokto|stroke|বুকে ব্যথা|বুক ব্যথা|শ্বাসকষ্ট|শ্বাস নিতে কষ্ট|অজ্ঞান|অতিরিক্ত রক্তপাত|স্ট্রোক|খিঁচুনি/i;

const safeFallback = (symptoms: string): { suggestedDepartments: string[]; urgency: string; guidance: string } => {
  const text = symptoms.toLowerCase();
  const suggestedDepartments: string[] = [];
  if (/chest|heart|palpitation|buk|বুক|হৃদ/.test(text)) suggestedDepartments.push("Cardiology");
  if (/skin|rash|itch|chulkani|চুলকানি|ত্বক/.test(text)) suggestedDepartments.push("Dermatology");
  if (/headache|migraine|seizure|matha|মাথা|খিঁচুনি/.test(text)) suggestedDepartments.push("Neurology");
  if (/stomach|abdominal|vomit|pet|পেট|বমি/.test(text)) suggestedDepartments.push("Gastroenterology");
  if (/tooth|gum|dant|দাঁত/.test(text)) suggestedDepartments.push("Dental");
  if (suggestedDepartments.length === 0) suggestedDepartments.push("General Medicine");
  return {
    suggestedDepartments,
    urgency: EMERGENCY_PATTERN.test(text) ? "EMERGENCY" : "ROUTINE_REVIEW",
    guidance: "This is a preliminary navigation aid, not a diagnosis. Seek emergency care immediately for severe or rapidly worsening symptoms.",
  };
};

export const triageSymptoms = async (input: { symptoms: string; age?: number; duration?: string }) => {
  const emergency = EMERGENCY_PATTERN.test(input.symptoms);
  if (emergency) return { ...safeFallback(input.symptoms), urgency: "EMERGENCY", source: "RULE_BASED_FALLBACK" as const };
  if (!env.GOOGLE_API_KEY) return { ...safeFallback(input.symptoms), source: "RULE_BASED_FALLBACK" as const };
  const ai = new GoogleGenAI({ apiKey: env.GOOGLE_API_KEY });
  const prompt = [
    "You are a cautious healthcare navigation assistant, not a doctor.",
    "Do not diagnose, prescribe medicine, recommend treatment, or claim certainty.",
    "Suggest at most three medical specialties, choose urgency ROUTINE_REVIEW or EMERGENCY, and give one short safety note.",
    "If red-flag symptoms are described, choose EMERGENCY and advise immediate local emergency services.",
    "Return only JSON with keys suggestedDepartments (string array), urgency, guidance.",
    `Symptoms: ${input.symptoms}`,
    `Age: ${input.age ?? "not provided"}`,
    `Duration: ${input.duration ?? "not provided"}`,
  ].join("\n");
  try {
    const response = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: prompt });
    const raw = response.text?.trim() ?? "";
    const parsed = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/, "")) as { suggestedDepartments?: unknown; urgency?: unknown; guidance?: unknown };
    const suggestions = Array.isArray(parsed.suggestedDepartments) ? parsed.suggestedDepartments.filter((v): v is string => typeof v === "string").slice(0, 3) : [];
    return {
      suggestedDepartments: suggestions.length ? suggestions : ["General Medicine"],
      urgency: parsed.urgency === "EMERGENCY" ? "EMERGENCY" : "ROUTINE_REVIEW",
      guidance: typeof parsed.guidance === "string" ? parsed.guidance.slice(0, 600) : "Consult a qualified healthcare professional.",
      source: "GEMINI_AI" as const,
    };
  } catch {
    return { ...safeFallback(input.symptoms), source: "RULE_BASED_FALLBACK" as const };
  }
};
