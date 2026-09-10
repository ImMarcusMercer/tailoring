import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AtelierOS — Tailoring Shop",
  description: "Tailoring shop and inventory management demo"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
