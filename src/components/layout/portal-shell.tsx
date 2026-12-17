"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { KeyRound, ShieldAlert, X } from "lucide-react";
import Sidebar, { type PortalRole } from "./sidebar";
import Navbar from "./navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

interface PortalShellProps {
  role: PortalRole;
  roleLabel: string;
  user: {
    id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    employeeId?: string;
    mustChangePassword?: boolean;
  };
  children: React.ReactNode;
}

export default function PortalShell({
  role,
  roleLabel,
  user,
  children,
}: PortalShellProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [pwCleared, setPwCleared] = useState(false);
  const [pwDialogOpen, setPwDialogOpen] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const showTempBanner =
    Boolean(user.mustChangePassword) && !pwCleared && !bannerDismissed;

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Proceed with NextAuth signOut regardless
    }
    await signOut({ callbackUrl: "/login" });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPwError(json.error || "Unable to update password");
      } else {
        setPwCleared(true);
        setPwDialogOpen(false);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        toast({
          title: "Password updated",
          description: "Your personal password is now active.",
          variant: "success",
        });
        router.refresh();
      }
    } catch {
      setPwError("Network error while updating password");
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="flex h-[100dvh] w-full bg-background overflow-hidden">
      <Sidebar
        role={role}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Navbar
          role={role}
          roleLabel={roleLabel}
          user={user}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onOpenChangePassword={() => {
            setPwError("");
            setPwDialogOpen(true);
          }}
          onLogout={handleLogout}
        />
        {showTempBanner && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950 no-print">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                You are signed in with a temporary/initial password. Set a personal password to secure your account.
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs border-amber-300 bg-white hover:bg-amber-100"
                onClick={() => {
                  setPwError("");
                  setPwDialogOpen(true);
                }}
              >
                <KeyRound className="h-3 w-3 mr-1" /> Set Personal Password
              </Button>
              <button
                type="button"
                aria-label="Dismiss password notice"
                onClick={() => setBannerDismissed(true)}
                className="p-1 rounded hover:bg-amber-200/60 text-amber-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
          {children}
        </main>
      </div>

      <Dialog open={pwDialogOpen} onOpenChange={setPwDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Change Account Password</DialogTitle>
            <DialogDescription>
              Use 8+ characters combining uppercase, lowercase, numbers, and symbols.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePasswordChange} className="space-y-3">
            {pwError && (
              <div className="rounded-md bg-red-50 border border-red-200 p-2.5 text-xs text-destructive">
                {pwError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">Current Password</Label>
              <Input
                id="pw-current"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-new">New Password</Label>
              <Input
                id="pw-new"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-confirm">Confirm New Password</Label>
              <Input
                id="pw-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPwDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pwSaving}>
                {pwSaving ? "Updating..." : "Update Password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
