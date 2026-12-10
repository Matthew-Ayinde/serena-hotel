import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHero, SectionHeading } from "@/components/site/bits";
import { Facilities } from "@/components/site/facilities";
import { FAQ, SERVICES, SMALL_SERVICES } from "@/lib/content";
import { HALLS_DEFAULT } from "@/lib/defaults";

export const metadata: Metadata = {
  title: "Our Services",
  description: "Pick-up and drop-off, ample parking, room service, laundry, fast Wi-Fi and breakfast, plus restaurants and bars, Serena Spa, a 24-hour fitness centre, pool, wedding and conference venues, airport transfers, concierge, laundry and more at Serena Hotel and Suites, Lagos.",
  alternates: { canonical: "/services" },
  openGraph: { images: ["/images/serena/boardroom.jpg"] },
};

export default function ServicesPage() {
  return (
    <>
      <PageHero eyebrow="Our services" title="Everything you need, nothing you don't." body="From the first airport pickup to the last cocktail on the terrace, every detail of your stay is taken care of." image="/images/serena/boardroom.jpg" />
      <section id="facilities" className="mx-auto max-w-7xl scroll-mt-24 px-5 pt-24 sm:px-8">
        <SectionHeading center eyebrow="Hotel facilities" title="The essentials, done well." body="Pick-up and drop-off, ample parking, room service, laundry, fast internet and breakfast, ready from the moment you arrive." />
        <Facilities />
      </section>
      <section className="mx-auto max-w-7xl space-y-24 px-5 py-24 sm:px-8">
        {SERVICES.map((s, i) => (
          <article key={s.id} id={s.id} className="grid-cols-1 grid scroll-mt-24 items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className={`relative aspect-[16/11] overflow-hidden rounded-[24px] ${i % 2 ? "lg:order-2" : ""}`}>
              <Image src={s.image} alt={s.title} fill sizes="(min-width: 1024px) 50vw, 100vw" loading={i === 0 ? "eager" : undefined} className="object-cover" />
            </div>
            <div>
              <div className="eyebrow text-gold-ink dark:text-gold">0{i + 1}</div>
              <h2 className="mt-3 font-display text-[40px] leading-tight font-medium">{s.title}</h2>
              <p className="mt-4 text-[15.5px] leading-relaxed text-ink-2">{s.body}</p>
              {s.id === "events" && (
                <ul className="mt-6 space-y-2 text-[14px]">
                  {HALLS_DEFAULT.map((h) => (
                    <li key={h.id} className="flex items-center gap-2"><Check className="size-4 text-gold-ink" /><span className="font-medium">{h.name}</span><span className="text-ink-3">· {h.capacity}</span></li>
                  ))}
                </ul>
              )}
              <Link href={s.id === "events" ? "/contact?subject=Event%20enquiry" : s.id === "transport" ? "/book" : "/contact"} className="group mt-7 inline-flex items-center gap-2 text-[14px] font-semibold">
                {s.id === "events" ? "Request a quote" : s.id === "transport" ? "Add to your booking" : "Ask our concierge"} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </article>
        ))}
      </section>
      <section className="bg-sunken py-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading eyebrow="Also at your service" title="The little things, handled." />
          <div className="grid-cols-1 mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SMALL_SERVICES.map((s) => (
              <div key={s.title} className="rounded-2xl border border-line bg-surface p-6">
                <div className="h-px w-8 bg-gold" />
                <h3 className="mt-4 text-[16px] font-semibold">{s.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-3xl px-5 py-24 sm:px-8">
        <SectionHeading center eyebrow="Good to know" title="Frequently asked questions." />
        <div className="mt-12 divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium">
                {f.q}
                <span className="text-xl leading-none text-gold-ink transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }) }} />
    </>
  );
}
