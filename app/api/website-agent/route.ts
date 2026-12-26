import { NextRequest, NextResponse } from "next/server";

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
    try {
      const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/website_agent_inquiries`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ name, email: email || null, phone: phone || null, message, source: "johden.com website chat" }),
        cache: "no-store",
      });
      if (!response.ok) {
        console.error("Website agent inquiry insert failed:", response.status, (await response.text()).slice(0, 500));
        return NextResponse.json({ error: "We could not save your inquiry just now. Please try again or use the contact page." }, { status: 503 });
      }
      return NextResponse.json({ ok: true, message: "Thank you. Your inquiry has been sent to the Johden team." });
    } catch {
      return NextResponse.json({ error: "The inquiry service is temporarily unavailable. Please try again." }, { status: 503 });
    }
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  if (!messages.length || messages.some((m) => !m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim() || m.content.length > 3000)) return NextResponse.json({ error: "Please enter a message of up to 3,000 characters." }, { status: 400 });

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) return NextResponse.json({ error: "The AI reply service is not configured yet. Please add the Cloudflare Workers AI Account ID and API token to the Preview environment. You can still leave an inquiry for the Johden team.", code: "AI_NOT_CONFIGURED" }, { status: 503 });

  const transcript = messages.map((m) => `${m.role === "assistant" ? "Johden assistant" : "Visitor"}: ${m.content.trim()}`).join("\n");
  const prompt = `${SYSTEM_PROMPT}\n\nConversation so far:\n${transcript}\n\nJohden assistant:`;

  try {
    const model = process.env.CLOUDFLARE_AI_MODEL || "@cf/meta/llama-3.1-8b-instruct";
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, max_tokens: 450 }),
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok || data?.success === false) {
      console.error("Website agent Cloudflare AI request failed:", response.status, JSON.stringify(data).slice(0, 500));
      if (response.status === 401 || response.status === 403) {
        return NextResponse.json({ error: "Johden's Cloudflare AI connection was rejected. Check the Cloudflare API token permissions and the Account ID saved in the Preview environment." }, { status: 502 });
      }
      if (response.status === 429) {
        return NextResponse.json({ error: "Johden's AI service has reached a Cloudflare usage or rate limit. Please try again later." }, { status: 502 });
      }
      return NextResponse.json({ error: "Johden's Cloudflare AI service returned an error. Please check the model setting and try again." }, { status: 502 });
    }
    const reply = typeof data?.result?.response === "string" ? data.result.response.trim() : "";
    return NextResponse.json({ reply: reply || "I'm sorry, I couldn't prepare an answer just now. Please leave an inquiry for our team." });
  } catch {
    return NextResponse.json({ error: "The assistant is temporarily unavailable. Please leave an inquiry for the Johden team." }, { status: 502 });
  }
}
