"use client";

import { useEffect } from "react";
import { ServerError500 } from "../components/server-error-500";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error boundary caught an error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFFFFF] text-[#1F1F1F] antialiased">
        <ServerError500 digest={error.digest} onRetry={reset} useAnchorHome />
      </body>
    </html>
  );
}
