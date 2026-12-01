import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { AuthForm } from "@/components/auth-form";

export default function SignupPage() {
  return (
    <div className="mx-auto w-[min(1120px,100%-2.5rem)]">
      <SiteHeader />
      <main className="py-20">
        <Suspense fallback={null}>
          <AuthForm mode="signup" />
        </Suspense>
      </main>
    </div>
  );
}
