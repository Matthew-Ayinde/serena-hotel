import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestPortal } from "@/components/site/guest-portal";

export const metadata: Metadata = {
  title: "Manage your booking",
  description: "View, pay, change or cancel your booking, and check in online before you arrive.",
  robots: { index: false, follow: true },
};

export default function ManagePage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <GuestPortal />
    </Suspense>
  );
}
