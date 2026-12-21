import { t } from "./locales/files";
import { computed } from "@preact/signals";
import { locale } from "./i18n";
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import CodeEditor from "./codeEditor";
import {
  type ConfigField,
  type ConfigTable,
  type RuleKind,
  type SiteConfig,
  convertConfig,
  indieAuthFields,
  missingRuleField,
  readConfig,
  routingFields,
  ruleGroups,
  writeConfig,
} from "./siteConfig";
import { type ConfigPath, jsonPath } from "./siteConfigPaths";

type Setting = string | boolean | undefined;
type Section = "routing" | RuleKind | "indieauth";
type Draft =
  | { mode: "settings"; base: string; config: SiteConfig }
  | { mode: "source"; base: string; text: string };

const sections = computed<{ id: Section; label: string }[]>(() => [
  { id: "routing", label: t("Routing") },
  { id: "headers", label: t("Headers") },
  { id: "redirects", label: t("Redirects") },
  { id: "forms", label: "Form2Mail" },
  { id: "indieauth", label: "IndieAuth" },
]);

function initialDraft(
  path: ConfigPath,
  source: string,
  exists: boolean,
): Draft {
  try {
    return {
      mode: "settings",
      base: source,
      config: exists ? readConfig(path, source) : {},
    };
  } catch {
    return { mode: "source", base: source, text: source };
  }
}

function withValue<T extends ConfigTable>(
  table: T,
  name: string,
  value: unknown,
): T {
  const next = { ...table };
  if (value === undefined) delete next[name];
  else (next as ConfigTable)[name] = value;
  return next;
}

function SettingField({
  field,
  value,
  onInput,
}: {
  field: ConfigField;
  value: unknown;
  onInput: (value: Setting) => void;
}) {
  const hint = useId();
  const inverted = field.checkbox === "inverted";
  return (
    <div class="config-field">
      <label class={field.checkbox ? "config-checkbox" : undefined}>
        {field.checkbox ? (
          <>
            <input
              type="checkbox"
              checked={inverted ? value !== true : value === true}
              aria-describedby={field.hint ? hint : undefined}
              onChange={(event) => {
                const { checked } = event.currentTarget;
                onInput((inverted ? !checked : checked) || undefined);
              }}
            />
            <span>{field.label}</span>
          </>
        ) : (
          <>
            <span>{field.label}</span>
            <input
              type="text"
              value={typeof value === "string" ? value : ""}
              placeholder={field.placeholder}
              aria-required={field.required}
              aria-describedby={field.hint ? hint : undefined}
              onInput={(event) =>
                onInput(event.currentTarget.value || undefined)
              }
              spellcheck={false}
            />
          </>
        )}
      </label>
      {field.hint && <small id={hint}>{field.hint}</small>}
    </div>
  );
}

