import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffShell } from "@/components/staff/shell";

export const metadata: Metadata = {
  title: { default: "Staff", template: "%s · Staff · Serena" },
  robots: { index: false, follow: false },
};

function Splash() {
  return <div className="min-h-dvh flex-1 bg-noir" />;
}

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <Suspense fallback={<Splash />}>
      <StaffShell>{children}</StaffShell>
    </Suspense>
  );
}
