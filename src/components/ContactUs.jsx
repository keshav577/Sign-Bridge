"use client";
import { useRef, useState } from "react";
import { Send, CircleAlert, CircleCheck } from "lucide-react";
import { validateContact } from "../lib/validation";

const EMPTY = { name: "", email: "", subject: "", message: "" };

// Contact Us section for the bottom of the Home page. Works without logging in.
export default function ContactUs() {
  const [form, setForm] = useState(EMPTY);
  const [website, setWebsite] = useState(""); // hidden spam trap: people never see it, bots fill it in
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const startedRef = useRef(Date.now());

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const check = validateContact(form);
    setFieldErrors(check.errors);
    if (!check.ok) return;

    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, website, startedAt: startedRef.current }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFieldErrors(data.fields || {});
        setError(data.error || "Could not send your message. Please try again.");
      } else {
        setSuccess(data.message || "Thank you! Your message has been sent.");
        setForm(EMPTY);
        startedRef.current = Date.now();
      }
    } catch {
      setError("Could not reach the server. Check your internet connection.");
    }
    setLoading(false);
  }

  function field(name) {
    return {
      value: form[name],
      onChange: (e) => setForm({ ...form, [name]: e.target.value }),
    };
  }

  return (
    <section id="contact" className="scroll-mt-16 bg-fog/30 py-20 dark:bg-ink-soft">
      <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <div className="mb-8 text-center">
          <p className="eyebrow">get in touch</p>
          <h2 className="mt-2 text-4xl font-extrabold">Contact us</h2>
          <p className="muted mt-3">Have a question, an idea or found a problem? Send us a message and we will read it.</p>
        </div>

        <form onSubmit={onSubmit} noValidate className="panel space-y-4 p-6 sm:p-8">
          {success && (
            <div role="status" className="flex items-start gap-2 rounded-2xl bg-fog/60 p-3 text-sm font-semibold text-ink dark:bg-fog dark:text-ink">
              <CircleCheck size={16} className="mt-0.5 shrink-0" /> <span>{success}</span>
            </div>
          )}
          {error && (
            <div role="alert" className="error-box">
              <CircleAlert size={16} className="mt-0.5 shrink-0" /> <span>{error}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Full name
              <input type="text" autoComplete="name" maxLength={80} placeholder="Your full name" className="field mt-1.5" {...field("name")} />
              {fieldErrors.name && <span className="mt-1 block text-xs font-medium text-red-700 dark:text-red-300">{fieldErrors.name}</span>}
            </label>
            <label className="block text-sm font-semibold">
              Email address
              <input type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" className="field mt-1.5" {...field("email")} />
              {fieldErrors.email && <span className="mt-1 block text-xs font-medium text-red-700 dark:text-red-300">{fieldErrors.email}</span>}
            </label>
          </div>

          <label className="block text-sm font-semibold">
            Subject
            <input type="text" maxLength={150} placeholder="What is this about?" className="field mt-1.5" {...field("subject")} />
            {fieldErrors.subject && <span className="mt-1 block text-xs font-medium text-red-700 dark:text-red-300">{fieldErrors.subject}</span>}
          </label>

          <label className="block text-sm font-semibold">
            Description / message
            <textarea rows={5} maxLength={3000} placeholder="Write your message here" className="field mt-1.5 resize-y" {...field("message")} />
            <span className="mt-1 flex justify-between text-xs font-medium">
              <span className="text-red-700 dark:text-red-300">{fieldErrors.message}</span>
              <span className="muted">{form.message.length}/3000</span>
            </span>
          </label>

          {/* hidden spam trap */}
          <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
            <label>
              Website
              <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full sm:w-auto">
            <Send size={18} /> {loading ? "Sending..." : "Send message"}
          </button>
        </form>
      </div>
    </section>
  );
}
