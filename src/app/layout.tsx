import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Learning Hub",
  description: "Platform pembelajaran dan asesmen online.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
