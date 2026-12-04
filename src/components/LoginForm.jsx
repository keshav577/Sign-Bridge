"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LogIn } from "lucide-react";
import AuthCard, { ErrorNote, SuccessNote, Field } from "./AuthCard";
import PasswordInput from "./PasswordInput";
import { validateLogin, safeNextPath } from "../lib/validation";

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const [form, setForm] = useState({ email: "", password: "", remember: true });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const check = validateLogin(form);
    setFieldErrors(check.errors);
    if (!check.ok) return;

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email, password: form.password, remember: form.remember }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFieldErrors(data.fields || {});
        setError(data.error || "Could not log in. Please try again.");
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
      eyebrow="Welcome back"
      title="Log in"
      subtitle="Log in to use the dashboard, your tools and your saved history."
      footer={
        <p className="muted">
          New to SignBridge?{" "}
          <Link href={next === "/dashboard" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`} className="font-bold text-ink underline dark:text-white">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <ErrorNote>{error}</ErrorNote>
        {done && <SuccessNote>Logged in. Taking you in...</SuccessNote>}

        <Field label="Email address" error={fieldErrors.email}>
          <input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className="field" maxLength={254} />
        </Field>

        <Field label="Password" error={fieldErrors.password}>
          <PasswordInput autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Your password" />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2 font-semibold">
            <input type="checkbox" checked={form.remember} onChange={(e) => setForm({ ...form, remember: e.target.checked })} className="h-4 w-4" />
            Remember me
          </label>
          <Link href="/forgot-password" className="font-bold text-ink underline dark:text-white">
            Forgot password?
          </Link>
        </div>

        <button type="submit" disabled={loading || done} className="btn-primary w-full">
          <LogIn size={18} /> {loading ? "Logging in..." : "Log in"}
        </button>
      </form>
    </AuthCard>
  );
}
