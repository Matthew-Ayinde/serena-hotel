import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHero, SectionHeading } from "@/components/site/bits";
import { ABOUT } from "@/lib/content";

export const metadata: Metadata = {
  title: "About Us",
  description: "The story of Serena Hotel and Suites: a 3-star hotel in Okota, Lagos, built around warm Nigerian hospitality, quiet comfort and local pride.",
  alternates: { canonical: "/about" },
  openGraph: { images: ["/images/serena/lounge.png"] },
};

export default function AboutPage() {
  return (
    <>
      <PageHero eyebrow="About us" title={<>Hospitality, <em className="text-gold">done properly.</em></>} body="A Lagos hotel with an international standard and a Nigerian heart." image="/images/serena/lounge.png" />
      <section className="grid-cols-1 mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionHeading eyebrow="Our story" title="Built around how a stay should feel." />
          <div className="mt-6 space-y-5 text-[15.5px] leading-relaxed text-ink-2">
            {ABOUT.story.map((p) => <p key={p}>{p}</p>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="relative mt-12 aspect-[3/4] overflow-hidden rounded-2xl"><Image src="/images/serena/exterior.jpg" alt="The hotel building on Asoge Street" fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" /></div>
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl"><Image src="/images/serena/reception.png" alt="The front desk at reception" fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" /></div>
        </div>
      </section>
      <section className="bg-noir py-24 text-cream">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading light eyebrow="What we believe" title="Four promises we keep." />
          <div className="grid-cols-1 mt-14 grid gap-px overflow-hidden rounded-2xl bg-cream/10 sm:grid-cols-2 lg:grid-cols-4">
            {ABOUT.values.map((v, i) => (
              <div key={v.title} className="bg-noir p-8">
                <div className="font-display text-[40px] text-gold">0{i + 1}</div>
                <h3 className="mt-4 font-display text-[26px]">{v.title}</h3>
                <p className="mt-3 text-[14.5px] leading-relaxed text-cream/65">{v.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-5 py-24 sm:px-8">
        <SectionHeading center eyebrow="Milestones" title="Our journey so far." />
        <ol className="relative mt-14 space-y-10 border-l border-gold/50 pl-8 sm:mx-auto sm:max-w-2xl">
          {ABOUT.milestones.map((m) => (
            <li key={m.year} className="relative">
              <span className="absolute top-1.5 -left-[37px] size-3 rounded-full bg-gold ring-4 ring-canvas" />
              <div className="font-display text-[30px] leading-none text-gold-ink dark:text-gold">{m.year}</div>
              <p className="mt-2 text-[15px] text-ink-2">{m.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="px-5 pb-24 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-[28px] border border-line bg-surface p-10 sm:flex-row sm:items-center sm:p-14">
          <div>
            <h2 className="font-display text-[36px] leading-tight sm:text-[44px]">Come and see for yourself.</h2>
            <p className="mt-2 text-[15px] text-ink-2">Book direct for our best rate and free cancellation.</p>
          </div>
          <Link href="/book" className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-gold px-7 text-[14px] font-semibold text-on-gold hover:bg-gold-hover">Book your stay <ArrowRight className="size-4" /></Link>
        </div>
      </section>
    </>
  );
}
