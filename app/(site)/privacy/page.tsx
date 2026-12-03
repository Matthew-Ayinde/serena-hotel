import type { Metadata } from "next";
import { siteData } from "@/lib/server/site";

export const metadata: Metadata = { title: "Privacy policy", description: "How Serena Hotel and Suites collects, uses and protects your personal data under the Nigeria Data Protection Act.", alternates: { canonical: "/privacy" } };

export default async function PrivacyPage() {
  const { hotel } = await siteData();
  const sections: [string, string][] = [
    ["Who we are", `${hotel.name} (${hotel.rcNumber}), ${hotel.address}, is the controller of the personal data you give us when you book, stay or contact us.`],
    ["What we collect", "Your name, contact details, booking details, payment confirmations (never your full card number), the identity document we are required to record at check-in, your preferences, and any messages you send us."],
    ["Why we use it", "To manage your booking and stay, meet our legal obligations for guest registration and tax, keep the hotel safe, and, only if you agree, send you occasional offers. You can unsubscribe at any time."],
    ["Who we share it with", "Our payment provider (Paystack), our email provider, and authorities when the law requires it. We never sell your data."],
    ["How long we keep it", "Booking and financial records are kept for six years, as Nigerian tax law requires. Other personal data is erased on request or after three years without a stay."],
    ["Your rights", `Under the Nigeria Data Protection Act 2023 you can ask to see, correct, export or erase your data, and to object to marketing. Email ${hotel.email} and we will respond within 30 days.`],
    ["Security", "Data is encrypted in transit and at rest. Staff access is limited by role, protected by sign-in codes, and every change is recorded in an audit log."],
  ];
  return (
    <section className="mx-auto max-w-3xl px-5 pt-36 pb-24 sm:px-8">
      <div className="eyebrow text-gold-ink">Legal</div>
      <h1 className="mt-3 font-display text-[48px] leading-tight font-medium">Privacy policy</h1>
      <p className="mt-3 text-sm text-ink-3">Last updated 1 December 2026</p>
      <div className="mt-10 space-y-8">
        {sections.map(([h, b]) => (
          <div key={h}>
            <h2 className="font-display text-[26px]">{h}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{b}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
