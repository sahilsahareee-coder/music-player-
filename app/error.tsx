"use client";

import React, { useEffect } from "react";
import ErrorState from "@/components/ErrorState";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global Error Caught:", error);
  }, [error]);

  return (
    <ErrorState
      title="Playback interruption"
      message={error?.message || "An unexpected error occurred."}
      onRetry={() => reset()}
      showHome={true}
    />
  );
}
