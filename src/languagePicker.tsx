import { languages, locale, locales, setLocale, type Locale } from "./i18n";
import { t } from "./locales/common";

export function LanguagePicker() {
  return (
    <select
      class="language-picker"
      aria-label={t("Language")}
      value={locale.value}
      onChange={(event) => setLocale(event.currentTarget.value as Locale)}
    >
      {locales.map((code) => (
        <option key={code} value={code} lang={code}>
          {languages[code]}
        </option>
      ))}
    </select>
  );
}
