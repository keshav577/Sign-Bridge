"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Sun, Menu, X, LogOut } from "lucide-react";

const links = [
  { href: "/", label: "Home" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/speech-to-sign", label: "Speech to Sign" },
  { href: "/sign-recognition", label: "Sign Recognition" },
  { href: "/live-communication", label: "Live Mode" },
  { href: "/history", label: "History" },
];

export default function Navbar() {
  const path = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false); // mobile menu
  const [user, setUser] = useState(null); // the logged-in person (null = not logged in)
  const [authChecked, setAuthChecked] = useState(false);

  // Ask the server who is logged in. Runs again whenever the page changes (for example after logging in).
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setUser(data?.user || null);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  async function logout() {
    setOpen(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    setUser(null);
    router.replace("/");
    router.refresh();
  }

  // The small script in layout.js already set the theme. Here we only read it.
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("signbridge-theme", next ? "dark" : "light");
    } catch {}
  }

  return (
    <header className="sticky top-0 z-40 border-b border-fog bg-white/90 backdrop-blur dark:border-white/10 dark:bg-ink/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight" onClick={() => setOpen(false)}>
          <Image src="/logo.png" alt="" width={36} height={36} priority className="rounded-xl" />
          <span className="text-ink dark:text-white">
            Sign<span className="text-ink/70 dark:text-fog">Bridge</span>
          </span>
        </Link>

        {/* Desktop links */}
        <nav className="hidden items-center gap-1 text-sm font-semibold md:flex" aria-label="Main">
          {links.map((link) => {
            const active = path === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-xl px-3 py-2 transition ${
                  active
                    ? "bg-ink text-white dark:bg-white dark:text-ink"
                    : "text-ink/75 hover:bg-fog hover:text-ink dark:text-fog dark:hover:bg-ink-soft dark:hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {authChecked && user && (
            <button onClick={logout} className="btn-secondary btn-sm" title={`Logged in as ${user.name}`}>
              <LogOut size={16} /> <span className="hidden sm:inline">Log out</span>
            </button>
          )}
          {authChecked && !user && (
            <>
              <Link href="/login" className="btn-secondary btn-sm">
                Log in
              </Link>
              <Link href="/signup" className="btn-primary btn-sm hidden sm:inline-flex">
                Sign up
              </Link>
            </>
          )}
          <button
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="rounded-xl border-2 border-fog p-2 text-ink transition hover:border-ink hover:text-ink dark:border-white/15 dark:text-fog dark:hover:border-white"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="rounded-xl border-2 border-fog p-2 text-ink md:hidden dark:border-white/15 dark:text-fog"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <nav className="border-t border-fog px-4 py-2 md:hidden dark:border-white/10" aria-label="Mobile">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-3 font-semibold text-ink hover:bg-fog dark:text-fog dark:hover:bg-ink-soft"
            >
              {link.label}
            </Link>
          ))}
          {authChecked && user && (
            <button onClick={logout} className="block w-full rounded-xl px-3 py-3 text-left font-semibold text-ink hover:bg-fog dark:text-fog dark:hover:bg-ink-soft">
              Log out
            </button>
          )}
          {authChecked && !user && (
            <Link href="/signup" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 font-semibold text-ink hover:bg-fog dark:text-fog dark:hover:bg-ink-soft">
              Sign up
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
