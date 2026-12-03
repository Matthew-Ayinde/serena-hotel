import type { Metadata } from "next";
import { Suspense } from "react";
import { Feedback } from "@/components/site/feedback";

export const metadata: Metadata = { title: "How was your stay?", robots: { index: false, follow: false } };

export default function FeedbackPage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <Feedback />
    </Suspense>
  );
}
