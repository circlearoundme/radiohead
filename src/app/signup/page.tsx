import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { AuthForm } from "@/components/auth-form";
import { getServerDict } from "@/i18n/server";

export const metadata = {
  // Private pages carry no SEO value and must stay out of indexes.
  robots: { index: false, follow: false },
};



export default async function SignupPage() {
  const { locale } = await getServerDict();
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader locale={locale} />
      <main className="py-20">
        <Suspense fallback={null}>
          <AuthForm mode="signup" />
        </Suspense>
      </main>
    </div>
  );
}
