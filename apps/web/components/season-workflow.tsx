"use client";
import { useEffect, useRef, useState } from "react";
import { validTimeZone } from "../lib/daily/agenda";
import { LocateFixed } from "lucide-react";
import { liveQuery } from "dexie";
import { v4 as uuid } from "uuid";
import type { LocalRecord, LocalStore } from "../lib/offline";
const copy = {
  en: {
    heading: "Crop season",
    unsaved:
      "Save or clear your edits before changing the season or archiving this field.",
    crop: "Crop",
    sowing: "Sowing date",
    start: "Start season",
    choose: "Choose season",
    active: "Active",
    closed: "Closed",
    stage: "Growth stage (your override)",
    saveStage: "Save growth stage",
    elapsed: "Calendar days since sowing",
    source:
      "Calculated from your sowing date. Growth timing varies; enter the stage you see in the field.",
    close: "Close season",
    closeHelp:
      "Finish or cancel follow-ups, resolve concerns and sync photos before closing. Closed history cannot be edited.",
    reflection: "Season reflection (optional)",
    yield: "Harvest yield (kg, optional)",
    location: "Field location",
    locate: "Use current location",
    locating: "Finding your location…",
    denied:
      "Location permission was denied. Enter the coordinates manually or allow access in your browser and try again.",
    unavailable:
      "Could not find your location. Try again or enter the coordinates manually.",
    review: "Check the coordinates and time zone before saving.",
    discard: "Discard location changes",
    pair: "Enter both latitude and longitude, or leave both blank.",
    place: "Location label",
    lat: "Latitude (optional)",
    lon: "Longitude (optional)",
    zone: "Time zone",
    invalidZone: "Enter a valid time zone, such as Asia/Kolkata.",
    saveLocation: "Save location",
    archive: "Archive field",
    restore: "Restore field",
    archived: "Archived field — restore it to record new work.",
    error:
      "Could not save. Check the values and try again. Nothing was discarded.",
    locationHelp:
      "Enter coordinates or use your device while in the field. Saving shares these coordinates with Open-Meteo for forecasts.",
    save: "Saved on this phone",
    closeDetails: "Finish this season",
    noSeason: "Start a season to keep this crop’s visits together.",
    cancel: "Keep season open",
    history: "Read-only season history",
    newSeason: "Start another season",
  },
  hi: {
    heading: "फसल का मौसम",
    unsaved: "मौसम बदलने या खेत संग्रहित करने से पहले बदलाव सहेजें या हटाएँ।",
    crop: "फसल",
    sowing: "बुवाई की तारीख",
    start: "मौसम शुरू करें",
    choose: "मौसम चुनें",
    active: "जारी",
    closed: "बंद",
    stage: "विकास अवस्था (आपके अनुसार)",
    saveStage: "विकास अवस्था सहेजें",
    elapsed: "बुवाई के बाद बीते दिन",
    source:
      "आपकी बुवाई की तारीख से गणना। विकास का समय बदल सकता है; खेत में दिखने वाली अवस्था दर्ज करें।",
    close: "मौसम बंद करें",
    closeHelp:
      "बंद करने से पहले काम पूरे या रद्द करें, समस्याएँ हल करें और तस्वीरें सिंक करें। बंद इतिहास बदला नहीं जा सकता।",
    reflection: "मौसम पर विचार (वैकल्पिक)",
    yield: "उपज (किग्रा, वैकल्पिक)",
    location: "खेत का स्थान",
    locate: "मौजूदा स्थान लें",
    locating: "आपका स्थान खोज रहे हैं…",
    denied:
      "स्थान की अनुमति नहीं मिली। निर्देशांक भरें या ब्राउज़र में अनुमति देकर फिर कोशिश करें।",
    unavailable: "स्थान नहीं मिला। फिर कोशिश करें या निर्देशांक भरें।",
    review: "सहेजने से पहले निर्देशांक और समय क्षेत्र जाँच लें।",
    discard: "स्थान के बदलाव हटाएँ",
    pair: "अक्षांश और देशांतर दोनों भरें या दोनों खाली छोड़ें।",
    place: "स्थान का नाम",
    lat: "अक्षांश (वैकल्पिक)",
    lon: "देशांतर (वैकल्पिक)",
    zone: "समय क्षेत्र",
    invalidZone: "सही समय क्षेत्र भरें, जैसे Asia/Kolkata।",
    saveLocation: "स्थान सहेजें",
    archive: "खेत संग्रहित करें",
    restore: "खेत वापस लाएँ",
    archived: "खेत संग्रहित है — नया काम दर्ज करने के लिए वापस लाएँ।",
    error: "सहेज नहीं सके। जानकारी जाँचकर फिर कोशिश करें। जानकारी हटाई नहीं गई।",
    locationHelp:
      "निर्देशांक भरें या खेत में अपने डिवाइस का स्थान लें। सहेजने पर मौसम के पूर्वानुमान के लिए ये निर्देशांक Open-Meteo को भेजे जाएँगे।",
    save: "इस फ़ोन पर सहेजा",
    closeDetails: "यह मौसम पूरा करें",
    noSeason: "इस फसल के दौरे एक साथ रखने के लिए मौसम शुरू करें।",
    cancel: "मौसम खुला रखें",
    history: "मौसम का इतिहास (केवल पढ़ें)",
    newSeason: "अगला मौसम शुरू करें",
  },
};
export default function SeasonWorkflow({
  store,
  fieldId,
  locale,
  onSaved,
  onDirty,
  onSeasonChange,
  hasUnsavedWork = false,
}: {
  store: LocalStore;
  fieldId: string;
  locale: "en" | "hi";
  onSaved: () => void;
  onDirty?: (dirty: boolean) => void;
  onSeasonChange?: (id: string) => void;
  hasUnsavedWork?: boolean;
}) {
  const t = copy[locale];
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 60000);
    void Promise.resolve().then(tick);
    return () => clearInterval(timer);
  }, []);
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [selected, setSelected] = useState("");
  const selectedRef = useRef("");
  const [crop, setCrop] = useState("");
  const [sowing, setSowing] = useState("");
  const [stageDraft, setStageDraft] = useState<string | null>(null);
  const [reflection, setReflection] = useState("");
  const [yieldKg, setYield] = useState("");
  const [position, setPosition] = useState<
    "locating" | "denied" | "unavailable" | "review" | ""
  >("");
  const locating = position === "locating";
  const [locationDraft, setLocationDraft] = useState<{
    place: string;
    lat: string;
    lon: string;
    zone: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [photoWaiting, setPhotoWaiting] = useState(false);
  useEffect(() => {
    const sub = liveQuery(async () => ({
      records: await store.list(),
      media: await store.pendingMedia(),
    })).subscribe(({ records: all, media }) => {
      setRecords(all.filter((r) => !r.deleted));
      const seasons = all
        .filter(
          (r) =>
            r.entity === "season" && !r.deleted && r.data.fieldId === fieldId,
        )
        .sort((a, b) => b.updatedAt - a.updatedAt);
      if (!seasons.some((r) => r.id === selectedRef.current)) {
        const id =
          seasons.find((r) => r.data.status !== "closed")?.id ??
          seasons[0]?.id ??
          "";
        selectedRef.current = id;
        setSelected(id);
      }
      const observations = new Set(
        all
          .filter(
            (r) =>
              r.entity === "observation" &&
              r.data.seasonId === selectedRef.current,
          )
          .map((r) => r.id),
      );
      setPhotoWaiting(
        media.some((m) => m.observationId && observations.has(m.observationId)),
      );
    });
    return () => sub.unsubscribe();
  }, [store, fieldId]);
  useEffect(() => {
    onSeasonChange?.(selected);
  }, [selected, onSeasonChange]);
  const field = records.find((r) => r.entity === "field" && r.id === fieldId);
  const seasons = records
    .filter((r) => r.entity === "season" && r.data.fieldId === fieldId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const season = seasons.find((r) => r.id === selected);
  const closed = season?.data.status === "closed";
  const archived = !!field?.data.archived;
  const active = seasons.some((r) => r.data.status !== "closed");
  const location = locationDraft ?? {
    place: String(field?.data.locationLabel ?? ""),
    lat: field?.data.latitude == null ? "" : String(field.data.latitude),
    lon: field?.data.longitude == null ? "" : String(field.data.longitude),
    zone: String(field?.data.timezone ?? "Asia/Kolkata"),
  };
  function locate() {
    if (busy || locating || archived) return;
    setPosition("locating");
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          setLocationDraft({
            ...location,
            lat: String(Number(coords.latitude.toFixed(5))),
            lon: String(Number(coords.longitude.toFixed(5))),
          });
          setPosition("review");
        },
        (error) => setPosition(error.code === 1 ? "denied" : "unavailable"),
        { timeout: 12000, maximumAge: 0, enableHighAccuracy: true },
      );
    } catch {
      setPosition("unavailable");
    }
  }
  const zone = location.zone.trim() || "Asia/Kolkata";
  const invalidZone = !validTimeZone(zone);
  const incomplete = !!location.lat !== !!location.lon;
  const dirty = !!(
    locating ||
    crop ||
    sowing ||
    stageDraft !== null ||
    reflection ||
    yieldKg ||
    locationDraft
  );
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const openWork = records.some(
    (r) =>
      r.data.seasonId === selected &&
      ((r.entity === "task" &&
        (!r.data.completedAt ||
          (!!r.data.recurrenceDays && r.syncState !== "synced"))) ||
        (r.entity === "concern" && r.data.status !== "resolved")),
  );
  const locked =
    archived ||
    closed ||
    busy ||
    (!!season && ["blocked", "conflict"].includes(season.syncState));
  async function save(
    entity: "field" | "season",
    id: string,
    data: Record<string, unknown>,
  ) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      await store.save(entity, id, data);
      onSaved();
      return true;
    } catch {
      setError(t.error);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  const currentStage = stageDraft ?? String(season?.data.stageOverride ?? "");
  const elapsed = season?.data.sowingDate
    ? Math.floor(
        (now - Date.parse(String(season.data.sowingDate) + "T00:00:00Z")) /
          86400000,
      )
    : null;
  return (
    <section className="panel season-workflow" aria-labelledby="season-title">
      <h2 id="season-title">{t.heading}</h2>
      {hasUnsavedWork && <p className="section-note">{t.unsaved}</p>}
      {archived && <p className="notice-banner">{t.archived}</p>}
      {seasons.length > 0 && (
        <div className="account-form">
          <label htmlFor="season-select">{t.choose}</label>
          <select
            id="season-select"
            value={selected}
            disabled={dirty || busy || hasUnsavedWork}
            onChange={(e) => {
              selectedRef.current = e.target.value;
              setSelected(e.target.value);
              setStageDraft(null);
            }}
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {String(s.data.crop)} ·{" "}
                {s.data.status === "closed" ? t.closed : t.active}
              </option>
            ))}
          </select>
        </div>
      )}
      {season && (
        <>
          <p className="section-note">
            {closed ? t.history : t.active}
            {season.data.sowingDate
              ? ` · ${String(season.data.sowingDate)}`
              : ""}
          </p>
          {elapsed !== null && (
            <p>
              {t.elapsed}: {Math.max(0, elapsed)}
            </p>
          )}
          <p className="section-note">{t.source}</p>
          <div className="account-form">
            <label htmlFor="season-stage">{t.stage}</label>
            <input
              id="season-stage"
              maxLength={100}
              value={currentStage}
              disabled={locked}
              onChange={(e) => setStageDraft(e.target.value)}
            />
            {!closed && (
              <button
                className="secondary-button"
                disabled={locked || stageDraft === null}
                onClick={() =>
                  void save("season", selected, {
                    stageOverride: currentStage.trim() || null,
                  }).then((ok) => {
                    if (ok) setStageDraft(null);
                  })
                }
              >
                {t.saveStage}
              </button>
            )}
          </div>
          {closed ? (
            <>
              <p>
                {t.reflection}: {String(season.data.reflection || "—")}
              </p>
              <p>
                {t.yield}: {String(season.data.yieldKg ?? "—")}
              </p>
            </>
          ) : (
            <details className="season-close">
              <summary>{t.closeDetails}</summary>
              <p className="section-note">{t.closeHelp}</p>
              <form
                className="account-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    locked ||
                    openWork ||
                    photoWaiting ||
                    hasUnsavedWork ||
                    stageDraft !== null
                  )
                    return;
                  void save("season", selected, {
                    status: "closed",
                    reflection: reflection.trim(),
                    ...(yieldKg ? { yieldKg: Number(yieldKg) } : {}),
                  }).then((ok) => {
                    if (ok) {
                      setReflection("");
                      setYield("");
                    }
                  });
                }}
              >
                <label htmlFor="season-reflection">{t.reflection}</label>
                <textarea
                  id="season-reflection"
                  value={reflection}
                  maxLength={2000}
                  onChange={(e) => setReflection(e.target.value)}
                  disabled={locked}
                />
                <label htmlFor="season-yield">{t.yield}</label>
                <input
                  id="season-yield"
                  type="number"
                  min={0}
                  max={99999999999}
                  step="0.001"
                  value={yieldKg}
                  onChange={(e) => setYield(e.target.value)}
                  disabled={locked}
                />
                <button
                  className="secondary-button"
                  disabled={
                    locked ||
                    openWork ||
                    photoWaiting ||
                    hasUnsavedWork ||
                    stageDraft !== null
                  }
                >
                  {t.close}
                </button>
              </form>
            </details>
          )}
        </>
      )}
      {!active && !archived && (
        <details open={!seasons.length}>
          <summary>{seasons.length ? t.newSeason : t.start}</summary>
          <p className="section-note">{t.noSeason}</p>
          <form
            className="account-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || hasUnsavedWork || !crop.trim()) return;
              const id = uuid();
              void save("season", id, {
                fieldId,
                crop: crop.trim(),
                ...(sowing ? { sowingDate: sowing } : {}),
                status: "active",
              }).then((ok) => {
                if (ok) {
                  selectedRef.current = id;
                  setSelected(id);
                  setCrop("");
                  setSowing("");
                }
              });
            }}
          >
            <label htmlFor="season-crop">{t.crop}</label>
            <input
              id="season-crop"
              value={crop}
              maxLength={100}
              required
              onChange={(e) => setCrop(e.target.value)}
            />
            <label htmlFor="season-date">{t.sowing}</label>
            <input
              id="season-date"
              type="date"
              value={sowing}
              onChange={(e) => setSowing(e.target.value)}
            />
            <button
              className="primary-button"
              disabled={busy || hasUnsavedWork || !crop.trim()}
            >
              {t.start}
            </button>
          </form>
        </details>
      )}
      <details>
        <summary>{t.location}</summary>
        <p className="section-note">{t.locationHelp}</p>
        <form
          className="account-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !locationDraft ||
              archived ||
              locating ||
              incomplete ||
              invalidZone
            )
              return;
            void save("field", fieldId, {
              locationLabel: location.place.trim(),
              latitude: location.lat ? Number(location.lat) : null,
              longitude: location.lon ? Number(location.lon) : null,
              timezone: zone,
            }).then((ok) => {
              if (ok) {
                setPosition("");
                setLocationDraft(null);
              }
            });
          }}
        >
          <button
            type="button"
            className="secondary-button"
            disabled={busy || archived || locating || !field}
            onClick={locate}
          >
            <LocateFixed size={18} aria-hidden="true" />
            {locating ? t.locating : t.locate}
          </button>
          {position && (
            <p className="section-note" role="status">
              {t[position]}
            </p>
          )}
          {(
            [
              ["place", t.place],
              ["lat", t.lat],
              ["lon", t.lon],
              ["zone", t.zone],
            ] as const
          ).map(([name, label]) => (
            <label key={name} htmlFor={"field-" + name}>
              {label}
              <input
                id={"field-" + name}
                type={name === "lat" || name === "lon" ? "number" : "text"}
                min={name === "lat" ? -90 : name === "lon" ? -180 : undefined}
                max={name === "lat" ? 90 : name === "lon" ? 180 : undefined}
                step="any"
                maxLength={name === "place" ? 160 : 100}
                aria-invalid={name === "zone" && invalidZone}
                aria-describedby={
                  name === "zone" && invalidZone ? "zone-error" : undefined
                }
                value={location[name]}
                disabled={busy || archived || locating}
                onChange={(e) => {
                  setPosition("");
                  setLocationDraft({ ...location, [name]: e.target.value });
                }}
              />
            </label>
          ))}
          {invalidZone && (
            <p id="zone-error" className="section-note">
              {t.invalidZone}
            </p>
          )}
          {incomplete && (
            <p className="section-note" role="status">
              {t.pair}
            </p>
          )}
          <button
            className="secondary-button"
            disabled={
              busy ||
              archived ||
              locating ||
              !locationDraft ||
              incomplete ||
              invalidZone
            }
          >
            {t.saveLocation}
          </button>
          {locationDraft && (
            <button
              type="button"
              className="text-button"
              disabled={busy || locating}
              onClick={() => {
                setPosition("");
                setLocationDraft(null);
              }}
            >
              {t.discard}
            </button>
          )}
        </form>
        <button
          className="secondary-button"
          style={{ marginTop: "1rem" }}
          disabled={busy || dirty || hasUnsavedWork}
          onClick={() => void save("field", fieldId, { archived: !archived })}
        >
          {archived ? t.restore : t.archive}
        </button>
      </details>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
