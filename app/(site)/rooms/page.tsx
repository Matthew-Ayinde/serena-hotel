import { ArrowRight, BedDouble, Check, Maximize2, Mountain, Users } from "lucide-react";
import type { Metadata } from "next";
import Image from "@/components/site/hotel-image";
import Link from "next/link";
import { PageHero } from "@/components/site/bits";
import { naira } from "@/lib/format";
import { siteData } from "@/lib/server/site";

export const metadata: Metadata = {
  title: "Rooms & Suites",
  description: "Classic rooms, Deluxe and Super Deluxe rooms, Executive Deluxe rooms and Executive Suites in Okota, Lagos. Compare sizes, views and rates, and book direct.",
  alternates: { canonical: "/rooms" },
  openGraph: { images: ["/images/rooms/executive-suite.jpg"] },
};

export default async function RoomsPage() {
  const { roomTypes } = await siteData();
  return (
    <>
      <PageHero eyebrow="Rooms & suites" title="Rest, beautifully." body="32 rooms across five categories, each for up to two guests, with air conditioning, a private bathroom, TV, mini fridge, wardrobe and intercom. Breakfast is on us." image="/images/rooms/executive-deluxe.jpg" />
      <section className="mx-auto max-w-7xl space-y-20 px-5 py-20 sm:px-8 sm:py-28">
        {roomTypes.map((t, i) => (
          <article key={t.id} className="grid-cols-1 grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <Link href={`/rooms/${t.id.toLowerCase()}`} className={`group relative aspect-[5/4] overflow-hidden rounded-[24px] ${i % 2 ? "lg:order-2" : ""}`}>
              <Image src={t.image} alt={t.name} fill loading={i === 0 ? "eager" : undefined} sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
            </Link>
            <div>
              <div className="eyebrow text-gold-ink dark:text-gold">0{i + 1}{t.view ? ` · ${t.view}` : ""}</div>
              <h2 className="mt-3 font-display text-[40px] leading-tight font-medium sm:text-[48px]">{t.name}</h2>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-2">
                {!!t.size && <span className="flex items-center gap-1.5"><Maximize2 className="size-4 text-gold-ink" />{t.size} m²</span>}
                {t.bed && <span className="flex items-center gap-1.5"><BedDouble className="size-4 text-gold-ink" />{t.bed}</span>}
                <span className="flex items-center gap-1.5"><Users className="size-4 text-gold-ink" />Up to {t.capacity} guests</span>
                {t.view && <span className="flex items-center gap-1.5"><Mountain className="size-4 text-gold-ink" />{t.view}</span>}
              </div>
              <p className="mt-5 text-[15.5px] leading-relaxed text-ink-2">{t.description}</p>
              <ul className="mt-6 grid grid-cols-2 gap-2 text-[13.5px]">
                {t.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2"><Check className="size-3.5 text-gold-ink" />{a}</li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-5">
                <div>
                  <div className="text-xs text-ink-3">Direct rate, per room per night</div>
                  <div className="num font-display text-[30px] leading-none">{naira(t.rate)}</div>
                </div>
                <Link href={`/book?type=${t.id}`} className="inline-flex h-12 items-center gap-2 rounded-full bg-gold px-6 text-[14px] font-semibold text-on-gold hover:bg-gold-hover">Book this room <ArrowRight className="size-4" /></Link>
                <Link href={`/rooms/${t.id.toLowerCase()}`} className="text-[14px] font-semibold underline-offset-4 hover:underline">Details</Link>
              </div>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
