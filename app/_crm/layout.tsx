import "../../apps/johden-crm/app/globals.css";
import CrmShell from "../../apps/johden-crm/components/CrmShell";

export default function JohdenCrmLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <CrmShell>{children}</CrmShell>;
}
