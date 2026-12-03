import { Suspense } from "react";
import { FolioView } from "@/components/staff/folio-view";

// Staff screens render only after the session loads in the browser
// (see StaffShell), so they can't be checked for instant navigation.
export const instant = false;

export default function FolioPage() {
  return (
    <Suspense fallback={null}>
      <FolioView />
    </Suspense>
  );
}
