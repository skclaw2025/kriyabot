"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Old recovery links point here; recovery now works with a 6-digit code. */
export default function ResetPasswordPage() {
  const router = useRouter();
  useEffect(() => {
    const email = new URLSearchParams(window.location.search).get("email") ?? "";
    router.replace(`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`);
  }, [router]);
  return null;
}
