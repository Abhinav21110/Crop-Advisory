"use client";
/* A local Blob preview cannot be optimized through a public image endpoint. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { v4 as uuid } from "uuid";
import { LocalStore } from "@/lib/offline";
import { prepareObservationImage } from "@/lib/media/client";

const copy = {
  en: {
    note: "What did you notice?",
    photo: "Add a photo",
    gallery: "Choose from gallery",
    camera: "Take a photo",
    remove: "Remove photo",
    save: "Save observation",
    saving: "Saving…",
    saved: "Saved on this device. Sync will retry when online.",
    required: "Add a note or photo to save this observation.",
    processing: "Preparing photo…",
    max: "Keep the note under 2,000 characters.",
    failure: "Could not save locally. Please try again.",
    selected: "Selected observation photo",
  },
  hi: {
    note: "आपने क्या देखा?",
    photo: "तस्वीर जोड़ें",
    gallery: "गैलरी से चुनें",
    camera: "तस्वीर लें",
    remove: "तस्वीर हटाएँ",
    save: "अवलोकन सहेजें",
    saving: "सहेज रहे हैं…",
    saved: "इस डिवाइस पर सहेजा गया। ऑनलाइन होने पर सिंक फिर शुरू होगा।",
    required: "अवलोकन सहेजने के लिए टिप्पणी या तस्वीर जोड़ें।",
    processing: "तस्वीर तैयार हो रही है…",
    max: "टिप्पणी 2,000 अक्षरों से कम रखें।",
    failure: "डिवाइस पर सहेजा नहीं जा सका। फिर कोशिश करें।",
    selected: "चुनी गई अवलोकन तस्वीर",
  },
};
export default function ObservationInput({
  ownerId,
  fieldId,
  seasonId,
  concernId,
  locale = "en",
  note: noteProp,
  onNoteChange,
  onDirty,
  onSaved,
}: {
  ownerId: string;
  fieldId: string;
  seasonId?: string;
  concernId?: string;
  locale?: "en" | "hi";
  note?: string;
  onNoteChange?: (note: string) => void;
  onDirty?: (dirty: boolean) => void;
  onSaved?: (id: string) => void;
}) {
  const t = copy[locale];
  const [internalNote, setInternalNote] = useState("");
  const note = noteProp ?? internalNote;
  const [image, setImage] = useState<{
    blob: Blob;
    mimeType: string;
    fileName: string;
  }>();
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  function changeNote(value: string) {
    setInternalNote(value);
    onNoteChange?.(value);
    onDirty?.(Boolean(value.trim() || image));
    setSaved(false);
  }
  async function choose(file?: File) {
    if (!file) return;
    setProcessing(true);
    setError("");
    try {
      const prepared = await prepareObservationImage(file);
      const url = URL.createObjectURL(prepared.blob);
      setPreview(url);
      setImage(prepared);
      onDirty?.(true);
      setSaved(false);
    } catch {
      setError(
        locale === "hi"
          ? "तस्वीर तैयार नहीं हुई। 25 MB से छोटी तस्वीर चुनें और फिर कोशिश करें।"
          : "Could not prepare the photo. Choose an image under 25 MB and try again.",
      );
    } finally {
      setProcessing(false);
    }
  }
  function clearImage() {
    if (preview) URL.revokeObjectURL(preview);
    setPreview("");
    setImage(undefined);
    onDirty?.(Boolean(note.trim()));
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!note.trim() && !image) {
      setError(t.required);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const id = uuid();
      await new LocalStore(ownerId).saveObservationWithPhoto({
        id,
        fieldId,
        seasonId,
        concernId,
        note,
        media: image
          ? {
              id: uuid(),
              blob: image.blob,
              mimeType: image.mimeType,
              fileName: image.fileName,
            }
          : undefined,
      });
      setInternalNote("");
      onNoteChange?.("");
      clearImage();
      setSaved(true);
      onDirty?.(false);
      onSaved?.(id);
    } catch {
      setError(t.failure);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="account-form">
      <label>
        {t.note}
        <textarea
          disabled={busy || processing}
          aria-label={t.note}
          value={note}
          maxLength={2000}
          onChange={(e) => changeNote(e.target.value)}
          rows={3}
        />
        {note.length >= 1900 && (
          <span className="section-note">{2000 - note.length} / 2,000</span>
        )}
      </label>
      <fieldset>
        <legend>{t.photo}</legend>
        <label>
          {t.gallery}
          <input
            aria-label={t.gallery}
            type="file"
            accept="image/*"
            disabled={processing || busy}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
        </label>
        <label>
          {t.camera}
          <input
            aria-label={t.camera}
            type="file"
            accept="image/*"
            capture="environment"
            disabled={processing || busy}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
        </label>
      </fieldset>
      {processing && <p role="status">{t.processing}</p>}
      {preview && (
        <>
          <img
            src={preview}
            alt={t.selected}
            className="max-h-48 rounded object-contain"
          />
          <button
            type="button"
            className="secondary-button"
            onClick={clearImage}
          >
            {t.remove}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {saved && (
        <p role="status" className="section-note">
          {t.saved}
        </p>
      )}
      <button
        type="submit"
        className="primary-button"
        disabled={busy || processing || (!note.trim() && !image)}
      >
        {busy ? t.saving : t.save}
      </button>
    </form>
  );
}
