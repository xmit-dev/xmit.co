import { t } from "./locales/files";
import { locale } from "./i18n";
import { indentWithTab } from "@codemirror/commands";
import { indentUnit, StreamLanguage, syntaxTree } from "@codemirror/language";
import { openSearchPanel } from "@codemirror/search";
import {
  Compartment,
  EditorState,
  type Extension,
  Prec,
  StateField,
  type StateCommand,
  Transaction,
} from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  Decoration,
  EditorView,
  keymap,
  tooltips,
  ViewPlugin,
  WidgetType,
  type ViewUpdate,
} from "@codemirror/view";
import { basicSetup } from "codemirror";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

// CodeMirror looks up the English phrase and interpolates its own $ markers.
function editorMessages(path: string) {
  return [
    EditorState.phrases.of({
      Find: t("Find"),
      Replace: t("Replace"),
      next: t("next"),
      previous: t("previous"),
      all: t("all"),
      "match case": t("match case"),
      regexp: t("regexp"),
      "by word": t("by word"),
      replace: t("replace"),
      "replace all": t("replace all"),
      close: t("close"),
      "current match": t("current match"),
      "on line": t("on line"),
      "Go to line": t("Go to line"),
      go: t("go"),
      "replaced match on line $": t("replaced match on line $"),
      "replaced $ matches": t("Matches replaced: $"),
      "Selection deleted": t("Selection deleted"),
      Completions: t("Completions"),
      "Folded lines": t("Folded lines"),
      "Unfolded lines": t("Unfolded lines"),
      to: t("to"),
      "folded code": t("folded code"),
      unfold: t("unfold"),
      "Fold line": t("Fold line"),
      "Unfold line": t("Unfold line"),
      "Control character": t("Control character"),
      Diagnostics: t("Diagnostics"),
      "No diagnostics": t("No diagnostics"),
    }),
    EditorView.contentAttributes.of({
      "aria-label": t("Edit {path}", { path }),
      "aria-description": t(
        "Press Escape followed by Tab to leave the editor.",
      ),
    }),
  ];
}

interface AbbreviationRange {
  from: number;
  to: number;
}

function emmetPreview() {
  return [
    oneDark,
    EditorView.editable.of(false),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({
      "aria-label": t("Generated Emmet code"),
    }),
  ];
}

function editorTooltipSpace(view: EditorView) {
  const bounds = view.scrollDOM.getBoundingClientRect();
  const document = view.dom.ownerDocument;
  const viewport = document.defaultView?.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  return {
    left: Math.max(bounds.left, left),
    top: Math.max(bounds.top, top),
    right: Math.min(
      bounds.right,
      left + (viewport?.width ?? document.documentElement.clientWidth),
    ),
    bottom: Math.min(
      bounds.bottom,
      top + (viewport?.height ?? document.documentElement.clientHeight),
    ),
  };
}

const pastedAbbreviation = StateField.define<AbbreviationRange | null>({
  create: () => null,
  update(previous, transaction) {
    if (
      transaction.isUserEvent("input.complete") ||
      transaction.newSelection.ranges.length !== 1
    )
      return null;
    if (transaction.isUserEvent("input.paste")) {
      let pasted: AbbreviationRange | null = null;
      transaction.changes.iterChanges((from, _to, start, end, inserted) => {
        const line = transaction.startState.doc.lineAt(from);
        const prefix = line.text.slice(0, from - line.from);
        const value = inserted.toString();
        if (inserted.lines === 1 && !prefix.trim() && value.trim())
          pasted = {
            from: start + value.length - value.trimStart().length,
            to: end,
          };
      });
      if (pasted) return pasted;
    }
    if (!previous) return null;
    let withinPaste = true;
    transaction.changes.iterChangedRanges((from, to) => {
      withinPaste &&= from >= previous.from && to <= previous.to;
    });
    if (!withinPaste) return null;
    const from = transaction.changes.mapPos(previous.from, -1);
    const to = transaction.changes.mapPos(previous.to, 1);
    const selection = transaction.newSelection.main;
    return from < to &&
      transaction.newDoc.lineAt(from).to >= to &&
      selection.from >= from &&
      selection.to <= to
      ? { from, to }
      : null;
  },
});

