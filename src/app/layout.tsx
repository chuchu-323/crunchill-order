import type { Metadata, Viewport } from "next";
import { Noto_Sans_TC } from "next/font/google";
import { TapFeedback } from "@/components/tap-feedback";
import "./globals.css";

const notoSans = Noto_Sans_TC({
  weight: ["500", "700", "900"],
  display: "swap",
  variable: "--font-noto",
  preload: false,
});

export const metadata: Metadata = {
  title: "CRUNCHiLL 美式沾醬炸雞專賣店｜線上預訂自取",
  description: "現炸現做，線上預訂到店自取，現場付款。預計等候 10–15 分鐘。",
  icons: { icon: "/brand/logo-square.jpg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#DE722A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant" className={`${notoSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-paper font-sans text-ink">
        <TapFeedback />
        {children}
      </body>
    </html>
  );
}
