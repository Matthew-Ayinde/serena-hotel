import { Suspense } from "react";
import Housekeeping from "@/components/staff/pages/housekeeping";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Housekeeping />
    </Suspense>
  );
}
