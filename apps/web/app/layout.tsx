import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "CropCare · Field records",
  description:
    "Keep field notes on your device and sync them when connected.",
};
export const viewport: Viewport = { themeColor: "#283f33" };
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
