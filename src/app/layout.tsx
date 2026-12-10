import type { Metadata } from "next";
import { Bricolage_Grotesque, Jost } from "next/font/google";
import { jsonLd } from "@/lib/json-ld";
import { getServerDict } from "@/i18n/server";
import { cspNonce } from "@/lib/nonce";
import { DictProvider } from "@/i18n/context";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";
import { AnalyticsWithConsent } from "@/components/analytics-consent";
import "./globals.css";

// Typography (museum-inspired, open equivalents of the Frans Hals Museum
// identity by KesselsKramer):
// - Display: Bricolage Grotesque -- in the spirit of Raisonne (Commercial
//   Type), their quirky display face.
// - Body: Jost -- a Futura homage, matching Twentieth Century (Monotype).
// - Labels: the display face doubles as the label face (museum signage);
//   no monospace anywhere.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});
const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin"],
});

// Locale-aware: the title, the description and the social cards are the parts of
// a Lithuanian page a visitor sees before the page exists, so they come from the
// dictionary too. `/lt/...` is crawlable (the middleware rewrites it), which makes
// this the difference between an indexable Lithuanian page and an English one
// with a Lithuanian body.
export async function generateMetadata(): Promise<Metadata> {
  const { dict } = await getServerDict();
  return {
    metadataBase: new URL(
      (process.env.NEXT_PUBLIC_SITE_URL ??
        (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")).replace(/\/$/, ""),
    ),
    title: {
      default: dict.meta.title,
      template: "%s — PrintHub",
    },
    description: dict.meta.description,
    openGraph: {
      type: "website",
      siteName: "PrintHub",
      title: dict.meta.title,
      description: dict.meta.description,
    },
    twitter: {
      card: "summary_large_image",
      title: dict.meta.title,
      description: dict.meta.description,
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark','color-scheme-dark')}}catch(e){}`;

  const { locale, dict } = await getServerDict();
  const nonce = await cspNonce();

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: jsonLd({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "PrintHub",
              url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://radiohead-gold.vercel.app").replace(/\/$/, ""),
            }),
          }}
        />
      </head>
      <body
        className={`${bricolage.variable} ${jost.variable} antialiased`}
      >
        <DictProvider locale={locale} dict={dict}>
          {children}
          <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
            <SiteFooter dict={dict} />
          </div>
          <CookieConsent />
        </DictProvider>
        <AnalyticsWithConsent />
      </body>
    </html>
  );
}
