"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, ChatCircleDots } from "@phosphor-icons/react";

const navLinks = [
  { href: "/#benefits", label: "Benefits" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#faq", label: "FAQ" },
  { href: "/billing", label: "Plans" },
  { href: "/dashboard", label: "Workspace" },
];

export function FloatingNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <header className="fixed top-4 left-0 right-0 z-50 px-4 pointer-events-none">
        <nav
          aria-label="Primary"
          className="pointer-events-auto mx-auto flex w-fit max-w-full items-center gap-3 sm:gap-6 rounded-2xl border border-[#313131] bg-[#181818]/80 px-3 py-2 backdrop-blur-md"
        >
          <Link
            href="/"
            aria-current={pathname === "/" ? "page" : undefined}
            className="flex items-center gap-2 rounded-lg px-2 py-1 text-[#FFFFFF] transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-85"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E8C547] bg-[#E8C547] text-[#000000]">
              <ChatCircleDots size={18} weight="fill" aria-hidden="true" />
            </span>
            <span className="title-4 text-[#FFFFFF] whitespace-nowrap">WebAssist AI</span>
          </Link>

          <ul className="hidden md:flex items-center gap-1 list-none m-0 p-0">
            {navLinks.map((item) => {
              const isCurrent =
                (item.href === "/billing" && pathname === "/billing") ||
                (item.href === "/dashboard" && pathname === "/dashboard");
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`title-4 block rounded-lg px-3 py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isCurrent
                        ? "bg-[#272727] text-[#E8C547]"
                        : "text-[#A1A1AA] hover:bg-[#1F1F1F] hover:text-[#FFFFFF]"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="title-4 hidden sm:inline-flex rounded-lg px-3 py-2 text-[#A1A1AA] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#1F1F1F] hover:text-[#FFFFFF] whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link href="/login?mode=signup" className="btn-primary button-sm hidden sm:inline-flex whitespace-nowrap">
              Get started
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              aria-expanded={open}
              aria-controls="mobile-nav-panel"
              aria-label={open ? "Close menu" : "Open menu"}
              className="md:hidden relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-[#FFFFFF] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#272727] active:scale-[0.98]"
            >
              <span
                aria-hidden="true"
                className="absolute block h-[2px] w-4 rounded-full bg-[#FFFFFF] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: open ? "translateY(0) rotate(45deg)" : "translateY(-4px) rotate(0deg)",
                }}
              />
              <span
                aria-hidden="true"
                className="absolute block h-[2px] w-4 rounded-full bg-[#FFFFFF] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: open ? "translateY(0) rotate(-45deg)" : "translateY(4px) rotate(0deg)",
                }}
              />
            </button>
          </div>
        </nav>
      </header>

      {/* B7 Full-height mobile menu panel with staggered 60ms link entrance (24px rise, capped 400ms) */}
      <div
        id="mobile-nav-panel"
        aria-hidden={!open}
        className={`md:hidden fixed inset-0 z-40 flex flex-col justify-between bg-[#000000]/95 backdrop-blur-xl px-6 pt-24 pb-12 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <ul className="flex flex-col gap-4 list-none m-0 p-0">
          {navLinks.map((item, index) => {
            const delayMs = Math.min(index * 60, 400);
            const isCurrent =
              (item.href === "/billing" && pathname === "/billing") ||
              (item.href === "/dashboard" && pathname === "/dashboard");
            return (
              <li
                key={item.href}
                style={{
                  opacity: open ? 1 : 0,
                  transform: open ? "translateY(0px)" : "translateY(24px)",
                  transition: `opacity 500ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, transform 500ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
                }}
              >
                <Link
                  href={item.href}
                  tabIndex={open ? 0 : -1}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`heading-4 block py-2 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isCurrent ? "text-[#FFFFFF]" : "text-[#A1A1AA] hover:text-[#FFFFFF]"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div
          style={{
            opacity: open ? 1 : 0,
            transform: open ? "translateY(0px)" : "translateY(24px)",
            transition: "opacity 500ms cubic-bezier(0.22, 1, 0.36, 1) 300ms, transform 500ms cubic-bezier(0.22, 1, 0.36, 1) 300ms",
          }}
          className="flex flex-col gap-3"
        >
          <Link
            href="/login?mode=signup"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className="btn-primary button-md w-full"
          >
            Create workspace
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>
          <Link
            href="/login"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className="btn-secondary button-sm w-full"
          >
            Sign in
          </Link>
          <p className="caption-4 text-center text-[#A1A1AA]">
            Free tier includes 100 monthly AI messages. No credit card needed.
          </p>
        </div>
      </div>
    </>
  );
}
