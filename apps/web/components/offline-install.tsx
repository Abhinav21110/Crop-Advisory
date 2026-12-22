"use client";
import { useEffect, useRef, useState } from "react";
import en from "../messages/account-en.json";
import hi from "../messages/account-hi.json";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
export default function OfflineInstall({
  locale,
  pending,
}: {
  locale: "en" | "hi";
  pending: number;
}) {
  const t = locale === "en" ? en : hi;
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const applying = useRef(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !isSecureContext) {
      void Promise.resolve().then(() => setUnavailable(true));
      return;
    }
    let live = true;
    let registration: ServiceWorkerRegistration | undefined;
    const controller = () => {
      if (live) setReady(!!navigator.serviceWorker.controller);
      if (applying.current) location.reload();
    };
    const prompt = (event: Event) => {
      event.preventDefault();
      if (live) setInstall(event as InstallEvent);
    };
    navigator.serviceWorker.addEventListener("controllerchange", controller);
    window.addEventListener("beforeinstallprompt", prompt);
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
        if (!live) return;
        setReady(!!navigator.serviceWorker.controller);
        setWaiting(reg.waiting);
        reg.onupdatefound = () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.onstatechange = () => {
            if (
              live &&
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            )
              setWaiting(reg.waiting ?? worker);
          };
        };
      })
      .catch(() => {
        if (live) setUnavailable(true);
      });
    return () => {
      live = false;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        controller,
      );
      window.removeEventListener("beforeinstallprompt", prompt);
      if (registration) registration.onupdatefound = null;
    };
  }, []);
  return (
    <section className="offline-install" aria-label={t.offlineReady}>
      <p>
        {unavailable
          ? t.offlineUnavailable
          : ready
            ? t.offlineReady
            : t.offlinePreparing}
      </p>
      {install && (
        <button
          className="secondary-button"
          onClick={() =>
            void install
              .prompt()
              .then(() => install.userChoice)
              .then(() => setInstall(null))
          }
        >
          {t.installApp}
        </button>
      )}
      {waiting && (
        <div className="update-notice" role="status">
          <strong>{t.updateReady}</strong>
          <p>{t.updateHelp}</p>
          <button
            className="secondary-button"
            disabled={pending > 0}
            onClick={() => {
              applying.current = true;
              waiting.postMessage({ type: "APPLY_UPDATE" });
            }}
          >
            {t.applyUpdate}
          </button>
        </div>
      )}
    </section>
  );
}
