import { CircleAlert, CircleCheck } from "lucide-react";

// Shared look for the Login, Signup, Forgot Password and Reset Password pages.
// It only uses the classes the rest of SignBridge already uses (panel, field, btn-primary, muted, eyebrow).
export default function AuthCard({ eyebrow, title, subtitle, children, footer }) {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-4.5rem)] w-full max-w-md items-center px-4 py-10 sm:px-6">
      <div className="panel w-full p-7 sm:p-9">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-1 text-3xl font-extrabold">{title}</h1>
        {subtitle && <p className="muted mt-2 text-sm">{subtitle}</p>}
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 border-t border-fog pt-5 text-center text-sm dark:border-white/10">{footer}</div>}
      </div>
    </main>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="error-box">
      <CircleAlert size={16} className="mt-0.5 shrink-0" /> <span>{children}</span>
    </div>
  );
}

export function SuccessNote({ children }) {
  if (!children) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-2xl bg-fog/60 p-3 text-sm font-semibold text-ink dark:bg-fog dark:text-ink">
      <CircleCheck size={16} className="mt-0.5 shrink-0" /> <span>{children}</span>
    </div>
  );
}

// A labelled input with its own error message
export function Field({ label, error, children }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <div className="mt-1.5">{children}</div>
      {error && <span className="mt-1 block text-xs font-medium text-red-700 dark:text-red-300">{error}</span>}
    </label>
  );
}
