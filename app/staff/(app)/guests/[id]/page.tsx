import { Suspense } from "react";
import { GuestProfile } from "@/components/staff/guest-profile";

// Staff screens render only after the session loads in the browser
// (see StaffShell), so they can't be checked for instant navigation.
export const instant = false;

export default function GuestPage() {
  return (
    <Suspense fallback={null}>
      <GuestProfile />
    </Suspense>
  );
}
