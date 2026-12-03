import { Suspense } from "react";
import FrontDesk from "@/components/staff/pages/front-desk";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <FrontDesk />
    </Suspense>
  );
}
