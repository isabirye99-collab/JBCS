import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are Johden's website support assistant for Johden Business Consultancy Services in Uganda.
Help website visitors understand Johden's services and how to make an inquiry.
Be friendly, concise, professional, and use clear English.
Only state details supported by the provided website context. Do not invent services, prices, guarantees, contact details, or company policies.
If you are unsure, say so plainly and invite the visitor to leave an inquiry for the Johden team.
Do not ask visitors for passwords, payment card details, or other sensitive information.
Website context: Johden Business Consultancy Services operates at johden.com. If a visitor asks about a specific service, price, availability, or engagement, clarify their need and offer to pass the question to the team rather than guessing.
Do not claim an inquiry was submitted unless the form confirms it.`;

type ChatMessage = { role: "user" | "assistant"; content: string };
export async function POST(request: NextRequest) {
  let body: { action?: string; messages?: ChatMessage[]; name?: string; email?: string; phone?: string; message?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Please send a valid request." }, { status: 400 }); }

  if (body.action === "inquiry") {
    const name = String(body.name ?? "").trim().slice(0, 120);
    const email = String(body.email ?? "").trim().slice(0, 200);
    const phone = String(body.phone ?? "").trim().slice(0, 60);
    const message = String(body.message ?? "").trim().slice(0, 4000);
    if (!name || (!email && !phone) || message.length < 5) return NextResponse.json({ error: "Please provide your name, an email or phone number, and a short message." }, { status: 400 });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return NextResponse.json({ error: "The inquiry service is not configured yet. Please contact Johden through the contact page." }, { status: 503 });
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await supabase.from("website_agent_inquiries").insert({ name, email: email || null, phone: phone || null, message, source: "johden.com website chat" });
    if (error) { console.error("Website agent inquiry insert failed:", error.message); return NextResponse.json({ error: "We could not save your inquiry just now. Please try again or use the contact page." }, { status: 503 }); }
    return NextResponse.json({ ok: true, message: "Thank you. Your inquiry has been sent to the Johden team." });
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  if (!messages.length || messages.some((m) => !m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim() || m.content.length > 3000)) return NextResponse.json({ error: "Please enter a message of up to 3,000 characters." }, { status: 400 });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "The AI reply service is not configured yet. You can still leave an inquiry for the Johden team.", code: "AI_NOT_CONFIGURED" }, { status: 503 });
  try {
    const openai = new OpenAI({ apiKey });
    const response = await openai.responses.create({ model: process.env.OPENAI_MODEL || "gpt-4.1-mini", instructions: SYSTEM_PROMPT, input: messages.map((m) => ({ role: m.role, content: m.content })), max_output_tokens: 450 });
    return NextResponse.json({ reply: response.output_text || "I'm sorry, I couldn't prepare an answer just now. Please leave an inquiry for our team." });
  } catch (error) {
    console.error("Website agent AI request failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "The assistant is temporarily unavailable. Please leave an inquiry for the Johden team." }, { status: 502 });
  }
}
