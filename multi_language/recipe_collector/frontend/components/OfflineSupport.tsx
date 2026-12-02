"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
export default function OfflineSupport() {
  const pathname = usePathname();
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker.register("/sw.js").then(async () => {
        const registration = await navigator.serviceWorker.ready;
        // The first page's scripts may load before worker activation; explicitly warm those public assets.
        const urls = Array.from(document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src], link[href]"))
          .map((element) => element instanceof HTMLScriptElement ? element.src : element.href)
          .filter((url) => new URL(url).pathname.startsWith("/_next/static/"));
        registration.active?.postMessage({ type: "PRECACHE_UI", urls });
      }).catch(() => { /* Online use remains available. */ });
    }
  }, [pathname]);
  return null;
}
