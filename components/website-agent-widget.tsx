"use client";

import { FormEvent, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X, Send, Headset, ArrowLeft, LoaderCircle } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
const welcome: Message = { role: "assistant", content: "Hello! Welcome to Johden Business Consultancy Services. Would you like help with a service, quote, or another business need? You can tell me here, and I can collect your details for the team." };

export default function WebsiteAgentWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [intakeStep, setIntakeStep] = useState(0);
  const [chatInquiry, setChatInquiry] = useState({ name: "", phone: "", email: "", message: "" });

  useEffect(() => {
    try { if (!sessionStorage.getItem("johden-agent-welcomed")) { setOpen(true); sessionStorage.setItem("johden-agent-welcomed", "1"); } } catch { setOpen(true); }
  }, []);
  const [mode, setMode] = useState<"chat" | "inquiry">("chat");
  const [messages, setMessages] = useState<Message[]>([welcome]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [rememberDetails, setRememberDetails] = useState(false);

  // This shared app also hosts the private Finance workspace and admin tools.
  // Keep the public website assistant off internal/product workspace routes.
  if (pathname.startsWith("/workspace") || pathname.startsWith("/api") || pathname.startsWith("/admin") || pathname === "/login") return null;

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: "user", content }];
    setMessages(next); setDraft(""); setBusy(true); setNotice("");
    if (intakeStep > 0) {
      const updated = { ...chatInquiry };
      let nextStep = intakeStep;
      let prompt = "";
      if (intakeStep === 1) { updated.name = content; nextStep = 2; prompt = "Thanks, " + content + ". What phone or WhatsApp number can the team reach you on?"; }
      else if (intakeStep === 2) { updated.phone = content; nextStep = 3; prompt = "Thank you. What email address should we use? If you do not use email, type skip."; }
      else if (intakeStep === 3) { updated.email = /^(skip|none|no email)$/i.test(content) ? "" : content; nextStep = 4; prompt = "Please briefly describe what you need help with, including the service or outcome you want."; }
      else {
        updated.message = updated.message ? `${updated.message}\n\nAdditional details: ${content}` : content;
        if (!updated.phone && !updated.email) { nextStep = 2; prompt = "Please provide a phone/WhatsApp number or email so the team can reply."; }
        else {
          try {
            const response = await fetch("/api/website-agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inquiry", ...updated }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "We could not save your inquiry.");
            setMessages((current) => [...current, { role: "assistant", content: data.message || "Thank you. Your inquiry has been sent to the Johden team." }]);
            setChatInquiry({ name: "", phone: "", email: "", message: "" }); setIntakeStep(0); setBusy(false); return;
          } catch (error) { setNotice(error instanceof Error ? error.message : "Please try again."); setBusy(false); return; }
        }
      }
      setChatInquiry(updated); setIntakeStep(nextStep); setMessages((current) => [...current, { role: "assistant", content: prompt }]); setBusy(false); return;
    }
    if (/\b(yes|yeah|yep|quote|quotation|pricing|price|talk to (a )?person|contact me|speak to someone|help me|need help|looking for|interested in|business plan|need a (website|crm|business|marketing|finance|consulting) (site|system|plan|service|solution)?|want a (website|crm|business plan|marketing service|finance system))\b/i.test(content)) {
      setChatInquiry({ ...chatInquiry, message: content }); setIntakeStep(1);
      setMessages((current) => [...current, { role: "assistant", content: "Of course. I can pass your request to the Johden team. First, what is your full name?" }]); setBusy(false); return;
    }
    try {
      const response = await fetch("/api/website-agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.slice(1).map(({ role, content }) => ({ role, content })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The assistant is temporarily unavailable.");
      setMessages((current) => [...current, { role: "assistant", content: data.reply }]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Please try again or leave an inquiry.");
    } finally { setBusy(false); }
  }

  async function submitInquiry(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/website-agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inquiry", ...form, rememberDetails }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "We could not submit your inquiry.");
      setNotice(data.message || "Your inquiry has been sent.");
      setForm({ name: "", email: "", phone: "", message: "" });
      setRememberDetails(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }

  return <div className="ja-widget-root">
    {open && <section className="ja-panel" aria-label="Johden support assistant">
      <header className="ja-header"><div className="ja-avatar"><Headset size={20}/></div><div className="ja-heading"><strong>Johden Assistant</strong><span><i/> Here to help with inquiries</span></div><button type="button" className="ja-icon-button" onClick={() => setOpen(false)} aria-label="Close chat"><X size={19}/></button></header>

      {mode === "chat" ? <>
        <div className="ja-messages" aria-live="polite">{messages.map((message, index) => <div key={index} className={`ja-message ${message.role === "user" ? "from-user" : "from-agent"}`}>{message.content}</div>)}{busy && <div className="ja-message from-agent ja-loading"><LoaderCircle size={15} className="ja-spin"/> Thinking…</div>}</div>
        {notice && <p className="ja-notice" role="status">{notice}</p>}
        <form className="ja-composer" onSubmit={sendMessage}><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type your question…" maxLength={3000} aria-label="Your question"/><button type="submit" disabled={busy || !draft.trim()} aria-label="Send message"><Send size={17}/></button></form>
        <button type="button" className="ja-inline-link" onClick={() => { setMode("chat"); setIntakeStep(1); setMessages((current) => [...current, { role: "assistant", content: "Of course. I can pass your request to the Johden team. First, what is your full name?" }]); setNotice(""); }}><Headset size={14}/> Speak to the team</button>
      </> : <form className="ja-inquiry-form" onSubmit={submitInquiry}>
        <button type="button" className="ja-back" onClick={() => { setMode("chat"); setNotice(""); }}><ArrowLeft size={14}/> Back to chat</button>
        <p>Tell us a little about what you need. The Johden team can follow up with you.</p>
        <label>Your name<input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name"/></label>
        <label>Email address<input type="email" maxLength={200} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@example.com"/></label>
        <label>Phone / WhatsApp<input maxLength={60} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+256…"/></label>
        <label>How can we help?<textarea required minLength={5} maxLength={4000} rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell us about your inquiry…"/></label>
        <label className="ja-memory-consent"><input type="checkbox" checked={rememberDetails} onChange={(e) => setRememberDetails(e.target.checked)} /> Remember my details and inquiry history for future website or WhatsApp support. This is optional and does not sign me up for marketing messages.</label>
        <button className="ja-submit" type="submit" disabled={busy}>{busy ? <LoaderCircle size={16} className="ja-spin"/> : null} Send inquiry</button>
        {notice && <p className="ja-notice" role="status">{notice}</p>}
        <small>By submitting, you agree that Johden may use these details to respond to your inquiry. Persistent memory is saved only if you tick the optional box.</small>
      </form>}
      <footer className="ja-footer">Johden Business Consultancy Services</footer>
    </section>}
    <button type="button" className={`ja-launcher ${open ? "is-open" : ""}`} onClick={() => setOpen(!open)} aria-label={open ? "Close Johden assistant" : "Chat with Johden"} aria-expanded={open}>{open ? <X size={23}/> : <><MessageCircle size={22}/><span>Chat with us</span></>}</button>
  </div>;
}
