import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteLoader } from "@/components/site/loader";
import { PayReturn } from "@/components/site/pay-return";

export const metadata: Metadata = { title: "Payment status", robots: { index: false, follow: false } };

export default function PayReturnPage() {
  return (
    <Suspense fallback={<SiteLoader messages={['Confirming your payment']} />}>
      <PayReturn />
    </Suspense>
  );
}
