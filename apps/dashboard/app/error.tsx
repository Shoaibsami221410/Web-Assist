"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowClockwise, ArrowLeft, SquaresFour, WarningOctagon } from "@phosphor-icons/react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error boundary caught an error:", error);
  }, [error]);

  return (
    <main
      id="main-content"
      className="min-h-screen bg-[#000000] px-4 py-16 flex flex-col items-center justify-center"
    >
      <div className="mb-8">
        <Link href="/" className="inline-flex items-center gap-2 text-[#FFFFFF] hover:opacity-85 transition-opacity">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8C547] text-[#000000] caption-3 font-mono font-semibold">
            W
          </span>
          <span className="title-4 text-[#FFFFFF]">WebAssist AI</span>
        </Link>
      </div>

      <section
        role="alert"
        className="w-full max-w-[520px] rounded-3xl border border-[#313131] bg-[#181818] p-8 text-center"
      >
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F87171]/30 bg-[#1F1F1F]">
          <WarningOctagon size={28} weight="regular" aria-hidden="true" className="text-[#F87171]" />
        </div>

        <p className="caption-3 font-mono uppercase tracking-wider text-[#F87171]">Error 500</p>
        <h1 className="heading-4 mt-2 text-[#FFFFFF]">Something went wrong</h1>
        <p className="body-6 mt-3 text-[#A1A1AA]">
          We ran into an unexpected server error while loading this page. Your saved data is safe. Try again or return
          to the homepage.
        </p>

        {error.digest ? (
          <p className="caption-5 mt-4 inline-block rounded-lg border border-[#313131] bg-[#1F1F1F] px-3 py-1.5 font-mono text-[#A1A1AA]">
            Reference: {error.digest}
          </p>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => reset()} className="btn-primary button-sm">
            <ArrowClockwise size={16} weight="bold" aria-hidden="true" />
            Try again
          </button>
          <Link href="/" className="btn-secondary button-sm">
            <ArrowLeft size={16} weight="regular" aria-hidden="true" />
            Return home
          </Link>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 border-t border-[#313131] pt-5 caption-4 text-[#A1A1AA]">
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 hover:text-[#FFFFFF] transition-colors">
            <SquaresFour size={14} aria-hidden="true" />
            Open workspace
          </Link>
        </div>
      </section>
    </main>
  );
}
