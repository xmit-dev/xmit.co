import { JsonObjectNode, JsonParser } from "@croct/json5-parser";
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

export const routingFields: readonly ConfigField[] = [
  {
    name: "fallback",
    label: "SPA fallback",
    placeholder: "index.html",
    hint: "Serve this file for paths that don’t match an asset.",
  },
  {
    name: "404",
    label: "Custom 404 page",
    placeholder: "404.html",
    hint: "Serve this page with a 404 response when an asset and fallback are unavailable.",
  },
];

export const indieAuthFields: readonly ConfigField[] = [
  { name: "disable", label: "Enable IndieAuth", checkbox: "inverted" },
  { name: "name", label: "Display name", placeholder: "Alice" },
  {
    name: "photo",
    label: "Profile photo URL",
    placeholder: "https://example.com/photo.jpg",
  },
  { name: "email", label: "Email address", placeholder: "alice@example.com" },
];

interface RuleGroup {
  title: string;
  item: string;
  description: string;
  fields: readonly ConfigField[];
}

export const ruleGroups: Record<RuleKind, RuleGroup> = {
  headers: {
    title: "HTTP headers",
    item: "header",
    description:
      "Set or remove response headers. Later rules take precedence when they match the same header.",
    fields: [
      {
        name: "name",
        label: "Header name",
        placeholder: "Cache-Control",
        required: true,
      },
      { name: "value", label: "Value", placeholder: "public, max-age=3600" },
      {
        name: "on",
        label: "Path pattern",
        placeholder: "^/assets/",
        hint: "Optional regular expression. Leave blank to match every path.",
      },
    ],
  },
  redirects: {
    title: "Redirects",
    item: "redirect",
    description:
      "The first matching rule redirects the request and passes along its query string.",
    fields: [
      {
        name: "from",
        label: "Path pattern",
        placeholder: "^/old/(.*)$",
        hint: "A regular expression matched against the request path.",
        required: true,
      },
      {
        name: "to",
        label: "Destination",
        placeholder: "/new/$1",
        hint: "Use $1, $2, and so on for captures from the pattern.",
        required: true,
      },
      {
        name: "permanent",
        label: "Permanent redirect (301)",
        hint: "Temporary redirects use 307.",
        checkbox: true,
      },
    ],
  },
  forms: {
    title: "Form2Mail",
    item: "form",
    description:
      "Send submissions from a form’s POST endpoint to an email address.",
    fields: [
      {
        name: "from",
        label: "Form action path",
        placeholder: "/contact",
        hint: "Matches the POST path exactly.",
        required: true,
      },
      {
        name: "to",
        label: "Send to",
        placeholder: "you@example.com",
        required: true,
      },
      {
        name: "then",
        label: "Redirect after submission",
        placeholder: "/thank-you",
      },
    ],
  },
};

const ruleKinds = Object.keys(ruleGroups) as RuleKind[];

function isTable(value: unknown): value is ConfigTable {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function table(value: unknown, label: string): ConfigTable {
  if (!isTable(value)) throw new Error(`${label} must be a table.`);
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
      throw new Error(`${section}${field.name} must be a ${type}.`);
  }
}

export function readConfig(path: ConfigPath, source: string): SiteConfig {
  const parsed: unknown =
    path === tomlPath
      ? parse(source)
      : JsonParser.parse(source, JsonObjectNode).toJSON();
  const config = table(parsed, "Configuration");
  checkFields(config, routingFields);
  if (config.indieauth !== undefined)
    checkFields(
      table(config.indieauth, "indieauth"),
      indieAuthFields,
      "indieauth.",
    );
  for (const kind of ruleKinds) {
    const rules = config[kind];
    if (rules === undefined) continue;
    if (!Array.isArray(rules))
      throw new Error(`${kind} must be a list of tables.`);
    rules.forEach((rule, index) => {
      const label = `${kind}[${index + 1}]`;
      checkFields(table(rule, label), ruleGroups[kind].fields, label + ".");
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
    throw new Error(`Some values cannot be represented in ${path}.`);
  return converted;
}

export function missingRuleField(config: SiteConfig) {
  for (const kind of ruleKinds) {
    for (const [index, rule] of (config[kind] ?? []).entries()) {
      const missing = ruleGroups[kind].fields.find(
        ({ name, required }) => required && !String(rule[name] ?? "").trim(),
      );
      if (missing)
        return `${ruleGroups[kind].title} · Rule ${index + 1} needs ${missing.label.toLowerCase()}.`;
    }
  }
}
