"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isDbIssue = /Atlas|Mongo|whitelist|27017|database|connect/i.test(
    error?.message || "",
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md shadow-lg border-slate-200 bg-white">
        <CardHeader>
          <div className="flex items-center gap-2.5 text-destructive mb-1">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <CardTitle className="text-lg">
              {isDbIssue ? "Database Connection Interrupted" : "Unable to Load Page"}
            </CardTitle>
          </div>
          <CardDescription>
            {isDbIssue
              ? "The portal could not reach MongoDB Atlas. Check Network Access / IP Whitelist (`0.0.0.0/0` or your current IP) or outbound firewall rules for port 27017."
              : "A temporary error occurred while loading this page."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error?.message && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900 break-words">
              {error.message}
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={() => reset()} className="flex-1">
              <RefreshCw className="h-4 w-4 mr-1.5" /> Retry Page
            </Button>
            <Button variant="outline" asChild className="flex-1">
              <Link href="/login">
                <Home className="h-4 w-4 mr-1.5" /> Go to Login
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
