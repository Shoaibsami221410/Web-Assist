"use client";

import { useEffect } from "react";
import { ServerError500 } from "../components/server-error-500";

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

  return <ServerError500 digest={error.digest} onRetry={reset} />;
}
