export type VisitType = "general" | "irrigation" | "leaf-concern" | "other";
export const visitLabels: Record<VisitType, string> = {
  general: "General observation",
  irrigation: "Irrigation",
  "leaf-concern": "Leaf concern",
  other: "Other farm work",
};
export type Field = {
  id: string;
  name: string;
  location: string;
  crop: string;
  stage: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  area?: number;
  unit?: string;
  sowingDate?: string;
  archived?: boolean;
  seasonId?: string;
};
export type Observation = {
  id: string;
  fieldId?: string;
  seasonId?: string;
  note: string;
  createdAt: string;
  visitType?: VisitType;
  photoUrl?: string;
  photoDescription?: string;
};
export type FollowUp = {
  id: string;
  title: string;
  dueDate: string;
  completedAt?: string | null;
  fieldId?: string;
  completionNote?: string;
  observationId?: string;
};
export type Season = {
  id: string;
  fieldId: string;
  crop: string;
  sowingDate?: string;
  stage?: string;
  startedAt?: string;
};
export type Workspace = {
  field: Field | null;
  fields: Field[];
  observations: Observation[];
  tasks: FollowUp[];
  seasons: Season[];
};
export type LocationResult = {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
};

export async function fieldRequest<T>(
  path: string,
  init?: RequestInit,
  allowNotFound = false,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  if (allowNotFound && response.status === 404) return null as T;
  const body = await response.json().catch(() => null);
  if (!body || typeof body !== "object")
    throw new Error(
      response.ok
        ? "The field service returned an unreadable response. Try again."
        : "The field service is unavailable. You can try again later.",
    );
  if (!response.ok)
    throw new Error(body.error || "Could not reach your field. Try again.");
  return body as T;
}

export function selectedFieldPath(path: string, fieldId: string) {
  return `${path}?fieldId=${encodeURIComponent(fieldId)}`;
}
