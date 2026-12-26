"use client";

import { useEffect, useSyncExternalStore } from "react";

// Google Analytics loads only after the visitor allows it on the consent banner. Until then no tag
// script is fetched at all, which keeps every page lighter and keeps the banner honest.
const STORAGE_KEY = "cw_consent_v1";
const CHANGE_EVENT = "cw_consent_change";
const PROPERTIES = ["G-SQPH98DCQ5", "G-5YLL728Z6Y"];

function readConsent(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export default function Analytics() {
  const consent = useSyncExternalStore(subscribe, readConsent, () => null);
  useEffect(() => {
    if (consent !== "accepted") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    if (w.__cwGtagLoaded) return;
    w.__cwGtagLoaded = true;
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer.push(arguments);
    };
    w.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    w.gtag("js", new Date());
    for (const id of PROPERTIES) w.gtag("config", id);
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${PROPERTIES[0]}`;
    document.head.appendChild(s);
  }, [consent]);
  return null;
}
