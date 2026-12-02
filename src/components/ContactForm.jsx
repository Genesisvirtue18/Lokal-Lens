"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ds";

const apiUrl = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000/api/v1")).replace(/\/$/, "");
const labelClass = "font-display text-[14px] font-medium leading-5 text-[#101115]";
const control = "h-12 w-full rounded-[10px] border border-[#bdbcb5] bg-white px-3 text-[16px] text-[#101115] outline-none transition placeholder:text-[#6e7079] hover:border-[#101115] focus:border-2 focus:border-[#002fa7] focus:px-[11px]";
const TOPICS = [["listing", "A listing on the site"], ["business", "My business"], ["report", "Report a problem"], ["feedback", "Feedback or an idea"], ["other", "Something else"]];

// The Contact page form. The message goes to our team in the admin panel. The hidden "website" field is for robots only.
export default function ContactForm() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const inFlight = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(event.currentTarget);
    inFlight.current = true; setSending(true); setError("");
    try {
      const token = localStorage.getItem("directflow_access_token");
      const response = await fetch(`${apiUrl}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ name: form.get("name"), email: form.get("email"), phone: form.get("phone") || "", topic: form.get("topic") || "other", message: form.get("message"), website: form.get("website") || "" }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.errors?.[0]?.message || body.message || "We couldn’t send your message. Please try again.");
      setSent(true);
    } catch (reason) { setError(reason.message === "Failed to fetch" ? "We couldn’t reach the server. Check your connection and try again." : reason.message); }
    finally { inFlight.current = false; setSending(false); }
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-6">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-[#e7f4e5] text-[#2b7a26]"><Check size={22} aria-hidden="true" /></span>
        <h2 className="font-display text-[20px] font-semibold leading-7">Thanks, we got your message</h2>
        <p className="text-[15px] leading-6 text-[#4a4c55]">Our team will read it and reply on the email you gave.</p>
        <Button type="secondary" size="s" onClick={() => setSent(false)}>Send another message</Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 rounded-[16px] border border-[#dcdbd5] bg-white p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5"><span className={labelClass}>Your name</span><input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder="Full name" className={control} /></label>
        <label className="flex flex-col gap-1.5"><span className={labelClass}>Email</span><input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" className={control} /></label>
        <label className="flex flex-col gap-1.5"><span className={labelClass}>Mobile number <span className="font-normal text-[#6e7079]">(optional)</span></span><input name="phone" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} title="10-digit mobile number" autoComplete="tel-national" placeholder="10-digit mobile number" onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/\D/g, ""); }} className={control} /></label>
        <label className="flex flex-col gap-1.5"><span className={labelClass}>What is it about?</span><select name="topic" defaultValue="other" className={control}>{TOPICS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="flex flex-col gap-1.5 sm:col-span-2"><span className={labelClass}>Your message</span><textarea name="message" required minLength={10} maxLength={3000} rows={5} placeholder="Tell us how we can help" className="w-full rounded-[10px] border border-[#bdbcb5] bg-white px-3 py-3 text-[16px] text-[#101115] outline-none transition placeholder:text-[#6e7079] hover:border-[#101115] focus:border-2 focus:border-[#002fa7] focus:px-[11px] focus:py-[11px]" /></label>
      </div>
      {/* Robots fill in every field they find; people never see this one. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {error && <p role="alert" className="rounded-[10px] bg-[#fbe9e7] px-3 py-2 text-[14px] text-[#b3261e]">{error}</p>}
      <div><Button type="primary" htmlType="submit" disabled={sending} className="w-full sm:w-auto">{sending ? "Sending…" : "Send message"}</Button></div>
    </form>
  );
}
