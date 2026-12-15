import { ArrowLeft, ArrowRight, BedDouble, Check, Clock, Maximize2, Mountain, Users } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingBar } from "@/components/site/booking-bar";
import { ROOM_TYPES_DEFAULT } from "@/lib/defaults";
import { naira } from "@/lib/format";
import { BREAKFAST_HOURS, clock } from "@/lib/policies";
import { siteData } from "@/lib/server/site";

/** Hotel-wide amenities that come free with every room. */
const INCLUDED = [`Complimentary breakfast (${BREAKFAST_HOURS})`, "Free Wi-Fi", "Free parking", "24-hour electricity", "24-hour CCTV security"];

export function generateStaticParams() {
  return ROOM_TYPES_DEFAULT.map((t) => ({ id: t.id.toLowerCase() }));
}

export async function generateMetadata({ params }: PageProps<"/rooms/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { roomTypes } = await siteData();
  const t = roomTypes.find((x) => x.id.toLowerCase() === id);
  if (!t) return { title: "Room not found" };
  return {
    title: t.name,
    description: `${t.name}: up to ${t.capacity} guests. ${t.description}`,
    alternates: { canonical: `/rooms/${id}` },
    openGraph: { images: [t.image] },
  };
}

// The room id is URL data, so it is read inside <Suspense>: the static shell (header, footer) renders
// immediately and the room streams in, instead of the whole route blocking on params.
export default function RoomPage({ params }: PageProps<"/rooms/[id]">) {
  return (
    <Suspense fallback={<RoomSkeleton />}>
      <RoomDetail params={params} />
    </Suspense>
  );
}

function RoomSkeleton() {
  return (
    <>
      <section className="min-h-[70vh] bg-noir" aria-hidden />
      <div className="mx-auto h-96 max-w-7xl px-5 py-20 sm:px-8" aria-busy="true" />
    </>
  );
}

async function RoomDetail({ params }: { params: PageProps<"/rooms/[id]">["params"] }) {
  const { id } = await params;
  const { roomTypes, hotel } = await siteData();
  const t = roomTypes.find((x) => x.id.toLowerCase() === id);
  if (!t) notFound();
  const others = roomTypes.filter((x) => x.id !== t.id).slice(0, 3);
  return (
    <>
      <section className="relative isolate flex min-h-[70vh] items-end overflow-hidden bg-noir pt-28 pb-12 text-cream">
        <Image src={t.image} alt={t.name} fill loading="eager" fetchPriority="high" sizes="100vw" className="-z-10 object-cover opacity-75" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-noir via-noir/30 to-noir/20" />
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <Link href="/rooms" className="inline-flex items-center gap-1.5 text-xs text-cream/70 hover:text-gold"><ArrowLeft className="size-3.5" />All rooms</Link>
          <h1 className="mt-4 font-display text-[46px] leading-[1.06] font-normal sm:text-[68px]">{t.name}</h1>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-cream/80">
            {!!t.size && <span className="flex items-center gap-1.5"><Maximize2 className="size-4 text-gold" />{t.size} m²</span>}
            {t.bed && <span className="flex items-center gap-1.5"><BedDouble className="size-4 text-gold" />{t.bed}</span>}
            <span className="flex items-center gap-1.5"><Users className="size-4 text-gold" />Up to {t.capacity} guests</span>
            {t.view && <span className="flex items-center gap-1.5"><Mountain className="size-4 text-gold" />{t.view}</span>}
          </div>
        </div>
      </section>
      <section className="grid-cols-1 mx-auto grid max-w-7xl gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="font-display text-[26px] leading-snug sm:text-[30px]">{t.description}</p>
          <h2 className="eyebrow mt-12 text-ink-3">In the room</h2>
          <ul className="grid-cols-1 mt-5 grid gap-3 sm:grid-cols-2">
            {t.amenities.map((a) => (
              <li key={a} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-[14px]"><Check className="size-4 text-gold-ink" />{a}</li>
            ))}
          </ul>
          <h2 className="eyebrow mt-10 text-ink-3">Included with your stay</h2>
          <ul className="grid-cols-1 mt-5 grid gap-3 sm:grid-cols-2">
            {INCLUDED.map((a) => (
              <li key={a} className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-[14px]"><Check className="size-4 text-gold-ink" />{a}</li>
            ))}
          </ul>
          <div className="grid-cols-1 mt-10 grid gap-4 sm:grid-cols-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl"><Image src="/images/bathroom.jpg" alt="Bathroom" fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover" /></div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl"><Image src="/images/dining.jpg" alt="Dining at the hotel restaurant" fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover" /></div>
          </div>
        </div>
        <aside className="h-fit rounded-[24px] border border-line bg-surface p-7 lg:sticky lg:top-24">
          <div className="text-xs text-ink-3">From, per night, before tax</div>
          <div className="num mt-1 font-display text-[44px] leading-none">{naira(t.rate)}</div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3"><Clock className="size-3.5" />Check-in from {clock(hotel.checkInTime)} · check-out by {clock(hotel.checkOutTime)}</p>
          <div className="mt-6"><BookingBar compact className="md:flex-col md:divide-x-0 md:divide-y" /></div>
          <Link href={`/book?type=${t.id}`} className="mt-4 flex items-center justify-center gap-2 text-[13px] font-semibold hover:text-gold-ink">Book the {t.name} <ArrowRight className="size-4" /></Link>
        </aside>
      </section>
      <section className="bg-sunken py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className="font-display text-[36px]">You may also like</h2>
          <div className="grid-cols-1 mt-8 grid gap-6 md:grid-cols-3">
            {others.map((o) => (
              <Link key={o.id} href={`/rooms/${o.id.toLowerCase()}`} className="group">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl"><Image src={o.image} alt={o.name} fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.04]" /></div>
                <div className="mt-3 flex items-baseline justify-between"><span className="font-display text-[24px]">{o.name}</span><span className="num text-[13px] text-ink-2">from {naira(o.rate)}</span></div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
