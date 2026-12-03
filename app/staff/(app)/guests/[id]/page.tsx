import { Suspense } from "react";
import { GuestProfile } from "@/components/staff/guest-profile";

export default function GuestPage() {
  return (
    <Suspense fallback={null}>
      <GuestProfile />
    </Suspense>
  );
}
