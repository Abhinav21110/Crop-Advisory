import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fieldRequest } from "@/services/fieldWorkspace";

type VisitPhoto = {
  observationId: string;
  description: string;
  createdAt: string;
  photoUrl: string;
};
export default function PhotoComparison({ fieldId }: { fieldId: string }) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const query = useQuery({
    queryKey: ["visit-photos", fieldId],
    queryFn: () =>
      fieldRequest<{ photos: VisitPhoto[] }>(
        `/api/fields/${encodeURIComponent(fieldId)}/photos`,
      ),
  });
  const photos = query.data?.photos || [];
  if (photos.length < 2) return null;
  const left =
    photos.find((photo) => photo.observationId === first) ||
    photos[photos.length - 1];
  const right =
    photos.find((photo) => photo.observationId === second) || photos[0];
  const label = (photo: VisitPhoto) =>
    `${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(photo.createdAt))} · ${photo.description}`;
  return (
    <details className="photo-comparison">
      <summary>Compare visit photos ({photos.length})</summary>
      <div className="photo-compare-grid">
        {[
          {
            id: "earlier-photo",
            name: "First visit",
            photo: left,
            set: setFirst,
          },
          {
            id: "later-photo",
            name: "Second visit",
            photo: right,
            set: setSecond,
          },
        ].map((item) => (
          <div key={item.id}>
            <label htmlFor={item.id}>
              {item.name}
              <select
                id={item.id}
                value={item.photo.observationId}
                onChange={(event) => item.set(event.target.value)}
              >
                {photos.map((photo) => (
                  <option key={photo.observationId} value={photo.observationId}>
                    {label(photo)}
                  </option>
                ))}
              </select>
            </label>
            <img
              src={item.photo.photoUrl}
              alt={item.photo.description}
              loading="lazy"
            />
          </div>
        ))}
      </div>
      <p className="form-help">
        Compare visible changes yourself. Photos are a visit record, not a
        diagnosis.
      </p>
    </details>
  );
}
