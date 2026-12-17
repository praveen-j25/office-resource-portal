"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";

interface ProfileData {
  employeeId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  designation?: string;
  joiningDate?: string;
  department?: { name: string; code: string };
}

export default function EmployeeProfilePage() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((j) => {
        if (j.data) {
          setProfile(j.data);
          setPhone(j.data.phone || "");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, string> = { phone };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Profile updated", variant: "success" });
        setCurrentPassword("");
        setNewPassword("");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="My Profile"
        description="View your employee details and manage your contact phone or password"
      />

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        profile && (
          <div className="grid gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Employee Information</CardTitle>
                <CardDescription>Managed by Office Administration</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground block text-xs">Employee ID</span>
                  <span className="font-semibold">{profile.employeeId}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Username</span>
                  <span className="font-semibold">@{profile.username}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Full Name</span>
                  <span className="font-semibold">
                    {profile.firstName} {profile.lastName}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Work Email</span>
                  <span className="font-semibold">{profile.email}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Department</span>
                  <span className="font-semibold">{profile.department?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Designation</span>
                  <span className="font-semibold">{profile.designation || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Joining Date</span>
                  <span className="font-semibold">{formatDate(profile.joiningDate)}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contact &amp; Password</CardTitle>
                <CardDescription>Update your phone number or change your password</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSave} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
                    <div className="space-y-1.5">
                      <Label htmlFor="currPass">Current Password</Label>
                      <Input
                        id="currPass"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Required to change password"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="newPass">New Password</Label>
                      <Input
                        id="newPass"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 8 chars, mixed case + symbol"
                      />
                    </div>
                  </div>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Update Profile"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        )
      )}
    </div>
  );
}
