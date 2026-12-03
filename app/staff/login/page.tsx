import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/components/staff/login";

export const metadata: Metadata = { title: "Staff sign-in", robots: { index: false, follow: false } };

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginScreen />
    </Suspense>
  );
}
