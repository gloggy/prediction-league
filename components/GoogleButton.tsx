"use client";

import { useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import { GoogleIcon } from "@/components/icons";

// Starts the real Google OAuth flow. Supabase redirects to Google, then back to
// /auth/callback, which exchanges the code for a session and sends the user to
// `next` (defaults to the entry router at /).
export function GoogleButton({ next = "/", label = "המשך עם Google" }: { next?: string; label?: string }) {
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setLoading(true);
    const supabase = createSupabaseBrowser();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) setLoading(false); // on success the browser navigates away
  }

  return (
    <button
      onClick={signIn}
      disabled={loading}
      className="btn btn-lg w-full border border-[#dadce0] bg-white text-[#3c4043] hover:brightness-[0.97] disabled:opacity-70"
      type="button"
    >
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          מתחבר…
        </span>
      ) : (
        <>
          <GoogleIcon size={20} /> {label}
        </>
      )}
    </button>
  );
}
