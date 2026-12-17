import Link from "next/link";
import { Building2, KeyRound, ShieldCheck, UserCheck, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function InviteOnlyAccess() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-[480px] shadow-xl border-slate-200 bg-white overflow-hidden">
        <CardHeader className="bg-slate-900 text-white p-6 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 border border-white/20">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-xl">Corporate Access Policy</CardTitle>
              <CardDescription className="text-slate-300">
                Invite-Only Employee Onboarding &amp; Sign Up
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-4 text-sm text-slate-600">
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-blue-950">
            <div className="font-semibold flex items-center gap-2 mb-1">
              <ShieldCheck className="h-4 w-4 text-blue-700" />
              Public Self-Registration Is Disabled
            </div>
            <p className="text-xs leading-relaxed text-blue-900/90">
              To protect company procurement, GST invoices, inventory ledgers, and employee data, open sign-up is restricted to authorized personnel only.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg border p-3.5">
              <UserCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">1. Request Account Provisioning</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ask an authorized **Administrator** to create your Employee profile and assign your Employee ID, username, and temporary password. Super Admins (Managing Directors) have read-only monitoring access.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border p-3.5">
              <KeyRound className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">2. Activate &amp; Update Password</div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Once onboarded, sign in with your corporate username/email or request a reset token from your corporate work email.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <Button asChild className="w-full">
              <Link href="/login">
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Go to Sign In
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/forgot-password">
                <KeyRound className="h-4 w-4 mr-1.5" /> Forgot / Activate Password
              </Link>
            </Button>
          </div>
        </CardContent>

        <CardFooter className="bg-slate-50 border-t px-6 py-3.5 justify-center">
          <p className="text-xs text-slate-500 text-center">
            Office Resource, Inventory &amp; Procurement Portal · Security Enforced
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
