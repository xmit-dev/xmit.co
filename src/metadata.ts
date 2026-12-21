import { effect } from "@preact/signals";
import { locale } from "./i18n";
import { t } from "./locales/common";

const regions = {
  en: "en_US",
  fr: "fr_FR",
  de: "de_DE",
  es: "es_ES",
  it: "it_IT",
};

function setMeta(selector: string, value: string) {
  for (const meta of document.querySelectorAll<HTMLMetaElement>(selector))
    meta.content = value;
}

// index.html also carries an English fallback for crawlers without JavaScript.
export function localizeDocument() {
  return effect(() => {
    document.documentElement.lang = locale.value;
    document.title = t("xmit — launch fast");
    setMeta('meta[property="og:title"]', document.title);
    setMeta('meta[property="og:locale"]', regions[locale.value]);
    setMeta(
      'meta[name="description"], meta[property="og:description"]',
      t("xmit.co hosts your static websites. Launch fast."),
    );
    setMeta(
      'meta[property="og:image:alt"], meta[name="twitter:image:alt"]',
      t(
        "xmit’s smiling satellite with yellow eyes and two solar panels among the stars.",
      ),
    );
  });
}
