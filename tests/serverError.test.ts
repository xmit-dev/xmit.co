import { afterEach, expect, test } from "bun:test";
import { locale, locales } from "../src/i18n";
import { t } from "../src/locales/admin";
import { teamLabelText } from "../src/models";
import { errorMessage, LocalizedError, serverError } from "../src/serverError";

const original = locale.value;
afterEach(() => {
  locale.value = original;
});

test("plain text, JSON and IndieAuth error responses use the active language", () => {
  const translations = {
    en: "Invalid invitation code",
    fr: "Code d’invitation invalide",
    de: "Ungültiger Einladungscode",
    es: "Código de invitación no válido",
    it: "Codice di invito non valido",
  };
  const error = translations.en;
  for (const language of locales) {
    locale.value = language;
    const expected = translations[language];
    expect(serverError(error + "\n")).toBe(expected);
    expect(serverError(JSON.stringify({ error }))).toBe(expected);
    expect(
      serverError(
        JSON.stringify({
          error: "invalid_request",
          error_description: error,
        }),
      ),
    ).toBe(expected);
  }
});

test("unknown errors keep their details, even for malformed or misleading JSON", () => {
  locale.value = "es";
  for (const message of [
    "Diagnostic {code}: 450",
    "toString",
    "__proto__",
    "{bad response",
    '{"error":12}',
  ]) {
    expect(serverError(message)).toBe(message);
    expect(serverError(JSON.stringify({ error: message }))).toBe(message);
  }
});

test("cached errors change language at display time", () => {
  locale.value = "de";
  const error = new LocalizedError(() =>
    t("Could not sign in: {reason}", { reason: serverError("Forbidden") }),
  );
  expect(error.message).toBe("Anmeldung fehlgeschlagen: Zugriff verweigert");
  const network = new TypeError("Failed to fetch");
  expect(errorMessage(network)).toBe("Netzwerkanfrage fehlgeschlagen");
  locale.value = "it";
  expect(error.message).toBe("Accesso non riuscito: Accesso negato");
  expect(errorMessage(network)).toBe("Richiesta di rete non riuscita");
});

test("account labels localize defaults and preserve arbitrary names and IDs", () => {
  const defaults = {
    en: "unnamed",
    fr: "sans nom",
    de: "unbenannt",
    es: "sin nombre",
    it: "senza nome",
  };
  for (const language of locales) {
    locale.value = language;
    expect(teamLabelText("004")).toContain(defaults[language]);
    const name = "User {id} $&";
    const text = teamLabelText("004", name);
    expect(text).toContain(name);
    expect(text).toContain("004");
  }
});
