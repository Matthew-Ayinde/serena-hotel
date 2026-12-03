import { Suspense } from "react";
import Guests from "@/components/staff/pages/guests";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Guests />
    </Suspense>
  );
}
