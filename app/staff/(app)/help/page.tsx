import type { Metadata } from "next";
import { Suspense } from "react";
import Help from "@/components/staff/pages/help";

export const metadata: Metadata = { title: "Help & guides" };

// Staff screens render only after the session loads in the browser
// (see StaffShell), so they can't be checked for instant navigation.
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Help />
    </Suspense>
  );
}
