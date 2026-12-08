import type { Metadata } from "next";
import "./globals.css";
import "./studio.css";
import './guest.css';

export const metadata: Metadata = {
  title: "Salapang Tailors",
  description: "Tailoring shop, ordering and inventory management",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
