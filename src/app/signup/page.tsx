import { InviteOnlyAccess } from "@/components/auth/invite-only-access";

export const metadata = {
  title: "Account Access Policy - Office Resource Portal",
};

export default function SignUpNoticePage() {
  return <InviteOnlyAccess />;
}
