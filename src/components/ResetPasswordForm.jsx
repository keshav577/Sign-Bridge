"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import AuthCard, { ErrorNote, SuccessNote, Field } from "./AuthCard";
import PasswordInput from "./PasswordInput";
import { validateReset } from "../lib/validation";

export default function ResetPasswordForm() {
  const token = useSearchParams().get("token") || "";
  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const tokenLooksValid = /^[a-f0-9]{64}$/i.test(token);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    const check = validateReset({ token, ...form });
    setFieldErrors(check.errors);
    if (!check.ok) return setError(check.errors.token || "");

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, ...form }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFieldErrors(data.fields || {});
        setError(data.error || "Could not reset your password. Please try again.");
      } else {
        setMessage(data.message);
      }
    } catch {
      setError("Could not reach the server. Check your internet connection.");
    }
    setLoading(false);
  }

  if (!tokenLooksValid) {
    return (
      <AuthCard eyebrow="Password help" title="Link not valid" subtitle="This reset link is incomplete or not valid." footer={<Link href="/login" className="font-bold underline">Back to log in</Link>}>
        <Link href="/forgot-password" className="btn-primary w-full">
          Ask for a new link
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      eyebrow="Password help"
      title="Choose a new password"
      subtitle="Pick a password with at least 8 characters, including a letter and a number."
      footer={
        <Link href="/login" className="font-bold text-ink underline dark:text-white">
          Back to log in
        </Link>
      }
    >
      {message ? (
        <div className="space-y-4">
          <SuccessNote>{message}</SuccessNote>
          <Link href="/login" className="btn-primary w-full">
            Go to log in
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <ErrorNote>{error}</ErrorNote>
          <Field label="New password" error={fieldErrors.password}>
            <PasswordInput autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="New password" />
          </Field>
          <Field label="Confirm new password" error={fieldErrors.confirmPassword}>
            <PasswordInput autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} placeholder="Type it again" />
          </Field>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            <KeyRound size={18} /> {loading ? "Saving..." : "Reset password"}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
