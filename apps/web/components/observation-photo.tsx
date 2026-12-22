"use client";
/* Blob and authenticated image URLs must be rendered without the public Next image optimizer. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
import type { LocalStore } from "@/lib/offline";
import type { LocalMedia } from "@/lib/offline/types";
const words = {
  en: {
    pending: "Photo saved on this device; waiting to upload.",
    synced: "Photo synced.",
    failed: "Photo needs attention.",
    retry: "Retry upload",
    loading: "Loading photo…",
    unavailable: "Photo unavailable.",
  },
  hi: {
    pending: "तस्वीर इस डिवाइस पर सहेजी गई; अपलोड की प्रतीक्षा में।",
    synced: "तस्वीर सिंक हो गई।",
    failed: "तस्वीर पर ध्यान देना आवश्यक है।",
    retry: "अपलोड फिर करें",
    loading: "तस्वीर लोड हो रही है…",
    unavailable: "तस्वीर उपलब्ध नहीं है।",
  },
};
export default function ObservationPhoto({
  store,
  observationId,
  locale,
  onRetry,
}: {
  store: LocalStore;
  observationId: string;
  locale: "en" | "hi";
  onRetry?: () => void;
}) {
  const t = words[locale];
  const [media, setMedia] = useState<LocalMedia>();
  const [serverId, setServerId] = useState("");
  const [src, setSrc] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const subscription = liveQuery(async () => ({
      local: (await store.db.media.toArray()).find(
        (item) =>
          item.ownerId === store.ownerId &&
          item.observationId === observationId,
      ),
      records: (await store.list("mediaAsset")).filter(
        (row) => row.data.observationId === observationId,
      ),
    })).subscribe({
      next: (value) => {
        setMedia(value.local);
        setServerId(
          String(
            value.records.find((row) => row.data.status === "ready")?.id ?? "",
          ),
        );
      },
      error: () => setFailed(true),
    });
    return () => subscription.unsubscribe();
  }, [store, observationId]);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const controller = new AbortController();
    async function fetchPhoto() {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      setFailed(false);
      setSrc("");
      try {
        if (media?.blob) {
          objectUrl = URL.createObjectURL(media.blob);
          if (active) setSrc(objectUrl);
        } else {
          const id = media?.serverId || serverId;
          if (!id) return;
          const response = await fetch(`/api/media/${encodeURIComponent(id)}`, {
            cache: "no-store",
            signal: controller.signal,
            headers: { "X-CropCare-Owner": store.ownerId },
          });
          if (!response.ok) throw new Error("media_unavailable");
          const blob = await response.blob();
          if (!active) return;
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        }
      } catch {
        if (active && !controller.signal.aborted) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchPhoto();
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [media, serverId, store]);
  if (!media && !serverId) return null;
  return (
    <section
      aria-label={locale === "hi" ? "अवलोकन तस्वीर" : "Observation photo"}
      className="observation-photo"
    >
      {loading ? (
        <p role="status">{t.loading}</p>
      ) : src ? (
        <img
          src={src}
          alt={locale === "hi" ? "अवलोकन की तस्वीर" : "Observation photo"}
          className="max-h-64 rounded object-contain"
        />
      ) : (
        <p role="status">{t.unavailable}</p>
      )}
      <p role="status">
        {failed || media?.status === "blocked"
          ? t.failed
          : media?.status === "synced" || serverId
            ? t.synced
            : t.pending}
      </p>
      {media && (failed || media.status !== "synced") && (
        <button type="button" className="secondary-button" onClick={onRetry}>
          {t.retry}
        </button>
      )}
    </section>
  );
}
