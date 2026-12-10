import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteLoader } from "@/components/site/loader";
import { GuestPortal } from "@/components/site/guest-portal";

export const metadata: Metadata = {
  title: "Manage your booking",
  description: "View, pay, change or cancel your booking, and check in online before you arrive.",
  robots: { index: false, follow: true },
};

export default function ManagePage() {
  return (
    <Suspense fallback={<SiteLoader messages={['Opening your booking']} />}>
      <GuestPortal />
    </Suspense>
  );
}
