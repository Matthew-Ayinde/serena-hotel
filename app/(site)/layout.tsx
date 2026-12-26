import { PageSearch } from '@/components/page-search'
import { Suspense } from "react";
import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { siteData } from "@/lib/server/site";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const { hotel } = await siteData();
  return (
    <>
      <PageSearch />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-gold focus:px-4 focus:py-2 focus:text-on-gold">
        Skip to content
      </a>
      <Suspense fallback={<div className="fixed inset-x-0 top-0 z-40 h-18" />}>
        <SiteHeader name={hotel.name} phone={hotel.phone} />
      </Suspense>
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter hotel={hotel} />
    </>
  );
}
