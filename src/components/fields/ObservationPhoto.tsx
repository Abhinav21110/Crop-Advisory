import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

type PhotoInfo = { description: string; createdAt: string };
export default function ObservationPhoto({
  observationId,
}: {
  observationId: string;
  date: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [saved, setSaved] = useState<PhotoInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/observations/${observationId}/photo/info`,
        { credentials: "same-origin" },
      );
      if (response.status === 404) {
        setSaved(null);
        return;
      }
      if (!response.ok) throw new Error("Could not load photo details.");
      setSaved(await response.json());
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }, [observationId]);
  useEffect(() => {
    void load();
  }, [load]);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] || null;
    setError("");
    if (selected && selected.size > 2 * 1024 * 1024) {
      setFile(null);
      setError("Choose a photo under 2 MB.");
      event.target.value = "";
      return;
    }
    if (
      selected &&
      !["image/jpeg", "image/png", "image/webp"].includes(selected.type)
    ) {
      setFile(null);
      setError("Choose a JPEG, PNG, or WebP photo.");
      event.target.value = "";
      return;
    }
    setFile(selected);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || !description.trim()) return;
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("description", description.trim());
      const response = await fetch(`/api/observations/${observationId}/photo`, {
        method: "POST",
        body: data,
        credentials: "same-origin",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not save photo.");
      setSaved({
        description: body.description,
        createdAt: new Date().toISOString(),
      });
      setVersion((v) => v + 1);
      setFile(null);
      setDescription("");
      setFormOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["visit-photos"] });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="observation-photo">
      {loading ? (
        <p role="status">Loading photo…</p>
      ) : error && !saved ? (
        <p role="status">
          {error}{" "}
          <Button
            type="button"
            className="secondary-button"
            onClick={() => void load()}
          >
            Try again
          </Button>
        </p>
      ) : null}
      {saved && (
        <>
          <img
            src={`/api/observations/${observationId}/photo?v=${version}`}
            alt={saved.description}
            loading="lazy"
          />
          <Button
            type="button"
            className="secondary-button"
            onClick={async () => {
              setError("");
              setBusy(true);
              try {
                const response = await fetch(
                  `/api/observations/${observationId}/photo`,
                  { method: "DELETE", credentials: "same-origin" },
                );
                if (response.ok) {
                  setSaved(null);
                  await queryClient.invalidateQueries({
                    queryKey: ["visit-photos"],
                  });
                } else setError("Could not remove photo. Try again.");
              } catch {
                setError("Could not remove photo. Try again.");
              } finally {
                setBusy(false);
              }
            }}
            disabled={busy}
          >
            Remove saved photo
          </Button>
        </>
      )}
      <details
        open={formOpen}
        onToggle={(event) => setFormOpen(event.currentTarget.open)}
      >
        <summary>{saved ? "Replace visit photo" : "Add a visit photo"}</summary>
        <form onSubmit={submit}>
          <label htmlFor={`photo-${observationId}`}>
            Photo
            <input
              id={`photo-${observationId}`}
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={selectFile}
            />
          </label>
          {file && (
            <div>
              <span>{file.name}</span>
              <Button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setFile(null);
                  if (fileInput.current) fileInput.current.value = "";
                }}
              >
                Remove photo
              </Button>
            </div>
          )}
          <label htmlFor={`photo-description-${observationId}`}>
            Description
            <input
              id={`photo-description-${observationId}`}
              maxLength={160}
              required
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What should you notice?"
            />
          </label>
          <Button
            type="submit"
            className="field-button"
            disabled={!file || !description.trim() || busy}
          >
            {busy ? "Saving photo…" : "Save photo"}
          </Button>
          {error && <p role="alert">{error}</p>}
        </form>
      </details>
    </div>
  );
}
