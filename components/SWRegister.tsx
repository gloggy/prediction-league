"use client";

import { useEffect } from "react";

// Registers the service worker (only over secure contexts: https or localhost).
export function SWRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
