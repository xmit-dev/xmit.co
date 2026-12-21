import { t } from "./locales/files";
import { computed } from "@preact/signals";
import {
  JsonObjectNode,
  JsonParser,
  JsonParseError,
} from "@croct/json5-parser";
import { parse, patch } from "@decimalturn/toml-patch";

import { type ConfigPath, tomlPath } from "./siteConfigPaths";

export type ConfigTable = Record<string, unknown>;
export type RuleKind = "headers" | "redirects" | "forms";
export type SiteConfig = ConfigTable & {
  indieauth?: ConfigTable;
} & Partial<Record<RuleKind, ConfigTable[]>>;

export interface ConfigField {
  name: string;
  label: string;
  placeholder?: string;
  hint?: string;
  checkbox?: true | "inverted";
  required?: boolean;
}

export const routingFields = computed<readonly ConfigField[]>(() => [
  {
    name: "fallback",
    label: t("SPA fallback"),
    placeholder: "index.html",
    hint: t("Serve this file for paths that don’t match an asset."),
  },
  {
    name: "404",
    label: t("Custom 404 page"),
    placeholder: "404.html",
    hint: t(
      "Serve this page with a 404 response when an asset and fallback are unavailable.",
    ),
  },
]);

export const indieAuthFields = computed<readonly ConfigField[]>(() => [
  { name: "disable", label: t("Enable IndieAuth"), checkbox: "inverted" },
  { name: "name", label: t("Display name"), placeholder: "Alice" },
  {
    name: "photo",
    label: t("Profile photo URL"),
    placeholder: "https://example.com/photo.jpg",
  },
  {
    name: "email",
    label: t("Email address"),
    placeholder: "alice@example.com",
  },
]);

interface RuleGroup {
  title: string;
  item: string;
  add: string;
  description: string;
  fields: readonly ConfigField[];
}

export const ruleGroups = computed<Record<RuleKind, RuleGroup>>(() => ({
  headers: {
    title: t("HTTP headers"),
    item: t("header"),
    add: t("Add header"),
    description: t(
      "Set or remove response headers. Later rules take precedence when they match the same header.",
    ),
    fields: [
      {
        name: "name",
        label: t("Header name"),
        placeholder: "Cache-Control",
        required: true,
      },
      { name: "value", label: t("Value"), placeholder: "public, max-age=3600" },
      {
        name: "on",
        label: t("Path pattern"),
        placeholder: "^/assets/",
        hint: t(
          "Optional regular expression. Leave blank to match every path.",
        ),
      },
    ],
  },
  redirects: {
    title: t("Redirects"),
    item: t("redirect"),
    add: t("Add redirect"),
    description: t(
      "The first matching rule redirects the request and passes along its query string.",
    ),
    fields: [
      {
        name: "from",
        label: t("Path pattern"),
        placeholder: "^/old/(.*)$",
        hint: t("A regular expression matched against the request path."),
        required: true,
      },
      {
        name: "to",
        label: t("Destination"),
        placeholder: "/new/$1",
        hint: t("Use $1, $2, and so on for captures from the pattern."),
        required: true,
      },
      {
        name: "permanent",
        label: t("Permanent redirect (301)"),
        hint: t("Temporary redirects use 307."),
        checkbox: true,
      },
    ],
  },
  forms: {
    title: "Form2Mail",
    item: t("form"),
    add: t("Add form"),
    description: t(
      "Send submissions from a form’s POST endpoint to an email address.",
    ),
    fields: [
      {
        name: "from",
        label: t("Form action path"),
        placeholder: "/contact",
        hint: t("Matches the POST path exactly."),
        required: true,
      },
      {
        name: "to",
        label: t("Send to"),
        placeholder: "you@example.com",
        required: true,
      },
      {
        name: "then",
        label: t("Redirect after submission"),
        placeholder: "/thank-you",
      },
    ],
  },
}));

