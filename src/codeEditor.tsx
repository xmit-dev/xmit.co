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
import { EditorView, keymap, showPanel } from "@codemirror/view";
import { basicSetup } from "codemirror";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

interface AbbreviationRange {
  from: number;
  to: number;
}

function emmetPreview(expand: () => void) {
  return [
    oneDark,
    EditorView.editable.of(false),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ "aria-label": "Generated Emmet code" }),
    showPanel.of((view) => {
      const document = view.dom.ownerDocument;
      const dom = document.createElement("div");
      dom.className = "emmet-preview-heading";
      const label = document.createElement("span");
      label.textContent = "Emmet preview";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "emmet-expand";
      button.textContent = "Expand";
      button.setAttribute("aria-label", "Expand Emmet preview");
      button.onpointerdown = (event) => event.preventDefault();
      button.onclick = expand;
      dom.append(label, button);
      return { dom, top: true };
    }),
  ];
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
  const shorthand = /^(?:[.#\[(]|[a-z].*[>+*^\[{])/i.test(value);
  if (!shorthand && (shorthandOnly || !/^[a-z][a-z0-9]*$/i.test(value))) return;
  const from = line.from + line.text.length - line.text.trimStart().length;
  if (
    main.head >= from &&
    syntaxTree(state).resolveInner(from, 1).name === "Text"
  )
    return { from, to: line.to, shorthand };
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

function expandAbbreviationAtCaret(expand: StateCommand) {
  return (view: EditorView) => {
    const { state } = view;
    if (state.readOnly || !state.selection.main.empty) return false;
    const pasted = state.field(pastedAbbreviation);
    const markup = pasted ? undefined : markupAbbreviationAtCaret(state);
    const range = pasted ?? markup;
    if (!range) return false;
    const abbreviation = getFullExpansion(expand, state, range);
    if (!abbreviation) return false;
    const { from, expansion } = abbreviation;
    if (markup && !markup.shorthand) {
      // Require a known element when the candidate is a single word.
      const generated = expansion.newDoc.sliceString(
        from,
        expansion.newDoc.lineAt(from).to,
      );
      const tag = /^<([a-z][a-z0-9]*)[\s/>]/i.exec(generated)?.[1];
      if (
        !tag ||
        view.dom.ownerDocument.createElement(tag) instanceof HTMLUnknownElement
      )
        return false;
    }
    view.dispatch({
      changes: expansion.changes,
      selection: expansion.newSelection,
      effects: expansion.effects,
      scrollIntoView: expansion.scrollIntoView,
      userEvent: "input.complete",
    });
    return true;
  };
}

interface FileLanguage {
  name: string;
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
      return { name: "Plain text" };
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
  const emmetCommand = useRef<(editor: EditorView) => boolean>();
  const reset = useRef<() => void>();
  const latest = useRef(props);
  latest.current = props;
  const [readOnly] = useState(() => new Compartment());
  const [syntax] = useState(() => new Compartment());
  const support = useRef<Extension>([]);
  const language = useMemo(() => fileLanguage(path), [path]);
  const initial = useMemo(
    () => EditorState.create({ doc: original }).doc,
    [original],
  );
  const [syntaxReady, setSyntaxReady] = useState(false);
  const [syntaxFailed, setSyntaxFailed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [position, setPosition] = useState("Ln 1, Col 1");
  const [emmetFeedback, setEmmetFeedback] = useState("");

  function save() {
    const doc = view.current?.state.doc;
    const { busy, canSave, allowUnchanged, onSave } = latest.current;
    if (doc && !busy && canSave && (allowUnchanged || !doc.eq(initial)))
      onSave(doc.sliceString(0, doc.length, lineEnding(original)));
  }

  function expandCurrentAbbreviation() {
    const editor = view.current;
    if (!editor || editor.state.readOnly || !emmetCommand.current) return;
    const expanded = emmetCommand.current(editor);
    setEmmetFeedback(expanded ? "" : "No Emmet abbreviation at the cursor.");
    editor.focus();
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
          EditorView.contentAttributes.of({
            "aria-label": `Edit ${path}`,
            "aria-description":
              "Press Escape followed by Tab to leave the editor.",
          }),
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
              setEmmetFeedback("");
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              setPosition(`Ln ${line.number}, Col ${head - line.from + 1}`);
            }
          }),
        ],
      });
    const editor = new EditorView({
      state: makeState(),
      parent: host.current!,
    });
    view.current = editor;
    reset.current = () => {
      editor.setState(makeState());
      setDirty(false);
      setPosition("Ln 1, Col 1");
      latest.current.onDirty?.(false);
      latest.current.onChange?.(original);
      editor.focus();
    };
    return () => {
      editor.destroy();
      view.current = undefined;
      reset.current = undefined;
    };
  }, [path, original]);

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
            const expandAtCaret = expandAbbreviationAtCaret(expandAbbreviation);
            const preview = () => emmetPreview(expandCurrentAbbreviation);
            if (active) {
              emmetCommand.current = (editor) => {
                if (expandAtCaret(editor)) return true;
                const expansion = getExpansion(
                  expandAbbreviation,
                  editor.state,
                );
                if (!expansion) return false;
                editor.dispatch(expansion);
                return true;
              };
            }
            return Prec.high([
              pastedAbbreviation,
              abbreviationTracker({
                syntax,
                preview: {
                  html: preview,
                  css: preview,
                  [syntax]: preview,
                },
              }),
              previewAbbreviation(expandAbbreviation, enterAbbreviationMode),
              keymap.of([
                {
                  key: "Tab",
                  run: expandAtCaret,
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
      emmetCommand.current = undefined;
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
        <span>{language.name}</span>
        <span>{position}</span>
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
            <button
              type="button"
              class="emmet-expand"
              aria-label="Expand Emmet abbreviation"
              disabled={busy}
              onPointerDown={(event) => event.preventDefault()}
              onClick={expandCurrentAbbreviation}
            >
              Expand
            </button>
          </span>
        )}
        {emmetFeedback && <span role="status">{emmetFeedback}</span>}
        {syntaxFailed && <span>Syntax tools unavailable</span>}
        {dirty && <span class="code-unsaved">Unsaved</span>}
      </div>
      {showActions && (
        <div class="editor-actions">
          <button
            type="submit"
            class="file-primary"
            disabled={busy || !canSave || (!allowUnchanged && !dirty)}
          >
            Save
          </button>
          <button
            type="button"
            disabled={busy || !dirty}
            onClick={() => reset.current?.()}
          >
            Discard changes
          </button>
          <button
            type="button"
            class="code-find"
            onClick={() => {
              if (view.current) openSearchPanel(view.current);
            }}
          >
            Find / replace
          </button>
        </div>
      )}
    </form>
  );
}
