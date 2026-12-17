"use client";

import { SessionProvider } from "next-auth/react";
import { ToastManagerProvider } from "@/hooks/use-toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ToastManagerProvider>{children}</ToastManagerProvider>
    </SessionProvider>
  );
}
