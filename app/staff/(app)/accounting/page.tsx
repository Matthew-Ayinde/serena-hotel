import Accounting from "@/components/staff/pages/accounting";

// Staff screens render only after the session loads in the browser
// (see StaffShell), so they can't be checked for instant navigation.
export const instant = false;

export default function Page() {
  return <Accounting />;
}
