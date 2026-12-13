import type { Metadata } from "next";
import { Instrument_Serif, Inter } from "next/font/google";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PrintKaro — Print without the queue.",
  description:
    "Upload any PDF, pay online via UPI or cards, and collect your fresh prints straight from the shop.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${instrumentSerif.variable} ${inter.variable} scroll-smooth`}
    >
      <body className="min-h-screen bg-[#f4f3ef] text-[#111111] font-sans antialiased selection:bg-[#111111] selection:text-[#f4f3ef]">
        {children}
      </body>
    </html>
  );
}
