import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { h } from "preact";
import {
  isOne,
  locale,
  locales,
  resolveLocale,
  defineMessages,
} from "../src/i18n";
import { t } from "../src/locales/common";

const initial = locale.value;
afterEach(() => {
  locale.value = initial;
});

test("stored preference wins, then browser preferences in order, then English", () => {
  expect(resolveLocale("it", ["fr-CA", "de"])).toBe("it");
  expect(resolveLocale(null, ["nl", "fr-CA", "en"])).toBe("fr");
  expect(resolveLocale("unsupported", ["DE-at"])).toBe("de");
  expect(resolveLocale(null, ["es-MX"])).toBe("es");
  expect(resolveLocale("__proto__", ["xx", "constructor"])).toBe("en");
  expect(resolveLocale(null, [])).toBe("en");
});

test("every locale has the right catalog position and no-script abuse link", () => {
  const language = {
    en: "Language",
    fr: "Langue",
    de: "Sprache",
    es: "Idioma",
    it: "Lingua",
  };
  const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const noScript = index.match(/<noscript>([\s\S]+?)<\/noscript>/)![1];
  for (const code of locales) {
    locale.value = code;
    expect(t("Language")).toBe(language[code]);
    const lang = code === "en" ? "" : ` lang="${code}"`;
    expect(noScript).toContain(
      `<a${lang} href="https://xmit.dev/abuse/">${t("Report abuse")}</a>`,
    );
    expect(isOne(0)).toBe(code === "fr");
    expect(isOne(1)).toBe(true);
    expect(isOne(2)).toBe(false);
  }
});

test("named slots can move, preserving arbitrary user text and real Preact links", () => {
  const { t, rich } = defineMessages({
    "{action} {name}": [
      "{name} · {action}",
      "{name} · {action}",
      "{name} · {action}",
      "{name} · {action}",
    ],
  });
  const name = "<b>$& {action}</b>";
  const link = h("a", { href: "/admin" }, "xmit");
  locale.value = "fr";
  expect(t("{action} {name}", { action: 123, name })).toBe(name + " · 123");
  const parts = rich("{action} {name}", { action: link, name });
  expect(parts).toEqual(["", name, " · ", link, ""]);
  expect(parts[3]).toBe(link);
});
