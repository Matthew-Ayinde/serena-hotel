import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHero } from "@/components/site/bits";
import { ContactForm } from "@/components/site/contact-form";
import { siteData } from "@/lib/server/site";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Contact Serena Hotel & Suites in Okota, Lagos: reservations, the boardroom, dining and directions. Call, WhatsApp, email or send us a message.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const { hotel } = await siteData();
  const wa = hotel.whatsapp.replace(/\D/g, "");
  return (
    <>
      <PageHero eyebrow="Contact us" title="We'd love to hear from you." body="Reservations, weddings, meetings or a table for dinner: our team replies quickly, every day of the year." image="/images/serena/lounge.png" />
      <section className="grid-cols-1 mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          {[
            { icon: Phone, label: "Call reservations", value: hotel.phone, href: `tel:${hotel.phone.replace(/\s/g, "")}` },
            { icon: MessageCircle, label: "WhatsApp", value: hotel.whatsapp, href: `https://wa.me/${wa}` },
            { icon: Mail, label: "Email", value: hotel.email, href: `mailto:${hotel.email}` },
            { icon: MapPin, label: "Address", value: hotel.address, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hotel.mapQuery)}` },
          ].map((c) => (
            <a key={c.label} href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener" className="flex items-start gap-4 rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-gold">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink"><c.icon className="size-5" /></span>
              <span className="min-w-0">
                <span className="eyebrow block text-ink-3">{c.label}</span>
                <span className="mt-1 block text-[15px] font-medium break-words">{c.value}</span>
              </span>
            </a>
          ))}
          <div className="flex items-start gap-4 rounded-2xl border border-line bg-surface p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-ink"><Clock className="size-5" /></span>
            <span className="text-[14px] text-ink-2">Front desk and concierge open 24 hours. Check-in from {hotel.checkInTime}, check-out by {hotel.checkOutTime}.</span>
          </div>
        </div>
        <Suspense fallback={<div className="h-[520px] rounded-[24px] border border-line bg-surface" />}>
          <ContactForm />
        </Suspense>
      </section>
      <section className="px-5 pb-24 sm:px-8">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-[24px] border border-line">
          <iframe
            title={`Map showing ${hotel.name}`}
            src={`https://www.google.com/maps?q=${encodeURIComponent(hotel.mapQuery)}&output=embed`}
            className="block h-[420px] w-full grayscale-[30%]"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </section>
    </>
  );
}
