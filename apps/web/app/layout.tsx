import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "CropCare · Field companion preview",
  description:
    "Explore CropCare’s local interface foundation for field notes, crop concerns and follow-ups.",
};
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
