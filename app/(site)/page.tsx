import { ArrowRight, BedDouble, Car, Clock, Maximize2, ShieldCheck, Sparkles, Tag, Users } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BookingBar } from "@/components/site/booking-bar";
import { Eyebrow, SectionHeading } from "@/components/site/bits";
import { Facilities } from "@/components/site/facilities";
import { Gallery } from "@/components/site/gallery";
import { Metrics } from "@/components/site/metrics";
import { ReviewSummary, Testimonials } from "@/components/site/testimonials";
import { DINING, HIGHLIGHTS } from "@/lib/content";
import { naira } from "@/lib/format";
import { siteData } from "@/lib/server/site";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Serena Hotel & Suites · 3-star hotel in Okota, Lagos" },
  description:
    "32 comfortable rooms at a 3-star hotel in Okota, Lagos, with complimentary breakfast, free Wi-Fi and parking, 24-hour electricity, a restaurant, bars, spa and airport transfers. Book direct for the best rate.",
  alternates: { canonical: "/" },
  openGraph: { images: [{ url: "/images/serena/lounge.png", width: 1024, height: 683, alt: "The guest lounge at Serena Hotel & Suites" }] },
};

export default async function HomePage() {
  const { hotel, roomTypes, gallery, testimonials } = await siteData();
  const site = siteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Hotel",
    name: hotel.name,
    description: "3-star hotel in Okota, Lagos, with 32 rooms, complimentary breakfast, restaurant, bars, spa and a boardroom.",
    url: site,
    telephone: hotel.phone,
    email: hotel.email,
    image: [`${site}/images/serena/exterior.jpg`, `${site}/images/serena/lounge.png`, `${site}/images/serena/boardroom.jpg`],
    address: { "@type": "PostalAddress", streetAddress: hotel.address, addressLocality: hotel.city, addressCountry: "NG" },
    checkinTime: hotel.checkInTime,
    checkoutTime: hotel.checkOutTime,
    numberOfRooms: 150,
    starRating: { "@type": "Rating", ratingValue: "3" },
    priceRange: `${naira(Math.min(...roomTypes.map((t) => t.rate)))} – ${naira(Math.max(...roomTypes.map((t) => t.rate)))}`,
    amenityFeature: ["Free Wi-Fi", "Free parking", "Airport shuttle", "Room service", "Laundry service", "Breakfast", "Outdoor pool", "Spa", "Fitness centre", "Restaurant", "Bar"].map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-noir text-cream">
        <Image src="/images/serena/lounge.png" alt="The guest lounge at Serena Hotel & Suites" fill loading="eager" fetchPriority="high" sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-noir via-noir/35 to-noir/45" />
        <div className="mx-auto w-full max-w-7xl px-5 pt-32 pb-10 sm:px-8 sm:pb-14">
          {/* <Eyebrow className="text-gold">{hotel.tagline}</Eyebrow> */}
          <h1 className="animate-fade-up mt-6 max-w-4xl font-display text-[48px] leading-[1.06] font-normal sm:text-[76px] lg:text-[88px]">
            Where comfort <em className="font-normal text-gold">meets</em> the city.
          </h1>
          <p className="animate-fade-up mt-6 max-w-xl text-[16px] leading-relaxed text-cream/80 [animation-delay:120ms] sm:text-[17px]">
            A calm, 3-star retreat in Okota, Lagos. 32 comfortable rooms, complimentary breakfast, 24-hour electricity and service that remembers your name.
          </p>
          <div className="animate-fade-up mt-10 [animation-delay:220ms]">
            <BookingBar />
          </div>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-cream/70">
            <span className="flex items-center gap-1.5"><Tag className="size-3.5 text-gold" />Best rate when you book direct</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-gold" />Complimentary breakfast & Wi-Fi</span>
            <span className="flex items-center gap-1.5"><Car className="size-3.5 text-gold" />Airport pickup on request</span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
        <div className="grid-cols-1 grid gap-14 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <SectionHeading eyebrow="Welcome" title={<>A quieter kind of <em className="text-gold-ink dark:text-gold">comfort</em> in Lagos.</>} body="Step in from the energy of the city to a calm, secure hotel with 24-hour electricity and CCTV. Our rooms are comfortable, breakfast is on us, and our team is here around the clock to make your stay effortless." />
            <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
              {HIGHLIGHTS.map((h) => (
                <div key={h.label} className="bg-surface px-5 py-6">
                  <div className="font-display text-[38px] leading-none text-gold-ink dark:text-gold">{h.value}</div>
                  <div className="mt-2 text-xs text-ink-2">{h.label}</div>
                </div>
              ))}
            </div>
            <Link href="/about" className="group mt-8 inline-flex items-center gap-2 text-[14px] font-semibold">
              Our story <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="relative">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[28px]">
              <Image src="/images/serena/boardroom.jpg" alt="The meeting room, set for a board meeting" fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="absolute -bottom-8 -left-4 hidden w-56 overflow-hidden rounded-2xl border-8 border-canvas sm:block lg:-left-12">
              <div className="relative aspect-square">
                <Image src="/images/serena/reception.png" alt="The front desk at reception" fill sizes="224px" className="object-cover" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="facilities" className="mx-auto max-w-7xl px-5 pb-24 sm:px-8 sm:pb-32">
        <div className="flex flex-wrap items-end justify-between gap-6 border-t border-line pt-20 sm:pt-24">
          <SectionHeading eyebrow="Hotel facilities" title={<>Everything you need, <em className="text-gold-ink dark:text-gold">close at hand.</em></>} body="The essentials that make a stay easy, included and ready the moment you arrive." />
          <Link href="/services" className="group inline-flex items-center gap-2 rounded-full border border-ink/15 px-5 py-3 text-[13px] font-semibold hover:border-gold">
            All services <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
        <Facilities />
      </section>

      <section aria-label="Serena in numbers" className="relative isolate overflow-hidden bg-noir py-20 text-cream sm:py-28">
        <Image src="/images/serena/exterior.jpg" alt="" fill sizes="100vw" className="-z-10 scale-110 object-cover opacity-30 blur-[3px]" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-noir/70 via-noir/40 to-noir/80" />
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mb-14 flex items-center justify-center gap-4 sm:mb-16">
            <span className="h-px w-10 bg-gold/50" />
            <span className="eyebrow text-gold">Serena in numbers</span>
            <span className="h-px w-10 bg-gold/50" />
          </div>
          <Metrics />
        </div>
      </section>

      <section className="bg-sunken py-24 sm:py-32">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading eyebrow="Rooms & suites" title="Five ways to stay." body="From the Classic Room for a quick business trip to the Executive Suite, with bathrobes, slippers and an electric kettle." />
            <Link href="/rooms" className="group inline-flex items-center gap-2 rounded-full border border-ink/15 px-5 py-3 text-[13px] font-semibold hover:border-gold">
              View all rooms <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="scroll-thin -mx-5 mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 sm:-mx-8 sm:px-8">
            {roomTypes.map((t) => (
              <Link key={t.id} href={`/rooms/${t.id.toLowerCase()}`} className="group w-[82%] shrink-0 snap-start sm:w-[46%] lg:w-[31%]">
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl">
                  <Image src={t.image} alt={t.name} fill sizes="(min-width: 1024px) 31vw, (min-width: 640px) 46vw, 82vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-noir/85 to-transparent p-5 pt-20 text-cream">
                    <div className="font-display text-[28px] leading-tight">{t.name}</div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-cream/75">
                      {!!t.size && <span className="flex items-center gap-1"><Maximize2 className="size-3" />{t.size} m²</span>}
                      {t.bed && <span className="flex items-center gap-1"><BedDouble className="size-3" />{t.bed}</span>}
                      <span className="flex items-center gap-1"><Users className="size-3" />Up to {t.capacity} guests</span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-[13px]">
                  <span className="text-ink-2">{t.view ?? ""}</span>
                  <span>
                    from <span className="num font-semibold">{naira(t.rate)}</span> <span className="text-ink-3">/ night</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
        <SectionHeading eyebrow="Dining" title="Eat well, at any hour." body="Complimentary breakfast every morning, our restaurant, the VIP restaurant and bar, and the outdoor bar for relaxed evenings." />
        <div className="grid-cols-1 mt-14 grid gap-6 md:grid-cols-3">
          {DINING.map((d) => (
            <article key={d.name} className="group">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                <Image src={d.image} alt={d.name} fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
              </div>
              <div className="eyebrow mt-5 text-ink-3">{d.kind}</div>
              <h3 className="mt-2 font-display text-[28px] leading-tight">{d.name}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{d.body}</p>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3"><Clock className="size-3.5" />{d.hours}</p>
            </article>
          ))}
        </div>
      </section>

      {gallery.length > 0 && (
        <section id="gallery" className="bg-sunken py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <SectionHeading eyebrow="Gallery" title={<>A look <em className="text-gold-ink dark:text-gold">around.</em></>} body="The rooms, the lounge, the food and the small moments in between. Tap any photo to see it full size." />
              <span className="num text-[12px] tracking-[0.2em] text-ink-3">{String(gallery.length).padStart(2, "0")} PHOTOS</span>
            </div>
            <Gallery images={gallery} />
          </div>
        </section>
      )}

      <section className="relative isolate overflow-hidden bg-noir py-24 text-cream sm:py-32">
        <Image src="/images/serena/boardroom.jpg" alt="" fill sizes="100vw" className="-z-10 object-cover opacity-30" />
        <div className="grid-cols-1 mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:items-end">
          <SectionHeading light eyebrow="Meetings" title="Meet in comfort." body="Our boardroom suits board meetings, interviews and training sessions, with catering from our kitchen and rooms for out-of-town guests." />
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <Link href="/contact?subject=Boardroom%20enquiry" className="inline-flex h-12 items-center gap-2 rounded-full bg-gold px-6 text-[14px] font-semibold text-on-gold hover:bg-gold-hover">
              Book the boardroom <ArrowRight className="size-4" />
            </Link>
            <Link href="/services#events" className="inline-flex h-12 items-center rounded-full border border-cream/30 px-6 text-[14px] font-semibold hover:border-gold hover:text-gold">
              About the boardroom
            </Link>
          </div>
        </div>
      </section>

      {testimonials.length > 0 && (
        <section id="reviews" className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
          <div className="flex flex-wrap items-end justify-between gap-8">
            <SectionHeading eyebrow="Guest experiences" title={<>In their <em className="text-gold-ink dark:text-gold">own words.</em></>} body="What guests say after staying with us, in their own words." />
            <ReviewSummary items={testimonials} />
          </div>
          <Testimonials items={testimonials} />
        </section>
      )}

      <section className="px-5 pb-24 sm:px-8 sm:pb-32">
        <div className="grid-cols-1 mx-auto grid max-w-7xl overflow-hidden rounded-[28px] bg-gold text-on-gold lg:grid-cols-2">
          <div className="p-10 sm:p-14">
            <div className="eyebrow flex items-center gap-3"><Sparkles className="size-4" />Book direct</div>
            <h2 className="mt-5 font-display text-[40px] leading-[1.02] font-medium sm:text-[52px]">Our best rate, and a little more.</h2>
            <ul className="mt-8 space-y-3 text-[15px]">
              {["Lowest price, guaranteed", "Pay now, or reserve and pay before your deadline", "Complimentary breakfast, Wi-Fi and parking", "Online check-in and airport pickup in two taps"].map((b) => (
                <li key={b} className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0" />{b}</li>
              ))}
            </ul>
            <Link href="/book" className="mt-10 inline-flex h-12 items-center gap-2 rounded-full bg-noir px-7 text-[14px] font-semibold text-cream hover:opacity-90">
              Book your stay <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="relative min-h-72">
            <Image src="/images/serena/lounge.png" alt="The guest lounge" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
          </div>
        </div>
      </section>
    </>
  );
}
