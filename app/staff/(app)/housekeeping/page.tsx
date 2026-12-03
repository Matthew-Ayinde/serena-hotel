import { Suspense } from "react";
import Housekeeping from "@/components/staff/pages/housekeeping";

// Staff screens render only after the session loads in the browser
// (see StaffShell), so they can't be checked for instant navigation.
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Housekeeping />
    </Suspense>
  );
}
