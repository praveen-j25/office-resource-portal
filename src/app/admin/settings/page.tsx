"use client";

import React, { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus } from "lucide-react";

interface DepartmentRow {
  _id: string;
  name: string;
  code: string;
  description?: string;
}

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDepts = async () => {
    const res = await fetch("/api/departments");
    const json = await res.json();
    if (res.ok) setDepartments(json.data || []);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDepts();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const addDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, code, description }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Error", description: json.error, variant: "destructive" });
      } else {
        toast({ title: "Department added", variant: "success" });
        setName("");
        setCode("");
        setDescription("");
        loadDepts();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Portal Settings"
        description="Manage office departments and inspect active alert schedule thresholds"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Departments</CardTitle>
            <CardDescription>Internal office departments</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {departments.map((d) => (
                <div key={d._id} className="flex items-center justify-between border rounded p-2 text-sm">
                  <div>
                    <div className="font-medium">{d.name}</div>
                    <div className="text-xs text-muted-foreground">{d.description || "—"}</div>
                  </div>
                  <Badge variant="outline">{d.code}</Badge>
                </div>
              ))}
            </div>
            <form onSubmit={addDepartment} className="space-y-3 border-t pt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Department Name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Code</Label>
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="FAC" required />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Description</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <Button type="submit" size="sm" disabled={saving}>
                <Plus className="h-4 w-4 mr-1" /> Add Department
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Automated Alert Thresholds</CardTitle>
            <CardDescription>Configured in background job schedules</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b pb-2">
              <span>Batch Expiry Alerts</span>
              <span className="font-semibold">30, 15, 7, 0 days</span>
            </div>
            <div className="flex justify-between border-b pb-2">
              <span>IT Asset Warranty Alerts</span>
              <span className="font-semibold">60, 30, 7, 0 days</span>
            </div>
            <div className="flex justify-between border-b pb-2">
              <span>Low Stock Threshold</span>
              <span className="font-semibold">Per-product min stock level</span>
            </div>
            <div className="flex justify-between">
              <span>MD Monthly Summary Report</span>
              <span className="font-semibold">1st of every month</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
