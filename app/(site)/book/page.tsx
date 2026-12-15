import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteLoader } from "@/components/site/loader";
import { BookingEngine } from "@/components/site/booking-engine";

export const metadata: Metadata = {
  title: "Book your stay",
  description: "Book direct at Serena Hotel & Suites, Lagos: live prices, best-rate guarantee, and secure payment by Paystack. Pay now, or reserve and pay before your deadline.",
  alternates: { canonical: "/book" },
};

export default function BookPage() {
  return (
    <Suspense fallback={<SiteLoader messages={['Checking live availability', 'Finding your best rate', 'Preparing your rooms']} />}>
      <BookingEngine />
    </Suspense>
  );
}