const ruleKinds: RuleKind[] = ["headers", "redirects", "forms"];

function isTable(value: unknown): value is ConfigTable {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function table(value: unknown, label: string): ConfigTable {
  if (!isTable(value))
    throw new Error(t("{field} must be a table.", { field: label }));
  return value;
}

function checkFields(
  config: ConfigTable,
  fields: readonly ConfigField[],
  section = "",
) {
  for (const field of fields) {
    const value = config[field.name];
    const type = field.checkbox ? "boolean" : "string";
    if (value !== undefined && typeof value !== type)
      throw new Error(
        field.checkbox
          ? t("{field} must be a boolean.", { field: section + field.name })
          : t("{field} must be a string.", { field: section + field.name }),
      );
  }
}

export function readConfig(path: ConfigPath, source: string): SiteConfig {
  let parsed: unknown;
  try {
    parsed =
      path === tomlPath
        ? parse(source)
        : JsonParser.parse(source, JsonObjectNode).toJSON();
  } catch (cause) {
    // Keep the original parser diagnostic available alongside the localized
    // summary. TOML columns are zero-based, JSON5 columns are one-based.
    const position =
      cause instanceof JsonParseError
        ? cause.location.start
        : path === tomlPath &&
            cause instanceof Error &&
            "line" in cause &&
            typeof cause.line === "number" &&
            "column" in cause &&
            typeof cause.column === "number"
          ? { line: cause.line, column: cause.column + 1 }
          : undefined;
    throw new Error(
      position
        ? t("Invalid {format} at line {line}, column {column}.", {
            format: path === tomlPath ? "TOML" : "JSON5",
            line: position.line,
            column: position.column,
          })
        : t("Check the syntax of {file}.", { file: path }),
      { cause },
    );
  }
  const config = table(parsed, t("Configuration"));
  checkFields(config, routingFields.value);
  if (config.indieauth !== undefined)
    checkFields(
      table(config.indieauth, "indieauth"),
      indieAuthFields.value,
      "indieauth.",
    );
  for (const kind of ruleKinds) {
    const rules = config[kind];
    if (rules === undefined) continue;
    if (!Array.isArray(rules))
      throw new Error(t("{field} must be a list of tables.", { field: kind }));
    rules.forEach((rule, index) => {
      const label = `${kind}[${index + 1}]`;
      checkFields(
        table(rule, label),
        ruleGroups.value[kind].fields,
        label + ".",
      );
    });
  }
  return config as SiteConfig;
}

export function writeConfig(
  path: ConfigPath,
  source: string,
  config: SiteConfig,
): string {
  if (path === tomlPath) return patch(source, config);
  const document = JsonParser.parse(source || "{\n}\n", JsonObjectNode);
  document.update(config as Parameters<JsonObjectNode["update"]>[0]);
  return document.toString();
}

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((value, index) => sameValue(value, right[index]))
    );
  }
  if (isTable(left) && isTable(right)) {
    const keys = Object.keys(left);
    return (
      keys.length === Object.keys(right).length &&
      keys.every(
        (key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]),
      )
    );
  }
  return false;
}

export function convertConfig(
  path: ConfigPath,
  source: string,
  config: SiteConfig,
): string {
  const converted = writeConfig(path, source, config);
  if (!sameValue(config, readConfig(path, converted)))
    throw new Error(
      t("Some values cannot be represented in {path}.", { path }),
    );
  return converted;
}

export function missingRuleField(config: SiteConfig) {
  for (const kind of ruleKinds) {
    for (const [index, rule] of (config[kind] ?? []).entries()) {
      const missing = ruleGroups.value[kind].fields.find(
        ({ name, required }) => required && !String(rule[name] ?? "").trim(),
      );
      if (missing)
        return t("{section} · Rule {number} requires “{field}”.", {
          section: ruleGroups.value[kind].title,
          number: index + 1,
          field: missing.label,
        });
    }
  }
}
