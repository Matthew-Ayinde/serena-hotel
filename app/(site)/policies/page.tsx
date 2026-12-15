import type { Metadata } from "next";
import { hotelPolicies } from "@/lib/policies";
import { siteData } from "@/lib/server/site";

export const metadata: Metadata = {
  title: "Hotel policies",
  description: "Reservation, payment, cancellation, check-in and visitor policies at Serena Hotel & Suites, Okota, Lagos.",
  alternates: { canonical: "/policies" },
};

export default async function PoliciesPage() {
  const { hotel } = await siteData();
  const sections = hotelPolicies(hotel);
  return (
    <section className="mx-auto max-w-3xl px-5 pt-36 pb-24 sm:px-8">
      <div className="eyebrow text-gold-ink">Terms and conditions</div>
      <h1 className="mt-3 font-display text-[48px] leading-tight font-medium">Hotel policies</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">Please read these before you book. By making a reservation you agree to them. Questions? Call {hotel.phone} or email {hotel.email}.</p>
      <nav aria-label="On this page" className="mt-8 flex flex-wrap gap-2">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border border-line px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:border-gold hover:text-ink">{s.title}</a>
        ))}
      </nav>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <div key={s.id} id={s.id} className="scroll-mt-28">
            <h2 className="font-display text-[28px]">{s.title}</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink-2 marker:text-gold-ink">
              {s.items.map((t) => <li key={t}>{t}</li>)}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}
