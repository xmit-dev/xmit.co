import { t } from "./locales/files";
import { locale } from "./i18n";

export function starterPage() {
  return `<!doctype html>
<html lang="${locale.value}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${t("Hello, world!")}</title>
  </head>
  <body>
    <h1>${t("Hello, world!")}</h1>
    <p>${t("My first site on xmit.")}</p>
  </body>
</html>
`;
}