function markupAbbreviationAtCaret(state: EditorState, shorthandOnly = false) {
  const { main, ranges } = state.selection;
  if (!main.empty || ranges.length !== 1) return;
  const line = state.doc.lineAt(main.head);
  const value = line.text.trim();
  const shorthand = hasMarkupShorthand(value);
  if (!shorthand && (shorthandOnly || !/^[a-z][a-z0-9]*$/i.test(value))) return;
  const from = line.from + line.text.length - line.text.trimStart().length;
  if (
    main.head >= from &&
    syntaxTree(state).resolveInner(from, 1).name === "Text"
  )
    return { from, to: line.to, shorthand };
}

function hasMarkupShorthand(value: string) {
  return /^(?:[.#\[(]|[a-z].*[>+*^\[{])/i.test(value);
}

function getExpansion(expand: StateCommand, state: EditorState) {
  let expansion: Transaction | undefined;
  try {
    expand({
      state,
      dispatch: (transaction) => {
        transaction.changes.iterChanges(
          (_from, _to, _start, _end, inserted) => {
            if (inserted.length) expansion = transaction;
          },
        );
      },
    });
  } catch {
    return;
  }
  return expansion;
}

function getFullExpansion(
  expand: StateCommand,
  state: EditorState,
  range: AbbreviationRange,
) {
  const value = state.sliceDoc(range.from, range.to);
  const from = range.to - value.trimStart().length;
  const to = range.from + value.trimEnd().length;
  if (from >= to) return;
  const expansion = getExpansion(
    expand,
    state.update({ selection: { anchor: to } }).state,
  );
  if (!expansion) return;
  // Emmet's explicit command can extract a suffix. Require the whole abbreviation.
  let complete = true;
  expansion.changes.iterChangedRanges((start, end) => {
    complete &&= start === from && end === to;
  });
  if (complete) return { from, to, expansion };
}

function previewAbbreviation(expand: StateCommand, enterMode: StateCommand) {
  return EditorView.updateListener.of((update) => {
    const { state, startState, view } = update;
    const wasPaste = update.transactions.some((transaction) =>
      transaction.isUserEvent("input.paste"),
    );
    const enteredLine =
      update.selectionSet &&
      !update.docChanged &&
      state.doc.lineAt(state.selection.main.head).number !==
        startState.doc.lineAt(startState.selection.main.head).number;
    const range = wasPaste
      ? state.field(pastedAbbreviation)
      : enteredLine || (update.focusChanged && view.hasFocus)
        ? markupAbbreviationAtCaret(state, true)
        : undefined;
    if (!range || state.readOnly) return;
    queueMicrotask(() => {
      if (view.state !== state || !view.dom.isConnected) return;
      const abbreviation = getFullExpansion(expand, state, range);
      if (!abbreviation) return;
      const select = state.update({
        selection: { anchor: abbreviation.from, head: abbreviation.to },
        annotations: Transaction.addToHistory.of(false),
      });
      // Seed Emmet's normal tracker and restore the caret in the same view update.
      enterMode({
        state: select.state,
        dispatch: (activate) => {
          const restore = activate.state.update({
            selection: state.selection,
            annotations: Transaction.addToHistory.of(false),
          });
          view.dispatch([select, activate, restore]);
        },
      });
    });
  });
}

function isKnownElement(
  view: EditorView,
  { from, expansion }: { from: number; expansion: Transaction },
) {
  const generated = expansion.newDoc.sliceString(
    from,
    expansion.newDoc.lineAt(from).to,
  );
  const tag = /^<([a-z][a-z0-9]*)[\s/>]/i.exec(generated)?.[1];
  return (
    !!tag &&
    !(view.dom.ownerDocument.createElement(tag) instanceof HTMLUnknownElement)
  );
}

function markupExpansionAtCaret(view: EditorView, expand: StateCommand) {
  const { state } = view;
  if (state.readOnly || !state.selection.main.empty) return;
  const pasted = state.field(pastedAbbreviation);
  const markup = pasted ? undefined : markupAbbreviationAtCaret(state);
  const range = pasted ?? markup;
  if (!range) return;
  const abbreviation = getFullExpansion(expand, state, range);
  if (
    abbreviation &&
    (!markup || markup.shorthand || isKnownElement(view, abbreviation))
  )
    return abbreviation;
}

function applyExpansion(view: EditorView, expansion: Transaction) {
  view.dispatch({
    changes: expansion.changes,
    selection: expansion.newSelection,
    effects: expansion.effects,
    scrollIntoView: expansion.scrollIntoView,
    userEvent: "input.complete",
  });
}

function touchExpansionAtCaret(
  view: EditorView,
  expand: StateCommand,
  css: boolean,
) {
  const { state } = view;
  if (
    state.readOnly ||
    !state.selection.main.empty ||
    state.selection.ranges.length !== 1
  )
    return;
  const full = markupExpansionAtCaret(view, expand);
  if (full) return full;
  const expansion = getExpansion(expand, state);
  if (!expansion) return;
  let range: AbbreviationRange | undefined;
  expansion.changes.iterChangedRanges((from, to) => {
    range = { from, to };
  });
  if (!range) return;
  const candidate = { ...range, expansion };
  if (css) return candidate;
  const node = syntaxTree(state).resolveInner(candidate.from, 1);
  if (node.name !== "Text" && node.name !== "JSXText") return;
  const value = state.sliceDoc(candidate.from, candidate.to);
  if (hasMarkupShorthand(value) || isKnownElement(view, candidate))
    return candidate;
}

class EmmetExpandWidget extends WidgetType {
  constructor(private expand: (view: EditorView) => void) {
    super();
  }

  toDOM(view: EditorView) {
    const button = view.dom.ownerDocument.createElement("button");
    button.type = "button";
    button.className = "emmet-inline-expand";
    button.textContent = t("Expand");
    button.setAttribute("aria-label", t("Expand Emmet abbreviation"));
    button.onpointerdown = (event) => event.preventDefault();
    button.onclick = () => this.expand(view);
    return button;
  }
}

function inlineEmmetAction(expand: StateCommand, css: boolean) {
  const badge = Decoration.widget({
    widget: new EmmetExpandWidget((view) => {
      const candidate = touchExpansionAtCaret(view, expand, css);
      if (!candidate) return;
      applyExpansion(view, candidate.expansion);
      view.focus();
    }),
    side: -1,
  });
  return ViewPlugin.fromClass(
    class {
      decorations = Decoration.none;

      constructor(view: EditorView) {
        this.refresh(view);
      }

      update({
        view,
        docChanged,
        selectionSet,
        focusChanged,
        state,
        startState,
      }: ViewUpdate) {
        if (
          docChanged ||
          selectionSet ||
          focusChanged ||
          state.readOnly !== startState.readOnly
        )
          this.refresh(view);
      }

      refresh(view: EditorView) {
        const touch =
          view.dom.ownerDocument.defaultView?.matchMedia(
            "(pointer: coarse)",
          ).matches;
        const candidate = touch && touchExpansionAtCaret(view, expand, css);
        this.decorations = candidate
          ? Decoration.set([badge.range(candidate.from)])
          : Decoration.none;
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

interface FileLanguage {
  name?: string;
  load?: () => Promise<Extension>;
  emmet?: "html" | "css" | "jsx" | "tsx" | "xml";
}

const javascriptLanguage =
  (options?: { typescript?: boolean; jsx?: boolean }) => () =>
    import("@codemirror/lang-javascript").then((module) =>
      module.javascript(options),
    );

function fileLanguage(path: string): FileLanguage {
  if (path === "xmit.json")
    return { name: "JSON5", load: javascriptLanguage() };
  const name = path.slice(path.lastIndexOf("/") + 1);
  const extension = name.includes(".")
    ? name.split(".").pop()?.toLowerCase()
    : "";
  switch (extension) {
    case "html":
    case "htm":
      return {
        name: "HTML",
        load: () =>
          import("@codemirror/lang-html").then((module) => module.html()),
        emmet: "html",
      };
    case "css":
      return {
        name: "CSS",
        load: () =>
          import("@codemirror/lang-css").then((module) => module.css()),
        emmet: "css",
      };
    case "js":
    case "mjs":
    case "cjs":
      return { name: "JavaScript", load: javascriptLanguage() };
    case "jsx":
      return {
        name: "JSX",
        load: javascriptLanguage({ jsx: true }),
        emmet: "jsx",
      };
    case "ts":
    case "mts":
    case "cts":
      return {
        name: "TypeScript",
        load: javascriptLanguage({ typescript: true }),
      };
    case "tsx":
      return {
        name: "TSX",
        load: javascriptLanguage({ typescript: true, jsx: true }),
        emmet: "tsx",
      };
    case "json":
    case "webmanifest":
      return {
        name: "JSON",
        load: () =>
          import("@codemirror/lang-json").then((module) => module.json()),
      };
    case "md":
    case "markdown":
      return {
        name: "Markdown",
        load: () =>
          import("@codemirror/lang-markdown").then((module) =>
            module.markdown(),
          ),
      };
    case "xml":
    case "svg":
    case "xhtml":
      return {
        name: "XML",
        load: () =>
          import("@codemirror/lang-xml").then((module) => module.xml()),
        emmet: "xml",
      };
    case "toml":
      return {
        name: "TOML",
        load: () =>
          import("@codemirror/legacy-modes/mode/toml").then(({ toml }) =>
            StreamLanguage.define(toml),
          ),
      };
    case "yaml":
    case "yml":
      return {
        name: "YAML",
        load: () =>
          import("@codemirror/lang-yaml").then((module) => module.yaml()),
      };
    default:
      return {};
  }
}

function lineEnding(original: string) {
  if (
    original.includes("\r\n") &&
    !original.replaceAll("\r\n", "").includes("\n")
  )
    return "\r\n";
  if (original.includes("\r") && !original.includes("\n")) return "\r";
  return "\n";
}

interface EditorProps {
  path: string;
  original: string;
  busy: boolean;
  allowUnchanged?: boolean;
  showActions?: boolean;
  canSave: boolean;
  onDirty?: (dirty: boolean) => void;
  onChange?: (text: string) => void;
  onSave: (text: string) => void;
}

export default function CodeEditor(props: EditorProps) {
  const {
    path,
    original,
    busy,
    allowUnchanged,
    showActions = true,
    canSave,
  } = props;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>();
  const reset = useRef<() => void>();
  const latest = useRef(props);
  latest.current = props;
  const [readOnly] = useState(() => new Compartment());
  const [syntax] = useState(() => new Compartment());
  const [translations] = useState(() => new Compartment());
  const editorLocale = useRef(locale.value);
  const support = useRef<Extension>([]);
  const language = useMemo(() => fileLanguage(path), [path]);
  const initial = useMemo(
    () => EditorState.create({ doc: original }).doc,
    [original],
  );
  const [syntaxReady, setSyntaxReady] = useState(false);
  const [syntaxFailed, setSyntaxFailed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [position, setPosition] = useState({ line: 1, column: 1 });

  function save() {
    const doc = view.current?.state.doc;
    const { busy, canSave, allowUnchanged, onSave } = latest.current;
    if (doc && !busy && canSave && (allowUnchanged || !doc.eq(initial)))
      onSave(doc.sliceString(0, doc.length, lineEnding(original)));
  }

  useLayoutEffect(() => {
    const makeState = () =>
      EditorState.create({
        doc: initial,
        extensions: [
          basicSetup,
          oneDark,
          syntax.of(support.current),
          indentUnit.of("  "),
          EditorState.tabSize.of(2),
          EditorView.lineWrapping,
          readOnly.of(EditorState.readOnly.of(latest.current.busy)),
          EditorState.transactionFilter.of((transaction) =>
            transaction.docChanged && transaction.startState.readOnly
              ? []
              : transaction,
          ),
          translations.of(editorMessages(path)),
          keymap.of([
            {
              key: "Mod-s",
              run: () => {
                save();
                return true;
              },
            },
          ]),
          Prec.low(keymap.of([indentWithTab])),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              const changed = !update.state.doc.eq(initial);
              setDirty(changed);
              latest.current.onDirty?.(changed);
              const doc = update.state.doc;
              latest.current.onChange?.(
                doc.sliceString(0, doc.length, lineEnding(original)),
              );
            }
            if (update.docChanged || update.selectionSet) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              setPosition({ line: line.number, column: head - line.from + 1 });
            }
          }),
        ],
      });
    const editor = new EditorView({
      state: makeState(),
      parent: host.current!,
    });
    let previousHeight = editor.scrollDOM.clientHeight;
    const resize =
      typeof ResizeObserver === "function" &&
      window.matchMedia("(pointer: coarse)").matches
        ? new ResizeObserver(() => {
            const height = editor.scrollDOM.clientHeight;
            if (height > 0 && height < previousHeight && editor.hasFocus) {
              editor.dispatch({
                effects: EditorView.scrollIntoView(
                  editor.state.selection.main.head,
                  {
                    y: "nearest",
                  },
                ),
              });
            }
            previousHeight = height;
          })
        : undefined;
    resize?.observe(editor.scrollDOM);
    view.current = editor;
    reset.current = () => {
      editor.setState(makeState());
      setDirty(false);
      setPosition({ line: 1, column: 1 });
      latest.current.onDirty?.(false);
      latest.current.onChange?.(original);
      editor.focus();
    };
    return () => {
      resize?.disconnect();
      editor.destroy();
      view.current = undefined;
      reset.current = undefined;
    };
  }, [path, original]);

  // Reconfigure in place so changing language preserves edits and undo history.
  useLayoutEffect(() => {
    if (editorLocale.current === locale.value) return;
    editorLocale.current = locale.value;
    view.current?.dispatch({
      effects: translations.reconfigure(editorMessages(path)),
    });
  }, [locale.value]);

  useLayoutEffect(() => {
    view.current?.dispatch({
      effects: readOnly.reconfigure(EditorState.readOnly.of(busy)),
    });
  }, [busy]);

  useEffect(() => {
    if (!language.load) return;
    let active = true;
    const emmet = language.emmet;
    const tracker = emmet
      ? import("@emmetio/codemirror6-plugin").then(
          ({
            abbreviationTracker,
            EmmetKnownSyntax,
            enterAbbreviationMode,
            expandAbbreviation,
          }) => {
            const syntax = EmmetKnownSyntax[emmet];
            return Prec.high([
              pastedAbbreviation,
              tooltips({
                position: "absolute",
                tooltipSpace: editorTooltipSpace,
              }),
              abbreviationTracker({
                syntax,
                preview: {
                  html: emmetPreview,
                  css: emmetPreview,
                  [syntax]: emmetPreview,
                },
              }),
              previewAbbreviation(expandAbbreviation, enterAbbreviationMode),
              inlineEmmetAction(expandAbbreviation, emmet === "css"),
              keymap.of([
                {
                  key: "Tab",
                  run: (view) => {
                    const candidate = markupExpansionAtCaret(
                      view,
                      expandAbbreviation,
                    );
                    if (!candidate) return false;
                    applyExpansion(view, candidate.expansion);
                    return true;
                  },
                },
              ]),
            ]);
          },
        )
      : [];
    Promise.all([language.load(), tracker]).then(
      (extensions) => {
        if (!active) return;
        support.current = extensions;
        view.current?.dispatch({ effects: syntax.reconfigure(extensions) });
        setSyntaxReady(true);
      },
      () => {
        if (active) setSyntaxFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [language]);

  return (
    <form
      class="text-editor"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div class="code-editor" ref={host} />
      <div class="code-status">
        <span>{language.name ?? t("Plain text")}</span>
        <span>{t("Ln {line}, Col {column}", position)}</span>
        {language.emmet && syntaxReady && (
          <span class="emmet-controls">
            <a
              href="https://docs.emmet.io/abbreviations/"
              target="_blank"
              rel="noopener"
            >
              Emmet
            </a>
            <kbd class="emmet-key">Tab</kbd>
          </span>
        )}
        {syntaxFailed && <span>{t("Syntax tools unavailable")}</span>}
        {dirty && <span class="code-unsaved">{t("Unsaved")}</span>}
      </div>
      {showActions && (
        <div class="editor-actions">
          <button
            type="submit"
            class="file-primary"
            disabled={busy || !canSave || (!allowUnchanged && !dirty)}
          >
            {t("Save")}
          </button>
          <button
            type="button"
            disabled={busy || !dirty}
            onClick={() => reset.current?.()}
          >
            {t("Discard changes")}
          </button>
          <button
            type="button"
            class="code-find"
            onClick={() => {
              if (view.current) openSearchPanel(view.current);
            }}
          >
            {t("Find / replace")}
          </button>
        </div>
      )}
    </form>
  );
}
