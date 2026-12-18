import { useLanguage } from "../hooks/useLanguage";
import { SUPPORTED_LANGUAGES } from "../services/translationService";

/** Native selection stays usable with touch, keyboard, and assistive technology. */
export function LanguageSelector() {
  const { language, setLanguage } = useLanguage();
  return (
    <select
      aria-label="Language"
      className="studio-language-select"
      value={language}
      onChange={(event) => {
        setLanguage(event.target.value);
        localStorage.setItem("cropcare-language", event.target.value);
      }}
    >
      {SUPPORTED_LANGUAGES.map((language) => (
        <option key={language.code} value={language.code}>
          {language.nativeName}
        </option>
      ))}
    </select>
  );
}
