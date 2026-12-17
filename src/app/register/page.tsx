import { InviteOnlyAccess } from "@/components/auth/invite-only-access";

export const metadata = {
  title: "Account Registration Policy - Office Resource Portal",
};

export default function RegisterNoticePage() {
  return <InviteOnlyAccess />;
}
