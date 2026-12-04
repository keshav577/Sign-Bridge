"use client";
import Link from "next/link";
import { useState } from "react";
import { Mail } from "lucide-react";
import AuthCard, { ErrorNote, SuccessNote, Field } from "./AuthCard";
import { isValidEmail, normalizeEmail } from "../lib/validation";

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!isValidEmail(normalizeEmail(email))) return setFieldError("Please enter a valid email address.");
    setFieldError("");

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || "Could not send the email. Please try again.");
      else setMessage(data.message);
    } catch {
      setError("Could not reach the server. Check your internet connection.");
    }
    setLoading(false);
  }

  return (
    <AuthCard
      eyebrow="Password help"
      title="Forgot your password?"
      subtitle="Enter the email you signed up with. We will email you a link to choose a new password."
      footer={
        <Link href="/login" className="font-bold text-ink underline dark:text-white">
          Back to log in
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <ErrorNote>{error}</ErrorNote>
        <SuccessNote>{message}</SuccessNote>
        <Field label="Email address" error={fieldError}>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field" maxLength={254} />
        </Field>
        <button type="submit" disabled={loading} className="btn-primary w-full">
          <Mail size={18} /> {loading ? "Sending..." : "Send reset link"}
        </button>
      </form>
    </AuthCard>
  );
}
