import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { getSettings, PALETTES, themeCss } from "@/lib/settings";
import { siteUrl } from "@/lib/shop";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], variable: "--font-outfit" });

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(siteUrl()),
    title: s.store_name,
    description: s.text,
    openGraph: { title: s.store_name, description: s.title, images: s.photo_url ? [s.photo_url] : [] },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const s = await getSettings();
  return { themeColor: (PALETTES[s.palette] ?? PALETTES.terracota).b, width: "device-width", initialScale: 1 };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <html lang="pt-PT" className={outfit.variable}>
      <head><style dangerouslySetInnerHTML={{ __html: themeCss(s.palette) }} /></head>
      <body>{children}</body>
    </html>
  );
}
