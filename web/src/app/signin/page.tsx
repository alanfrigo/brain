"use client";

import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Suspense } from "react";
import Login from "@/components/brain/Login";

function SignInInner() {
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") || "/";

  // The button click runs the local scanning + boot animation. At "done" the
  // Login component fires onAuth, which kicks off the actual GitHub OAuth
  // round-trip — full-page redirect out, then back to callbackUrl.
  const onAuth = () => {
    signIn("github", { callbackUrl });
  };

  return <Login onAuth={onAuth} />;
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInInner />
    </Suspense>
  );
}
