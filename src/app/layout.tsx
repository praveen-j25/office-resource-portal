import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "Office Resource Management Portal",
  description:
    "Internal Office Resource, Inventory, Purchase & Expense Management Portal",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground overflow-x-clip">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
