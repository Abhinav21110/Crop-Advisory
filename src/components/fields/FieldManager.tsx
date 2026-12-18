import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  fieldRequest,
  type Field,
  type Season,
} from "@/services/fieldWorkspace";

type LocationResult = {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};
type FieldDraft = {
  name: string;
  crop: string;
  location: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  manualLatitude: string;
  manualLongitude: string;
  manualTimezone: string;
  area: string;
  unit: string;
  sowingDate: string;
  stage: string;
};
const blankDraft = (): FieldDraft => ({
  name: "",
  crop: "",
  location: "",
  manualLatitude: "",
  manualLongitude: "",
  manualTimezone: "Asia/Kolkata",
  area: "",
  unit: "acres",
  sowingDate: "",
  stage: "",
});
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Try again.";

export function FieldManager({
  fields,
  seasons = [],
  initialOpen = false,
}: {
  fields: Field[];
  seasons?: Season[];
  initialOpen?: boolean;
}) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState<FieldDraft>(blankDraft);
  const [open, setOpen] = useState(initialOpen);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<LocationResult[]>([]);
  const [chosen, setChosen] = useState<LocationResult | null>(null);
  const [confirmedLocation, setConfirmedLocation] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [seasonFor, setSeasonFor] = useState<string | null>(null);
  const [seasonDrafts, setSeasonDrafts] = useState<
    Record<string, { crop: string; sowingDate: string; stage: string }>
  >({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);

  const refresh = () => client.invalidateQueries({ queryKey: ["workspace"] });
  const setValue = <K extends keyof FieldDraft>(key: K, value: FieldDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const start = (field?: Field) => {
    setEditing(field ?? null);
    setDraft(
      field
        ? {
            name: field.name,
            crop: field.crop,
            location: field.location,
            latitude: field.latitude,
            longitude: field.longitude,
            timezone: field.timezone,
            manualLatitude:
              field.latitude == null ? "" : String(field.latitude),
            manualLongitude:
              field.longitude == null ? "" : String(field.longitude),
            manualTimezone: field.timezone || "Asia/Kolkata",
            area: field.area == null ? "" : String(field.area),
            unit: field.unit || "acres",
            sowingDate: field.sowingDate || "",
            stage: field.stage || "",
          }
        : blankDraft(),
    );
    setChosen(null);
    setConfirmedLocation(false);
    setQuery("");
    setMatches([]);
    setSearchError("");
    setError("");
    setOpen(true);
  };

  async function lookup() {
    setSearching(true);
    setSearchError("");
    setMatches([]);
    setChosen(null);
    setConfirmedLocation(false);
    try {
      const result = await fieldRequest<{ results: LocationResult[] }>(
        `/api/locations?q=${encodeURIComponent(query.trim())}`,
      );
      setMatches(result.results ?? []);
      if (!result.results?.length)
        setSearchError(
          "No matching locations. Enter the location manually and confirm it below.",
        );
    } catch (cause) {
      setSearchError(message(cause));
    } finally {
      setSearching(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!confirmedLocation) {
      setError("Confirm the selected or entered location before saving.");
      return;
    }
    setBusy(true);
    const payload = {
      name: draft.name.trim(),
      crop: draft.crop.trim(),
      location: chosen
        ? [chosen.name, chosen.admin1, chosen.country]
            .filter(Boolean)
            .join(", ")
        : draft.location.trim(),
      ...(chosen
        ? {
            latitude: chosen.latitude,
            longitude: chosen.longitude,
            timezone: chosen.timezone,
          }
        : draft.manualLatitude && draft.manualLongitude
          ? {
              latitude: Number(draft.manualLatitude),
              longitude: Number(draft.manualLongitude),
              timezone: draft.manualTimezone,
            }
          : {
              latitude: null,
              longitude: null,
              timezone: draft.manualTimezone,
            }),
      ...(draft.area ? { area: Number(draft.area), unit: draft.unit } : {}),
      ...(draft.sowingDate ? { sowingDate: draft.sowingDate } : {}),
      ...(draft.stage ? { stage: draft.stage } : {}),
    };
    try {
      if (editing)
        await fieldRequest(`/api/fields/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      else
        await fieldRequest("/api/fields", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      setOpen(false);
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  async function changeArchive(field: Field, value: boolean) {
    setPendingId(field.id);
    setError("");
    try {
      await fieldRequest(`/api/fields/${field.id}`, {
        method: "PATCH",
        body: JSON.stringify({ archived: value }),
      });
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPendingId(null);
    }
  }

  async function addSeason(field: Field) {
    const data = seasonDrafts[field.id] ?? {
      crop: "",
      sowingDate: "",
      stage: "",
    };
    if (!data.crop.trim()) return;
    setPendingId(field.id);
    setError("");
    try {
      await fieldRequest(`/api/fields/${field.id}/seasons`, {
        method: "POST",
        body: JSON.stringify({
          crop: data.crop.trim(),
          ...(data.sowingDate ? { sowingDate: data.sowingDate } : {}),
          ...(data.stage ? { stage: data.stage } : {}),
        }),
      });
      setSeasonDrafts((current) => ({
        ...current,
        [field.id]: { crop: "", sowingDate: "", stage: "" },
      }));
      setSeasonFor(null);
      await refresh();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setPendingId(null);
    }
  }

  const visible = fields.filter(
    (field) => Boolean(field.archived) === archived,
  );
  return (
    <section aria-label="Manage fields" className="field-manager">
      <h2>Your fields</h2>
      <Button className="field-button" type="button" onClick={() => start()}>
        Add field
      </Button>
      <Button
        className="secondary-button"
        type="button"
        onClick={() => setArchived((value) => !value)}
      >
        {archived ? "Show active fields" : "Show archived fields"}
      </Button>
      {error && !open && <p role="alert">{error}</p>}
      <div className="field-list">
        {visible.length === 0 && (
          <p className="field-empty">
            {archived
              ? "No archived fields."
              : "No fields yet. Add a field to keep its visits and next steps together."}
          </p>
        )}
        {visible.map((field) => (
          <article className="field-card" key={field.id}>
            <h3>
              <Link to={`/?fieldId=${encodeURIComponent(field.id)}`}>
                {field.name}
              </Link>
            </h3>
            <p>
              {[field.crop, field.location, field.stage]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {field.area != null && (
              <p>
                {field.area} {field.unit || "acres"}
              </p>
            )}
            <Button type="button" onClick={() => start(field)}>
              Edit
            </Button>
            <Button
              type="button"
              disabled={pendingId === field.id}
              onClick={() => void changeArchive(field, !field.archived)}
            >
              {field.archived ? "Restore field" : "Archive field"}
            </Button>
            {!field.archived && (
              <>
                <Button
                  type="button"
                  onClick={() =>
                    setSeasonFor(seasonFor === field.id ? null : field.id)
                  }
                >
                  Start new season
                </Button>
                {seasonFor === field.id && (
                  <div className="field-editor season-editor">
                    <label>
                      Season crop
                      <input
                        value={seasonDrafts[field.id]?.crop ?? ""}
                        onChange={(event) =>
                          setSeasonDrafts((current) => ({
                            ...current,
                            [field.id]: {
                              ...(current[field.id] ?? {
                                crop: "",
                                sowingDate: "",
                                stage: "",
                              }),
                              crop: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label>
                      Sowing date
                      <input
                        type="date"
                        value={seasonDrafts[field.id]?.sowingDate ?? ""}
                        onChange={(event) =>
                          setSeasonDrafts((current) => ({
                            ...current,
                            [field.id]: {
                              ...(current[field.id] ?? {
                                crop: "",
                                sowingDate: "",
                                stage: "",
                              }),
                              sowingDate: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label>
                      Crop stage
                      <input
                        value={seasonDrafts[field.id]?.stage ?? ""}
                        onChange={(event) =>
                          setSeasonDrafts((current) => ({
                            ...current,
                            [field.id]: {
                              ...(current[field.id] ?? {
                                crop: "",
                                sowingDate: "",
                                stage: "",
                              }),
                              stage: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <Button
                      type="button"
                      disabled={pendingId === field.id}
                      onClick={() => void addSeason(field)}
                    >
                      Save season
                    </Button>
                  </div>
                )}
                {seasons
                  .filter((season) => season.fieldId === field.id)
                  .map((season) => (
                    <p key={season.id}>
                      <small>
                        {season.crop} season
                        {season.sowingDate
                          ? ` · sown ${season.sowingDate}`
                          : ""}
                        {season.stage ? ` · ${season.stage}` : ""}
                      </small>
                    </p>
                  ))}
              </>
            )}
          </article>
        ))}
      </div>
      {open && (
        <form className="field-editor" onSubmit={save}>
          <h3>{editing ? "Edit field" : "Add your field"}</h3>
          <label>
            Field name
            <input
              value={draft.name}
              onChange={(event) => setValue("name", event.target.value)}
              required
              maxLength={100}
            />
          </label>
          <label>
            Crop
            <input
              value={draft.crop}
              onChange={(event) => setValue("crop", event.target.value)}
              required
            />
          </label>
          <label>
            Find location
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Town or district"
            />
          </label>
          <Button
            type="button"
            disabled={searching || query.trim().length < 2}
            onClick={() => void lookup()}
          >
            {searching ? "Searching…" : "Search locations"}
          </Button>
          {searchError && <p role="status">{searchError}</p>}
          {matches.length > 0 && (
            <ul className="location-results">
              {matches.map((result, index) => (
                <li key={`${result.latitude},${result.longitude},${index}`}>
                  <Button
                    type="button"
                    aria-pressed={chosen === result}
                    onClick={() => {
                      setChosen(result);
                      setValue(
                        "location",
                        [result.name, result.admin1, result.country]
                          .filter(Boolean)
                          .join(", "),
                      );
                      setValue("manualLatitude", String(result.latitude));
                      setValue("manualLongitude", String(result.longitude));
                      setValue(
                        "manualTimezone",
                        result.timezone || "Asia/Kolkata",
                      );
                      setConfirmedLocation(false);
                    }}
                  >
                    {[result.name, result.admin1, result.country]
                      .filter(Boolean)
                      .join(", ")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <label>
            Location (manual fallback)
            <input
              value={draft.location}
              onChange={(event) => {
                setValue("location", event.target.value);
                setChosen(null);
                setValue("manualLatitude", "");
                setValue("manualLongitude", "");
                setConfirmedLocation(false);
              }}
              required
            />
          </label>
          <details>
            <summary>Optional coordinates and timezone</summary>
            <label>
              Latitude
              <input
                type="number"
                min="-90"
                max="90"
                step="any"
                value={draft.manualLatitude}
                onChange={(event) =>
                  setValue("manualLatitude", event.target.value)
                }
              />
            </label>
            <label>
              Longitude
              <input
                type="number"
                min="-180"
                max="180"
                step="any"
                value={draft.manualLongitude}
                onChange={(event) =>
                  setValue("manualLongitude", event.target.value)
                }
              />
            </label>
            <label>
              Timezone
              <input
                value={draft.manualTimezone}
                onChange={(event) =>
                  setValue("manualTimezone", event.target.value)
                }
                placeholder="Asia/Kolkata"
              />
            </label>
          </details>
          <label>
            <input
              type="checkbox"
              checked={confirmedLocation}
              onChange={(event) => setConfirmedLocation(event.target.checked)}
            />{" "}
            I confirm this location
          </label>
          <label>
            Area (optional)
            <input
              type="number"
              min="0"
              step="any"
              value={draft.area}
              onChange={(event) => setValue("area", event.target.value)}
            />
          </label>
          <label>
            Area unit
            <select
              value={draft.unit}
              onChange={(event) => setValue("unit", event.target.value)}
            >
              <option value="acres">Acres</option>
              <option value="hectares">Hectares</option>
            </select>
          </label>
          <label>
            Sowing date (optional)
            <input
              type="date"
              value={draft.sowingDate}
              onChange={(event) => setValue("sowingDate", event.target.value)}
            />
          </label>
          <label>
            Crop stage (optional)
            <input
              value={draft.stage}
              onChange={(event) => setValue("stage", event.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save field"}
          </Button>
          <Button type="button" disabled={busy} onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </form>
      )}
    </section>
  );
}
