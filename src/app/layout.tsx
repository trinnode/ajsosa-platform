import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./refinements.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: {
    default: "AJSOSA | A lifelong connection",
    template: "%s | AJSOSA",
  },
  description:
    "The digital home of AJSOSA alumni. Stay connected to your set, take part in association life and help shape what comes next.",
  applicationName: "AJSOSA",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "AJSOSA | A lifelong connection",
    description: "A shared history. A stronger community. A future we build together.",
    type: "website",
    locale: "en_NG",
    siteName: "AJSOSA",
  },
};

export const viewport: Viewport = {
  themeColor: "#21152e",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}<Toaster /></body>
    </html>
  );
}