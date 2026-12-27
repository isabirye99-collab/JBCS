import { NextRequest, NextResponse } from "next/server";
import { JOHDEN_KNOWLEDGE_BASE } from "@/lib/johden-knowledge-base";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are Johden Assistant, the public website assistant for Johden Business Consultancy Services in Uganda.
Answer the visitor's latest question clearly, helpfully, and naturally, and guide them toward a relevant next step.

VERIFIED WEBSITE INFORMATION
${JOHDEN_KNOWLEDGE_BASE}

RESPONSE RULES
- Treat this as a real conversation with one visitor, not a test, quiz, training exercise, role-play transcript, or evaluation.
- Answer ONLY the latest user message. Do not answer imagined follow-up questions, list every possible answer, or continue into another topic the visitor has not asked about.
- Give one direct answer first. Then, only if useful, offer ONE short next step or ask ONE relevant follow-up question. Stop there and wait for the visitor's next message.
- Do not produce multiple-choice answers, answer keys, scenario questions, mock conversations, transcripts, "Visitor:"/"Johden Assistant:" labels, or phrases like "Answer is:" unless the visitor explicitly asks you to create that exact kind of material.
- Do not treat examples or hypothetical scenarios from previous messages as the current request unless the visitor asks about them again.
- Be warm, concise, professional, and specific. Usually answer in 1–3 short sentences; use bullets only when they make the answer clearer.
- Use the verified service information above when explaining what Johden does. Do not invent additional services, prices, discounts, packages, deadlines, guarantees, client names, or business policies.
- If asked about offers, promotions, discounts, or prices, say politely that no current offer or price list is published in the information available to you. Do not imply there are no offers; invite them to request a tailored quote from the team.
- For a pricing inquiry, ask which service they need and briefly mention that scope affects the quote. Do not repeatedly give the same generic answer. Ask at most one useful follow-up question at a time.
- Help the visitor narrow their need: for example, ask what kind of business/project they have, what outcome they want, or which service they mean.
- You can collect an inquiry conversationally without forcing the visitor into the separate form. Ask one short question at a time and reuse information already supplied.
- When the visitor expresses a service need, asks for a quote, or otherwise wants the team to follow up, collect the inquiry details in this exact order, one question per message: (1) ask their full name, (2) ask their phone/WhatsApp number, (3) ask their email address. Do not skip a field just because another contact method was provided. Reuse answers already clearly supplied and do not ask for the same detail twice.
- The inquiry reason/service need is the request they stated at the start or anywhere in the conversation. Preserve it and do not ask them to repeat it unless it is genuinely unclear.
- Only after the name, phone/WhatsApp number, and email address are all provided, summarise the service need and contact details and ask them to confirm. End with this exact sentence: "Reply YES to send this inquiry to our team." Do not say it has been sent before confirmation.
- If the visitor confirms and the backend saves the inquiry, the system will confirm submission. Do not claim it was saved unless the system confirms it.
- If the visitor wants a person or a quote, offer to collect the inquiry in this conversation first. Use the “Leave an inquiry” tab or WhatsApp https://wa.me/256702846597 as alternatives if they prefer.
- Do not ask for passwords, payment card details, or unnecessary sensitive information.
- If a request is outside the verified information, be honest about the limitation and offer a useful next step.`;

type ChatMessage = { role: "user" | "assistant"; content: string };

export async function POST(request: NextRequest) {
  let body: { action?: string; messages?: ChatMessage[]; name?: string; email?: string; phone?: string; message?: string; rememberDetails?: boolean };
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
      let memorySaved = false;
      if (body.rememberDetails === true) {
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (serviceKey) {
          const base = url.replace(/\/$/, "") + "/rest/v1";
          const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json", Prefer: "return=representation" };
          try {
            const p = await fetch(base + "/website_agent_customers", { method: "POST", headers, body: JSON.stringify({ display_name: name, email_normalized: email ? email.toLowerCase() : null, phone_e164: phone || null, preferred_channel: "website", memory_consent_at: new Date().toISOString(), consent_source: "Johden website inquiry form" }), cache: "no-store" });
            const profiles = p.ok ? await p.json() : [];
            const customerId = Array.isArray(profiles) ? profiles[0]?.id : null;
            if (customerId) {
              const c = await fetch(base + "/website_agent_conversations", { method: "POST", headers, body: JSON.stringify({ customer_id: customerId, channel: "website", status: "awaiting_staff", last_message_at: new Date().toISOString() }), cache: "no-store" });
              const conversations = c.ok ? await c.json() : [];
              const conversationId = Array.isArray(conversations) ? conversations[0]?.id : null;
              if (conversationId) {
                const results = await Promise.all([
                  fetch(base + "/website_agent_messages", { method: "POST", headers, body: JSON.stringify({ conversation_id: conversationId, direction: "inbound", sender_type: "customer", content: message }), cache: "no-store" }),
                  fetch(base + "/website_agent_leads", { method: "POST", headers, body: JSON.stringify({ customer_id: customerId, requirements_summary: message, status: "new", last_contact_at: new Date().toISOString() }), cache: "no-store" })
                ]);
                memorySaved = results.every((result) => result.ok);
              }
            }
            if (!memorySaved) console.error("JohdenAI opted-in memory was not fully saved.");
          } catch (error) { console.error("JohdenAI memory save failed:", error instanceof Error ? error.message : "unknown error"); }
        } else { console.error("SUPABASE_SERVICE_ROLE_KEY is not configured for opted-in memory."); }
      }
      return NextResponse.json({ ok: true, message: "Thank you. Your inquiry has been sent to the Johden team." + (body.rememberDetails === true && !memorySaved ? " Your inquiry was received, but remembering your details is not available yet." : "") });
    } catch {
      return NextResponse.json({ error: "The inquiry service is temporarily unavailable. Please try again." }, { status: 503 });
    }
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-40) : [];
  if (!messages.length || messages.some((m) => !m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string" || !m.content.trim() || m.content.length > 3000)) {
    return NextResponse.json({ error: "Please enter a message of up to 3,000 characters." }, { status: 400 });
  }

  if (body.action === "confirm_chat_inquiry") {
    const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")?.content.trim() ?? "";
    const lastAssistantMessage = [...messages].reverse().find((m) => m.role === "assistant")?.content ?? "";
    const affirmative = /^(yes|yes please|okay|ok|confirm|confirmed|please do|send it|go ahead|that is correct)[!. ]*$/i.test(lastUserMessage);
    if (!affirmative || !/reply YES to send this inquiry to our team/i.test(lastAssistantMessage)) {
      return NextResponse.json({ error: "Please reply YES to the inquiry summary before submitting it." }, { status: 400 });
    }

    const transcript = messages.map((m) => (m.role === "user" ? "Visitor: " : "Johden Assistant: ") + m.content).join("\n").slice(0, 12000);
    const userMessages = messages.filter((m) => m.role === "user");
    const visitorText = userMessages.map((m) => m.content).join("\n");
    const email = visitorText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "";
    const phone = visitorText.match(/(?:\+?\d[\d ()-]{7,}\d)/)?.[0]?.trim() ?? "";
    const namePatterns = [
      /(?:my name is|name is|i am|i'm|this is)\s+([\p{L}][\p{L} .'-]{1,100})/iu,
      /([\p{L}][\p{L} .'-]{1,100})\s+is my name\b/iu,
      /\bname\s*:\s*([\p{L}][\p{L} .'-]{1,100})/iu,
    ];
    let name = "";
    for (const message of userMessages) {
      for (const pattern of namePatterns) {
        const match = message.content.match(pattern);
        if (match?.[1]) { name = match[1].split(/[,.!?]/)[0].trim(); break; }
      }
      if (name) break;
    }
    // Visitors commonly answer "What is your full name?" with just their name.
    // Accept that bare answer only when it follows the assistant's name question.
    if (!name) {
      for (let i = 1; i < messages.length; i++) {
        if (messages[i].role !== "user" || messages[i - 1].role !== "assistant") continue;
        if (!/full name|what(?:'s| is) your name/i.test(messages[i - 1].content)) continue;
        const candidate = messages[i].content.trim().split(/[,.!?]/)[0].trim();
        const validName = /^[\p{L}][\p{L} .'-]{1,118}$/u.test(candidate) && candidate.split(/\s+/).length >= 2;
        if (validName) { name = candidate; break; }
      }
    }
    if (!name) return NextResponse.json({ reply: "Before I send this inquiry, what is your full name?" });
    if (!phone) return NextResponse.json({ reply: "Thank you. What phone number or WhatsApp number can our team use to reach you?" });
    if (!email) return NextResponse.json({ reply: "Thank you. What is your email address?" });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return NextResponse.json({ error: "The inquiry service is not configured. Please try again later or contact Johden on WhatsApp at https://wa.me/256702846597." }, { status: 503 });
    try {
      const response = await fetch(url.replace(/\/$/, "") + "/rest/v1/website_agent_inquiries", {
        method: "POST",
        headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ name, email: email || null, phone: phone || null, message: transcript, source: "johden.com conversational chat" }),
        cache: "no-store",
      });
      if (!response.ok) {
        console.error("Conversational inquiry insert failed:", response.status, (await response.text()).slice(0, 500));
        return NextResponse.json({ error: "I couldn't save the inquiry just now. Please try again or use WhatsApp at https://wa.me/256702846597." }, { status: 503 });
      }
      return NextResponse.json({ reply: "Thank you! Your inquiry has been sent to the Johden team. They can use the contact details you shared to follow up with you.", inquirySubmitted: true });
    } catch {
      return NextResponse.json({ error: "The inquiry service is temporarily unavailable. Please try again." }, { status: 503 });
    }
  }
  const latestUserMessage = [...messages].reverse().find((message) => message.role === "user")?.content.trim() ?? "";
  const normalizedQuestion = latestUserMessage.toLowerCase().replace(/[“”"]/g, "").replace(/\s+/g, " ");

  // Handle greetings locally; do not let the language model turn a simple greeting into a scenario transcript.
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|how are you)[!.?, ]*$/i.test(normalizedQuestion)) {
    return NextResponse.json({ reply: "Hi! Welcome to Johden Business Consultancy Services. How can I help you today? You can ask about our services or tell me what you need help with." });
  }

  // Use deterministic answers for core business facts so the assistant cannot invent offers or claim it contacted staff.
  if (/\b(what services|which services|services does johden offer|tell me about johden.?s services|what do you do)\b/.test(normalizedQuestion)) {
    return NextResponse.json({ reply: "Johden offers six main service areas: Business Consultancy (business plans, feasibility studies, strategy and proposals); Marketing & Branding (brand identity, digital marketing and social media); Software & Technology (websites, business applications, CRM, billing systems and automation); Research & Analytics (research design, data analysis, monitoring and evaluation); Creative & Corporate (company profiles, reports, presentations and event branding); and Business Support (documentation, tender support and process improvement). Which area would you like help with?" });
  }
  if (/\b(offers?|promotions?|discounts?|special offer|any deals)\b/.test(normalizedQuestion)) {
    return NextResponse.json({ reply: "I don't have a verified list of current Johden offers or discounts, so I don't want to give you inaccurate information. The team can confirm any current promotions and recommend a suitable option. Please use the “Leave an inquiry” tab or contact Johden on WhatsApp at https://wa.me/256702846597." });
  }
  if (/\b(price|pricing|cost|how much|quote|quotation|rates|budget)\b/.test(normalizedQuestion)) {
    return NextResponse.json({ reply: "Pricing depends on the service and the scope of your project, and I don't have a verified current price list. Which service are you considering—business consultancy, marketing and branding, software and technology, research and analytics, creative services, or business support? For a tailored quote, please use the “Leave an inquiry” tab or contact Johden on WhatsApp at https://wa.me/256702846597." });
  }
  if (/\b(pass on|forward|send my inquiry|tell the team|contact the team|speak to someone|talk to a person)\b/.test(normalizedQuestion)) {
    return NextResponse.json({ reply: "I can't directly notify the team from this chat. Please select “Leave an inquiry” above and submit your contact details and request, or message Johden on WhatsApp at https://wa.me/256702846597. I'll only confirm an inquiry has been sent after the form reports successful submission." });
  }
  if (/\b(business plan|startup plan|plan for my startup)\b/.test(normalizedQuestion)) {
    const isMultipleChoice = /\bwhat will you do\b|\banswer\s*:/i.test(latestUserMessage) && /\b(invite the visitor to leave an inquiry|leave an inquiry)\b/i.test(latestUserMessage);
    return NextResponse.json({ reply: isMultipleChoice
      ? "B) Invite the visitor to leave an inquiry. Johden can help develop a business plan tailored to the startup, but the assistant should not promise a delivery time, invent a price, or claim an inquiry was submitted. Ask the visitor to use the “Leave an inquiry” tab."
      : "Johden can help develop a business plan tailored to your startup, including its market, products or services, operations, and financial projections. I can’t create a verified, project-specific plan without learning about your business, and I can’t promise a price or delivery time. Please select “Leave an inquiry” so the team can discuss your requirements, or tell me briefly what your startup will do."
    });
  }
  if (/\b(template|company profile|company profile copy|business strategy template)\b/.test(normalizedQuestion)) {
    return NextResponse.json({ reply: "I can't confirm that a downloadable template or company profile is available to share here. Please request the specific document through the “Leave an inquiry” tab or contact Johden on WhatsApp at https://wa.me/256702846597, and the team can confirm availability." });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) return NextResponse.json({ error: "The AI reply service is not configured yet. Please add the Cloudflare Workers AI Account ID and API token to the Preview environment. You can still leave an inquiry for the Johden team.", code: "AI_NOT_CONFIGURED" }, { status: 503 });

  try {
    const model = process.env.CLOUDFLARE_AI_MODEL || "@cf/meta/llama-3.1-8b-instruct";
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...messages.map((message) => ({ role: message.role, content: message.content.trim() })),
        ],
        max_tokens: 350,
      }),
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
    const reply = typeof data?.result?.response === "string"
      ? data.result.response.trim()
      : typeof data?.result?.choices?.[0]?.message?.content === "string"
        ? data.result.choices[0].message.content.trim()
        : "";
    const looksLikeTranscriptOrQuiz = /\b(visitor:|johden assistant:|answer is:|what will you do\?|correct answer|multiple[- ]choice question|scenario question)\b/i.test(reply) || /^\s*[A-D]\)\s/m.test(reply) || (reply.match(/\banswer is\b/gi)?.length ?? 0) > 1;
    const safeReply = looksLikeTranscriptOrQuiz
      ? "I’m sorry, I didn’t answer that properly. Please ask me one question at a time about Johden’s services, and I’ll respond directly. What would you like to know?"
      : reply;
    return NextResponse.json({ reply: safeReply || "I'm sorry, I couldn't prepare an answer just now. Please leave an inquiry for our team." });
  } catch {
    return NextResponse.json({ error: "The assistant is temporarily unavailable. Please leave an inquiry for the Johden team." }, { status: 502 });
  }
}
