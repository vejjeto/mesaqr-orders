import { Providers } from "@/components/providers";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "MesaQR Orders · Menú QR, Pedidos sin Comisiones y Cocina KDS en Vivo",
  description:
    "Plataforma comercial de menú digital QR por mesa, pedidos directos a cocina y WhatsApp sin comisiones, generador de QR imprimibles y KDS en tiempo real via SSE.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('mesaqr-theme');if(t==='light'){document.documentElement.classList.remove('dark');}else{document.documentElement.classList.add('dark');}}catch(e){document.documentElement.classList.add('dark');}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: Static zero-FOUC theme bootstrap script without user input.
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-zinc-50 text-zinc-900 antialiased selection:bg-orange-500/20 selection:text-orange-600 dark:bg-[#09090b] dark:text-zinc-100">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
