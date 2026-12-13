import { indentWithTab } from "@codemirror/commands";
import { indentUnit, StreamLanguage } from "@codemirror/language";
import { openSearchPanel } from "@codemirror/search";
import {
  Compartment,
  EditorState,
  type Extension,
  Prec,
  StateField,
  type StateCommand,
  type Transaction,
} from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

const pastedAbbreviation = StateField.define<{
  from: number;
  to: number;
} | null>({
  create: () => null,
  update(previous, transaction) {
    if (!transaction.isUserEvent("input.paste"))
      return transaction.docChanged || transaction.selection ? null : previous;
    if (transaction.newSelection.ranges.length !== 1) return null;
    let range: { from: number; to: number } | null = null;
    transaction.changes.iterChanges((from, _to, start, end, inserted) => {
      const line = transaction.startState.doc.lineAt(from);
      const prefix = line.text.slice(0, from - line.from);
      const value = inserted.toString();
      if (
        inserted.lines === 1 &&
        !prefix.trim() &&
        value.trim() &&
        value === value.trimEnd()
      )
        range = {
          from: start + value.length - value.trimStart().length,
          to: end,
        };
    });
    return range;
  },
});

function expandPastedAbbreviation(expand: StateCommand) {
  return (view: EditorView) => {
    const { state } = view;
    const range = state.field(pastedAbbreviation);
    if (
      !range ||
      state.readOnly ||
      !state.selection.main.empty ||
      state.selection.main.head !== range.to
    )
      return false;
    let expansion: Transaction | undefined;
    try {
      expand({
        state,
        dispatch: (transaction) => {
          expansion = transaction;
        },
      });
    } catch {
      return false;
    }
    if (!expansion) return false;
    // Emmet's explicit command can extract a suffix. Tab should leave a paste
    // alone unless the whole abbreviation expands.
    let fullPaste = true;
    expansion.changes.iterChangedRanges((from, to) => {
      fullPaste &&= from === range.from && to === range.to;
    });
    if (!fullPaste || expansion.changes.empty) return false;
    view.dispatch(expansion);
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
          ({ abbreviationTracker, EmmetKnownSyntax, expandAbbreviation }) =>
            Prec.high([
              abbreviationTracker({ syntax: EmmetKnownSyntax[emmet] }),
              pastedAbbreviation,
              keymap.of([
                {
                  key: "Tab",
                  run: expandPastedAbbreviation(expandAbbreviation),
                },
              ]),
            ]),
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
        <span>{language.name}</span>
        <span>{position}</span>
        {language.emmet && syntaxReady && (
          <span>
            <a
              href="https://docs.emmet.io/abbreviations/"
              target="_blank"
              rel="noopener"
            >
              Emmet
            </a>{" "}
            <kbd>Tab</kbd>
          </span>
        )}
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
