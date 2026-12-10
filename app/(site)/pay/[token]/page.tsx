import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteLoader } from "@/components/site/loader";
import { PayLink } from "@/components/site/pay-link";

export const metadata: Metadata = { title: "Secure payment", robots: { index: false, follow: false } };

export default function PayPage() {
  return (
    <Suspense fallback={<SiteLoader messages={['Preparing your secure payment']} />}>
      <PayLink />
    </Suspense>
  );
}
