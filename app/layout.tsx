import "./globals.css";
import Script from "next/script";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "WoW Forever Helper", description: "Personajes, equipo y plan diario para WoW: Forever" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <Script id="wh-config" strategy="beforeInteractive">{`window.whTooltips = { colorLinks: false, iconizeLinks: false, renameLinks: false };`}</Script>
        <Script src="https://wow.zamimg.com/widgets/power.js" strategy="afterInteractive" />
        {children}
      </body>
    </html>
  );
}
