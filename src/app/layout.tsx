import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Inter, Space_Grotesk, Space_Mono } from "next/font/google";
import { getServerDict } from "@/i18n/server";
import { DictProvider } from "@/i18n/context";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
});
const spaceMono = Space_Mono({
  variable: "--font-space-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    (process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, ""),
  ),
  title: {
    default: "PrintHub — printing, simply handled",
    template: "%s — PrintHub",
  },
  description:
    "Configure print products, get an instant quote, upload your PDF, and track the order from received to ready.",
  openGraph: {
    type: "website",
    siteName: "PrintHub",
    title: "PrintHub — printing, simply handled",
    description:
      "Configure print products, get an instant quote, upload your PDF, and track the order from received to ready.",
  },
  twitter: {
    card: "summary_large_image",
    title: "PrintHub — printing, simply handled",
    description:
      "Configure print products, get an instant quote, upload your PDF, and track the order from received to ready.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark','color-scheme-dark')}}catch(e){}`;

  const { locale, dict } = await getServerDict();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={`${inter.variable} ${spaceGrotesk.variable} ${spaceMono.variable} antialiased`}
      >
        <DictProvider locale={locale} dict={dict}>
          {children}
          <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
            <SiteFooter dict={dict} />
          </div>
          <CookieConsent />
        </DictProvider>
        <Analytics />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "PrintHub",
              url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://radiohead-gold.vercel.app").replace(/\/$/, ""),
            }),
          }}
        />
      </body>
    </html>
  );
}