function RuleList({
  kind,
  rules,
  onChange,
}: {
  kind: RuleKind;
  rules: ConfigTable[];
  onChange: (rules: ConfigTable[]) => void;
}) {
  const group = ruleGroups.value[kind];

  function change(index: number, name: string, value: Setting) {
    onChange(
      rules.map((rule, i) =>
        i === index ? withValue(rule, name, value) : rule,
      ),
    );
  }

  function move(index: number, by: number) {
    const ordered = [...rules];
    [ordered[index], ordered[index + by]] = [
      ordered[index + by],
      ordered[index],
    ];
    onChange(ordered);
  }

  return (
    <>
      <h2>{group.title}</h2>
      <p class="config-description">{group.description}</p>
      {rules.map((rule, index) => {
        const item = `${group.item} ${index + 1}`;
        const setHeader = rule.value !== undefined;
        return (
          <fieldset class="config-rule" key={index}>
            <legend>
              <span class="config-rule-name">{item}</span>
            </legend>
            <div class="config-rule-actions">
              <button
                type="button"
                aria-label={t("Move {item} up", { item })}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={t("Move {item} down", { item })}
                disabled={index === rules.length - 1}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={t("Remove {item}", { item })}
                onClick={() => onChange(rules.filter((_, i) => i !== index))}
              >
                {t("Remove")}
              </button>
            </div>
            <div class="config-fields">
              {group.fields.map((field) => {
                if (kind === "headers" && field.name === "value") {
                  return (
                    <div class="config-header-value" key={field.name}>
                      <label>
                        <span>{t("Action")}</span>
                        <select
                          value={setHeader ? "set" : "remove"}
                          onChange={(event) =>
                            change(
                              index,
                              "value",
                              event.currentTarget.value === "set"
                                ? ""
                                : undefined,
                            )
                          }
                        >
                          <option value="set">{t("Set header")}</option>
                          <option value="remove">{t("Remove header")}</option>
                        </select>
                      </label>
                      {setHeader && (
                        <SettingField
                          field={field}
                          value={rule.value}
                          onInput={(value) =>
                            change(index, "value", value ?? "")
                          }
                        />
                      )}
                    </div>
                  );
                }
                return (
                  <SettingField
                    key={field.name}
                    field={field}
                    value={rule[field.name]}
                    onInput={(value) => change(index, field.name, value)}
                  />
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <button
        class="config-add"
        type="button"
        onClick={() =>
          onChange([...rules, kind === "headers" ? { value: "" } : {}])
        }
      >
        <span aria-hidden="true">＋</span> {group.add}
      </button>
    </>
  );
}

export default function SiteConfigEditor({
  path,
  original,
  exists,
  formats,
  busy,
  onDirty,
  onSave,
}: {
  path: ConfigPath;
  original: string;
  exists: boolean;
  formats: ConfigPath[];
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (path: ConfigPath, source: string) => void;
}) {
  const [format, setFormat] = useState(path);
  const [failedFormat, setFailedFormat] = useState("");
  const formatError =
    failedFormat &&
    t("This draft could not be converted to {path}.", { path: failedFormat });
  const previousSource = useRef<Partial<Record<ConfigPath, string>>>({});
  const [section, setSection] = useState<Section>("routing");
  const [draft, setDraft] = useState(() =>
    initialDraft(path, original, exists),
  );
  const dirtyCallback = useRef(onDirty);
  dirtyCallback.current = onDirty;

  const preview = useMemo(() => {
    try {
      if (draft.mode === "source") {
        return { text: draft.text, config: readConfig(format, draft.text) };
      }
      const text = writeConfig(format, draft.base, draft.config);
      readConfig(format, text);
      return { text, config: draft.config };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : String(error),
        detail:
          error instanceof Error && error.cause instanceof Error
            ? error.cause.message
            : undefined,
      };
    }
  }, [draft, format, locale.value]);

  const blank = format === jsonPath ? "{\n}\n" : "";
  const text = draft.mode === "source" ? draft.text : preview.text;
  const dirty = text !== (exists ? original : blank);
  const error =
    preview.error ??
    (dirty && draft.mode === "settings"
      ? missingRuleField(draft.config)
      : undefined);
  const canSave = dirty && !error && text !== undefined;

  useLayoutEffect(() => {
    dirtyCallback.current(dirty);
  }, [text, format, dirty]);

  function update(change: (config: SiteConfig) => SiteConfig) {
    setFailedFormat("");
    setDraft((current) =>
      current.mode === "settings"
        ? { ...current, config: change(current.config) }
        : current,
    );
  }

  function changeFormat(next: ConfigPath) {
    if (
      next === format ||
      busy ||
      preview.text === undefined ||
      !preview.config
    )
      return;

    try {
      const converted = convertConfig(
        next,
        previousSource.current[next] ?? "",
        preview.config,
      );
      previousSource.current[format] = preview.text;
      setFailedFormat("");
      setFormat(next);
      setDraft(
        draft.mode === "source"
          ? { mode: "source", base: converted, text: converted }
          : { mode: "settings", base: converted, config: preview.config },
      );
    } catch {
      setFailedFormat(next);
    }
  }

  function switchView(mode: Draft["mode"]) {
    if (
      mode === draft.mode ||
      busy ||
      preview.text === undefined ||
      !preview.config
    )
      return;
    setDraft(
      mode === "source"
        ? { mode, base: preview.text, text: preview.text }
        : { mode, base: preview.text, config: preview.config },
    );
  }

  function save() {
    if (canSave && !busy) onSave(format, text);
  }

  function discard() {
    previousSource.current = {};
    setFailedFormat("");
    setFormat(path);
    setDraft(initialDraft(path, original, exists));
  }

  return (
    <div
      class="config-editor"
      onKeyDown={(event) => {
        if (
          event.defaultPrevented ||
          draft.mode === "source" ||
          (!event.metaKey && !event.ctrlKey) ||
          event.key.toLowerCase() !== "s"
        )
          return;
        event.preventDefault();
        save();
      }}
    >
      <div class="config-toolbar">
        <div
          class="config-tabs"
          role="group"
          aria-label={t("Configuration view")}
        >
          <button
            type="button"
            disabled={busy || !preview.config}
            aria-pressed={draft.mode === "settings"}
            onClick={() => switchView("settings")}
          >
            {t("Settings")}
          </button>
          <button
            type="button"
            disabled={busy || preview.text === undefined}
            aria-pressed={draft.mode === "source"}
            onClick={() => switchView("source")}
          >
            {t("Source")}
          </button>
        </div>
        {!exists && formats.length > 1 && (
          <label class="config-format">
            {t("Format")}
            <select
              value={format}
              disabled={busy || !preview.config}
              onChange={(event) => {
                changeFormat(event.currentTarget.value as ConfigPath);
                event.currentTarget.value = format;
              }}
            >
              {formats.map((path) => (
                <option key={path} value={path}>
                  {path === jsonPath ? "xmit.json (JSON5)" : path}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {draft.mode === "source" ? (
        <CodeEditor
          key={format}
          path={format}
          original={draft.base}
          busy={busy}
          canSave={canSave}
          allowUnchanged
          showActions={false}
          onChange={(text) => {
            setFailedFormat("");
            setDraft((current) =>
              current.mode === "source" ? { ...current, text } : current,
            );
          }}
          onSave={save}
        />
      ) : (
        <>
          <div
            class="config-tabs config-sections"
            role="group"
            aria-label={t("Configuration section")}
          >
            {sections.value.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={section === id}
                onClick={() => setSection(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div class="config-body">
            <fieldset class="config-group" disabled={busy} key={section}>
              {section === "routing" ? (
                <>
                  <h2>{t("Page routing")}</h2>
                  <div class="config-fields">
                    {routingFields.value.map((field) => (
                      <SettingField
                        key={field.name}
                        field={field}
                        value={draft.config[field.name]}
                        onInput={(value) =>
                          update((config) =>
                            withValue(config, field.name, value),
                          )
                        }
                      />
                    ))}
                  </div>
                </>
              ) : section === "indieauth" ? (
                <>
                  <h2>IndieAuth</h2>
                  <p class="config-description">
                    {t(
                      "Let team members sign in to IndieAuth clients using this site’s URL.",
                    )}
                  </p>
                  <div class="config-fields">
                    {indieAuthFields.value.map((field) => (
                      <SettingField
                        key={field.name}
                        field={field}
                        value={draft.config.indieauth?.[field.name]}
                        onInput={(value) =>
                          update((config) => {
                            const profile = withValue(
                              config.indieauth ?? {},
                              field.name,
                              value,
                            );
                            return withValue(
                              config,
                              "indieauth",
                              Object.keys(profile).length ? profile : undefined,
                            );
                          })
                        }
                      />
                    ))}
                  </div>
                </>
              ) : (
                <RuleList
                  kind={section}
                  rules={draft.config[section] ?? []}
                  onChange={(rules) =>
                    update((config) =>
                      withValue(
                        config,
                        section,
                        rules.length ? rules : undefined,
                      ),
                    )
                  }
                />
              )}
            </fieldset>
          </div>
        </>
      )}
      {(error || formatError) && (
        <div class="config-error files-error" role="alert">
          {error || formatError}
          {preview.detail && (
            <details>
              <summary>{t("Parser details")}</summary>
              <code lang="en">{preview.detail}</code>
            </details>
          )}
        </div>
      )}
      <div class="editor-actions">
        <button
          type="button"
          class="file-primary"
          disabled={busy || !canSave}
          onClick={save}
        >
          {t("Save")}
        </button>
        <button type="button" disabled={busy || !dirty} onClick={discard}>
          {t("Discard changes")}
        </button>
        {dirty && <span class="config-unsaved">{t("Unsaved")}</span>}
      </div>
    </div>
  );
}
