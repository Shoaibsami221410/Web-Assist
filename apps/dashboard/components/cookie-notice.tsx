"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cookie } from "@phosphor-icons/react";

const STORAGE_KEY = "webassist:storage-notice:v1";

export function CookieNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  if (!visible) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "accepted");
    } catch {
      // Private browsing can block storage writes
    }
    setVisible(false);
  }

  return (
    <aside
      aria-label="Browser storage notice"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-[420px] z-40 rounded-2xl border border-[#313131] bg-[#181818] p-4"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-[#FFFFFF]">
          <Cookie size={16} weight="regular" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="title-4 text-[#FFFFFF]">Essential browser storage</p>
          <p className="caption-2 mt-1 text-[#A1A1AA]">
            WebAssist AI uses essential session storage to keep widget conversations open across page loads.{" "}
            <Link href="/legal/cookies" className="text-[#FFFFFF] underline underline-offset-4 hover:opacity-80">
              Read notice
            </Link>
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" onClick={dismiss} className="btn-primary button-xsm">
              Acknowledge
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
