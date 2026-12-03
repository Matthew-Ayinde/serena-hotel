import Dashboard from "@/components/staff/pages/dashboard";

// Staff screens render only after the session loads in the browser
// (see StaffShell), so they can't be checked for instant navigation.
export const instant = false;

export default function Page() {
  return <Dashboard />;
}
