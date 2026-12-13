import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lingua — Learn languages for free",
  description: "Lingua is a fictional language-learning reference app inspired by Duolingo. Not affiliated with Duolingo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
