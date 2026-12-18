import { useEffect, useState } from "react";

/** Keep an unsaved observation in this tab, isolated by the server field ID. */
export function useFieldDraft(fieldId: string) {
  const key = `cropcare:field-draft:${fieldId}`;
  const [draft, setDraft] = useState(() => {
    try {
      return sessionStorage.getItem(key)?.slice(0, 600) ?? "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    try {
      if (draft) sessionStorage.setItem(key, draft);
      else sessionStorage.removeItem(key);
    } catch {
      // Writing an observation still works when browser storage is restricted.
    }
  }, [key, draft]);

  return [draft, setDraft] as const;
}
