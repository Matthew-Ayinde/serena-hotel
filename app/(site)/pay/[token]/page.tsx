import type { Metadata } from "next";
import { Suspense } from "react";
import { PayLink } from "@/components/site/pay-link";

export const metadata: Metadata = { title: "Secure payment", robots: { index: false, follow: false } };

export default function PayPage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <PayLink />
    </Suspense>
  );
}
