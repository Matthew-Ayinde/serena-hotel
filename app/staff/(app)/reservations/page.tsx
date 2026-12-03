import { Suspense } from "react";
import Reservations from "@/components/staff/pages/reservations";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Reservations />
    </Suspense>
  );
}
