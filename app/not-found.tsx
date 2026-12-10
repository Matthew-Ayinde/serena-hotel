import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { StatusPage } from "@/components/site/status-page";
import { DEFAULT_HOTEL } from "@/lib/defaults";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

/** Unmatched URLs render outside the site layout, so this page carries its own small header. */
export default function NotFound() {
  return (
    <>
      <header className="mx-auto w-full max-w-7xl px-5 pt-6 sm:px-8">
        <Link href="/" aria-label={`${DEFAULT_HOTEL.name} home`} className="inline-block">
          <Wordmark name={DEFAULT_HOTEL.name} />
        </Link>
      </header>
      <main id="main" className="flex-1">
        <StatusPage eyebrow="Page not found" title="We couldn't find that page." body="The link may be old, or the page has moved. Everything else is right where you left it." />
      </main>
    </>
  );
}
