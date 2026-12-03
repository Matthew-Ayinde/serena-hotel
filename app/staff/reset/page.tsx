import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetScreen } from "@/components/staff/login";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <ResetScreen />
    </Suspense>
  );
}
