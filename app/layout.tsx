import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FixFlow — Smart Complaint & Maintenance Management Platform",
  description:
    "Report it. Track it. Fix it. Centralized complaint intake, AI classification, QR reporting, and real-time maintenance tracking for colleges, hostels, apartment societies, and offices.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-ivory text-charcoal selection:bg-pale-mint selection:text-charcoal">
        {children}
      </body>
    </html>
  );
}
