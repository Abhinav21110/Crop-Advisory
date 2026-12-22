"use client";

import { useEffect, useSyncExternalStore } from "react";

type Locale = "en" | "hi";
const storageKey = "cropcare.locale";
const changeEvent = "cropcare:locale";

function subscribe(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) update();
  };
  window.addEventListener(changeEvent, update);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, update);
    window.removeEventListener("storage", onStorage);
  };
}

function readLocale(): Locale {
  return localStorage.getItem(storageKey) === "hi" ? "hi" : "en";
}

function setLocale(locale: Locale) {
  localStorage.setItem(storageKey, locale);
  window.dispatchEvent(new Event(changeEvent));
}

export function useWorkspaceLocale() {
  const locale = useSyncExternalStore(subscribe, readLocale, (): Locale => "en");
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return [locale, setLocale] as const;
}
