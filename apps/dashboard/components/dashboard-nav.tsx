"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Books,
  ChartBar,
  ChatCircleDots,
  ChatsCircle,
  CreditCard,
  Globe,
  GraduationCap,
  House,
  PaintBrush,
  SignOut,
} from "@phosphor-icons/react";
import { signOut } from "../app/login/actions";

const sections = [
  { href: "/dashboard#overview", label: "Overview", icon: House },
  { href: "/dashboard#customize", label: "Customize", icon: PaintBrush },
  { href: "/dashboard#teach", label: "Teach", icon: GraduationCap },
  { href: "/dashboard#conversations", label: "Inbox", icon: ChatsCircle },
  { href: "/dashboard#websites", label: "Websites", icon: Globe },
  { href: "/dashboard#knowledge", label: "Knowledge", icon: Books },
  { href: "/dashboard#analytics", label: "Analytics", icon: ChartBar },
  { href: "/billing", label: "Billing", icon: CreditCard },
];

export function DashboardNav({
  organizationName,
  planName,
  monthlyUsage,
  monthlyLimit,
  unansweredCount,
}: {
  organizationName: string;
  planName: string;
  monthlyUsage: number;
  monthlyLimit: number;
  unansweredCount: number;
}) {
  const [open, setOpen] = useState(false);
  const usagePercent = monthlyLimit ? Math.min(100, Math.round((monthlyUsage / monthlyLimit) * 100)) : 0;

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
      <header className="sticky top-4 z-40 px-4 pointer-events-none">
        <nav
          aria-label="Workspace navigation"
          className="pointer-events-auto mx-auto flex max-w-[1240px] items-center justify-between gap-3 rounded-2xl border border-[#313131] bg-[#181818]/85 px-3 py-2 backdrop-blur-md"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              title="Back to main site"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E8C547] bg-[#E8C547] text-[#000000] transition-opacity duration-300 hover:opacity-90"
            >
              <ChatCircleDots size={16} weight="fill" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <p className="title-4 text-[#FFFFFF] truncate">{organizationName}</p>
              <p className="caption-5 text-[#E8C547] truncate">{planName} plan</p>
            </div>
          </div>

          <ul className="hidden xl:flex items-center gap-1 list-none m-0 p-0">
            {sections.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="title-4 flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[#A1A1AA] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#272727] hover:text-[#FFFFFF]"
                  >
                    <Icon size={15} weight="regular" aria-hidden="true" />
                    {item.label}
                    {item.label === "Teach" && unansweredCount > 0 ? (
                      <span className="caption-5 font-mono rounded-md bg-[#272727] px-1.5 py-0.5 text-[#E8C547]">
                        {unansweredCount}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2 rounded-lg border border-[#313131] bg-[#1F1F1F] px-3 py-1.5">
              <span className="caption-5 text-[#A1A1AA]">AI</span>
              <div
                role="progressbar"
                aria-label="Monthly AI message usage"
                aria-valuemin={0}
                aria-valuemax={monthlyLimit}
                aria-valuenow={Math.min(monthlyUsage, monthlyLimit)}
                className="h-1.5 w-14 overflow-hidden rounded-full bg-[#313131]"
              >
                <div className="h-full bg-[#E8C547]" style={{ width: `${usagePercent}%` }} />
              </div>
              <span className="caption-4 font-mono text-[#FFFFFF]">
                {monthlyUsage}/{monthlyLimit}
              </span>
            </div>

            <form action={signOut} className="hidden sm:block">
              <button type="submit" className="btn-secondary button-xsm" title="Sign out or switch account">
                <SignOut size={14} weight="regular" aria-hidden="true" />
                Sign out
              </button>
            </form>

            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              aria-expanded={open}
              aria-controls="workspace-mobile-menu"
              aria-label={open ? "Close workspace menu" : "Open workspace menu"}
              className="xl:hidden relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-[#FFFFFF] transition-colors duration-300 hover:bg-[#272727] active:scale-[0.98]"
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

      <div
        id="workspace-mobile-menu"
        aria-hidden={!open}
        className={`xl:hidden fixed inset-0 z-30 flex flex-col justify-between bg-[#000000]/95 backdrop-blur-xl px-6 pt-24 pb-12 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <ul className="flex flex-col gap-3 list-none m-0 p-0">
          {sections.map((item, index) => {
            const delayMs = Math.min(index * 60, 400);
            const Icon = item.icon;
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
                  onClick={() => setOpen(false)}
                  className="heading-5 flex items-center gap-3 py-2 text-[#A1A1AA] hover:text-[#FFFFFF]"
                >
                  <Icon size={20} weight="regular" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="grid gap-3">
          <form action={signOut}>
            <button type="submit" tabIndex={open ? 0 : -1} className="btn-primary button-sm w-full">
              <SignOut size={16} weight="bold" aria-hidden="true" />
              Sign out
            </button>
          </form>
          <Link
            href="/"
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className="btn-secondary button-sm w-full"
          >
            <ArrowLeft size={16} weight="bold" aria-hidden="true" />
            Back to landing page
          </Link>
        </div>
      </div>
    </>
  );
}
