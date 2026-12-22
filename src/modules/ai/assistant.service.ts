import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env.js";

export type AssistantTurn = {
  role: "user" | "assistant";
  content: string;
};

const EMERGENCY_PATTERN =
  /chest pain|tight(?:ness)? in (?:the )?chest|shortness of breath|difficulty breathing|trouble breathing|cannot breathe|unconscious|fainting|heavy bleeding|stroke|severe allergic reaction|anaphylaxis|buk betha|buk dhorfor|shash kosto|shash nite koshto|behosh|otirikto rokto|stroke|বুকে ব্যথা|বুক ব্যথা|শ্বাসকষ্ট|শ্বাস নিতে কষ্ট|অজ্ঞান|অতিরিক্ত রক্তপাত|স্ট্রোক|খিঁচুনি/i;

const emergencyReply = (question: string) => {
  const bangla = /[\u0980-\u09FF]|\b(buk|shash|behosh|rokto|khichuni)\b/i.test(question);
  return bangla
    ? "আপনার কথায় জরুরি লক্ষণের সম্ভাবনা আছে। অনুগ্রহ করে এখনই নিকটস্থ হাসপাতালের জরুরি বিভাগে যান বা বাংলাদেশে ৯৯৯ নম্বরে কল করুন। অনলাইন পরামর্শ বা appointment-এর জন্য অপেক্ষা করবেন না। সম্ভব হলে কাছের কাউকে সঙ্গে নিন।"
    : "What you described may be an emergency. Please go to the nearest emergency department now or call Bangladesh emergency services at 999. Do not wait for an online reply or appointment. Ask someone nearby to help you.";
};

export const answerAssistantQuestion = async (messages: AssistantTurn[]) => {
  const latestQuestion = messages[messages.length - 1]?.content ?? "";

  if (EMERGENCY_PATTERN.test(latestQuestion)) {
    return {
      reply: emergencyReply(latestQuestion),
      source: "RULE_BASED_SAFETY" as const,
    };
  }

  if (!env.GOOGLE_API_KEY) {
    const bangla = /[\u0980-\u09FF]|\b(ami|amar|kivabe|ki|kothay|lagbe|chai|parbo)\b/i.test(latestQuestion);
    return {
      reply: bangla
        ? "আমি আপনার প্রশ্ন বুঝেছি, কিন্তু Medora-এর AI response service এখনো configure করা নেই। Doctor, specialist বা clinic খুঁজতে সরাসরি সেটি লিখুন। সাধারণ স্বাস্থ্যসংক্রান্ত প্রশ্নে diagnosis বা medicine-এর dose দেওয়া নিরাপদ নয়; প্রয়োজন হলে qualified doctor-এর পরামর্শ নিন।"
        : "I understood your question, but Medora's general AI response service is not configured yet. You can still ask me to find a doctor, specialist or clinic. I cannot safely diagnose a condition or prescribe medicine or doses; please consult a qualified clinician for personal medical advice.",
      source: "RULE_BASED_FALLBACK" as const,
    };
  }

  const conversation = messages
    .slice(-10)
    .map((turn) => `${turn.role === "user" ? "User" : "Medora"}: ${turn.content}`)
    .join("\n");

  const prompt = [
    "You are Medora's careful, friendly healthcare and product-help assistant.",
    "Answer the user's actual question directly. Do not respond with a generic clarification when the question can be answered.",
    "Use the same language and writing style as the latest user message. Understand English, Bangla and Banglish.",
    "For ordinary non-medical questions, answer normally and clearly.",
    "For Medora questions, explain only the features and workflows that are supported by the conversation. Never claim an appointment, payment, booking, refund, account change or database update has happened.",
    "For doctor or clinic discovery, explain that live matching results come from Medora's database and the user can open a result card to view details. Do not invent a doctor, clinic, fee, rating, address or available time.",
    "For health questions, provide general educational information only. Do not diagnose, prescribe medicines, give medication doses, or claim certainty. Encourage a qualified clinician for personal assessment.",
    "If the user describes severe or rapidly worsening symptoms, give urgent-care guidance. For Bangladesh emergencies, say to call 999 or go to the nearest emergency department. Do not delay emergency care with follow-up questions.",
    "If information is missing or uncertain, say so plainly and ask at most one focused follow-up question.",
    "Keep the answer useful and concise, normally 2 to 6 short sentences. Use simple language and avoid unnecessary disclaimers.",
    "",
    "Conversation:",
    conversation,
    "",
    "Medora:"
  ].join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey: env.GOOGLE_API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });
    const reply = response.text?.trim();

    return {
      reply: reply?.slice(0, 2400) ||
        "I couldn't prepare a reliable answer just now. Please try asking in a different way.",
      source: "GEMINI_AI" as const,
    };
  } catch {
    return {
      reply: "I'm unable to generate a reliable response right now. You can still use the specialist and clinic search, or try your question again shortly.",
      source: "RULE_BASED_FALLBACK" as const,
    };
  }
};
