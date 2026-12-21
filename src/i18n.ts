import { computed, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";

// English is the source. The other languages follow this order in each catalog.
export const languages = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  it: "Italiano",
} as const;
export type Locale = keyof typeof languages;
export const locales = Object.keys(languages) as Locale[];
const storageKey = "xmit-language";

export function resolveLocale(
  saved: string | null,
  preferred: readonly string[],
): Locale {
  for (const tag of [saved, ...preferred]) {
    const language = tag?.split("-")[0].toLowerCase();
    if (language && Object.hasOwn(languages, language))
      return language as Locale;
  }
  return "en";
}

function initialLocale() {
  if (typeof window === "undefined") return "en";
  let saved = null;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    // Embedded/private contexts can disable storage.
  }
  return resolveLocale(saved, navigator.languages ?? [navigator.language]);
}

export const locale = signal<Locale>(initialLocale());

export function setLocale(language: Locale) {
  locale.value = language;
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // The selection still applies for this session.
  }
}

const plurals = computed(() => new Intl.PluralRules(locale.value));
export function isOne(count: number) {
  return plurals.value.select(count) === "one";
}

type Translations = [fr: string, de: string, es: string, it: string];
type Slots<S> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Slots<Rest>
  : never;
type Arguments<S, V> = [Slots<S>] extends [never]
  ? []
  : [values: Record<Slots<S>, V>];

export function defineMessages<Key extends string>(
  messages: Record<Key, Translations>,
) {
  function text(key: Key) {
    const language = locale.value;
    return language === "en"
      ? key
      : messages[key][locales.indexOf(language) - 1];
  }

  function t<K extends Key>(
    key: K,
    ...args: Arguments<K, string | number>
  ): string {
    const values: Record<string, string | number> | undefined = args[0];
    const message = text(key);
    return values
      ? message.replace(/{(\w+)}/g, (_, name) => String(values[name]))
      : message;
  }

  // Keep markup and event handlers in JSX. Only the order of the slots is translated.
  function rich<K extends Key>(
    key: K,
    ...args: Arguments<K, ComponentChildren>
  ): ComponentChildren {
    const values: Record<string, ComponentChildren> | undefined = args[0];
    const message = text(key);
    return values
      ? message
          .split(/{(\w+)}/g)
          .map((part, i) => (i % 2 ? values[part] : part))
      : message;
  }

  function has(key: string): key is Key {
    return Object.hasOwn(messages, key);
  }

  return { t, rich, has };
}
