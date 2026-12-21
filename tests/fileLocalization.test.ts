import { afterEach, expect, test } from "bun:test";
import { locale, locales } from "../src/i18n";
import { missingRuleField, readConfig, ruleGroups } from "../src/siteConfig";
import { formatFileSize, validateFilePaths } from "../src/siteFileUploads";
import { FilesError, saveFiles } from "../src/siteFilesApi";
import { starterPage } from "../src/siteStarter";
import { readSiteZip } from "../src/siteZip";
import { errorMessage } from "../src/serverError";

const original = locale.value;
afterEach(() => {
  locale.value = original;
});

test("starter pages and file sizes follow the selected language", () => {
  const greetings = {
    en: "Hello, world!",
    fr: "Bonjour tout le monde !",
    de: "Hallo Welt!",
    es: "¡Hola, mundo!",
    it: "Ciao, mondo!",
  };
  for (const language of locales) {
    locale.value = language;
    const html = starterPage();
    expect(html).toContain(`<html lang="${language}">`);
    expect(html).toContain(`<title>${greetings[language]}</title>`);
    expect(html).toContain(`<h1>${greetings[language]}</h1>`);
    const size = language === "en" ? "1.5" : "1,5";
    expect(formatFileSize(1536)).toBe(
      `${size} ${language === "fr" ? "Kio" : "KiB"}`,
    );
  }
});

test("configuration labels and validation update without changing config keys", () => {
  const config = readConfig("xmit.toml", "[[headers]]\nvalue = 'public'");
  const names = new Set<string>();
  for (const language of locales) {
    locale.value = language;
    const group = ruleGroups.value.headers;
    names.add(group.title);
    expect(group.fields[0].name).toBe("name");
    expect(missingRuleField(config)).toContain(group.fields[0].label);
    expect(missingRuleField(config)).toContain(group.title);
  }
  expect(names.size).toBe(locales.length);
  locale.value = "es";
  expect(() => readConfig("xmit.toml", "fallback = 2")).toThrow(
    "fallback debe ser una cadena de texto.",
  );
  expect(() => readConfig("xmit.toml", "[[]")).toThrow("línea 1, columna 3");
  expect(() => readConfig("xmit.json", "[[]")).toThrow("línea 1, columna 4");
});

test("retained validation errors change language and preserve filenames", async () => {
  locale.value = "en";
  const path = "straße/../{path}.txt";
  let invalidPath: unknown;
  try {
    validateFilePaths(new Map([[path, 1]]), 10);
  } catch (error) {
    invalidPath = error;
  }
  const badZip = await readSiteZip(new File(["broken"], "bad.zip")).catch(
    (error: unknown) => error,
  );
  expect(errorMessage(invalidPath)).toBe(`Invalid file path: ${path}`);
  expect(errorMessage(badZip)).toContain("The ZIP is invalid or damaged");
  locale.value = "de";
  expect(errorMessage(invalidPath)).toBe(`Ungültiger Dateipfad: ${path}`);
  expect(errorMessage(badZip)).toContain(
    "Die ZIP-Datei ist ungültig oder beschädigt",
  );
});

test("translated file service errors do not break legacy upload retries", async () => {
  const failure = new FilesError(500);
  locale.value = "fr";
  expect(failure.message).toContain("Le service de fichiers");
  locale.value = "de";
  expect(failure.message).toContain("Der Dateidienst");
  const raw = "Expected a file field";
  const legacy = new FilesError(400, raw);
  expect(legacy.message).not.toBe(raw);
  expect(legacy.rawMessage).toBe(raw);
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).endsWith("/missing")) return Response.json([]);
      attempts++;
      return attempts === 1
        ? Response.json({ error: raw }, { status: 400 })
        : Response.json({ upload: "2" });
    };
    const files = new Map([["index.html", new Blob(["hello"])]]);
    expect(await saveFiles("42", "1", "test", files, false)).toBe("2");
    expect(attempts).toBe(2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
