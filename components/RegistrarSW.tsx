"use client";

import { useEffect } from "react";
import { guardarConvite } from "@/lib/instalar";

export function RegistrarSW() {
  useEffect(() => {
    guardarConvite();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
