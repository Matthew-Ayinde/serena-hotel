import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingEngine } from "@/components/site/booking-engine";

export const metadata: Metadata = {
  title: "Book your stay",
  description: "Book direct at Serena Hotel and Suites, Lagos: live prices, best-rate guarantee, free cancellation up to 48 hours and secure payment by Paystack.",
  alternates: { canonical: "/book" },
};

export default function BookPage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <BookingEngine />
    </Suspense>
  );
}
