"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import AuthCard, { ErrorNote, SuccessNote, Field } from "./AuthCard";
import PasswordInput from "./PasswordInput";
import { validateSignup, safeNextPath } from "../lib/validation";

export default function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const check = validateSignup(form);
    setFieldErrors(check.errors);
    if (!check.ok) return;

    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFieldErrors(data.fields || {});
        setError(data.error || "Could not create your account. Please try again.");
        setLoading(false);
        return;
      }
      setDone(true);
      router.replace(next);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your internet connection.");
      setLoading(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Get started"
      title="Create your account"
      subtitle="Your transcripts are saved to your account, so you can open them from any device."
      footer={
        <p className="muted">
          Already have an account?{" "}
          <Link href={next === "/dashboard" ? "/login" : `/login?next=${encodeURIComponent(next)}`} className="font-bold text-ink underline dark:text-white">
            Log in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <ErrorNote>{error}</ErrorNote>
        {done && <SuccessNote>Account created. Taking you in...</SuccessNote>}

        <Field label="Full name" error={fieldErrors.name}>
          <input type="text" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your full name" className="field" maxLength={80} />
        </Field>

        <Field label="Email address" error={fieldErrors.email}>
          <input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className="field" maxLength={254} />
        </Field>

        <Field label="Password" error={fieldErrors.password}>
          <PasswordInput autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters, with a letter and a number" />
        </Field>

        <Field label="Confirm password" error={fieldErrors.confirmPassword}>
          <PasswordInput autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} placeholder="Type the password again" />
        </Field>

        <button type="submit" disabled={loading || done} className="btn-primary w-full">
          <UserPlus size={18} /> {loading ? "Creating account..." : "Sign up"}
        </button>
      </form>
    </AuthCard>
  );
}
