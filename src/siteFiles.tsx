import { previewURL } from "./preview.ts";
import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useEffect, useRef, useState } from "preact/hooks";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import {
  downloadFile,
  FilesError,
  getDirectory,
  getFileSite,
  launchUpload,
  readText,
  saveFiles,
} from "./siteFilesApi.ts";
import { signin } from "./webauthn.tsx";

type EditKind = "edit" | "create" | "upload";

type Resource<T> = { key: string; data: T } | { key: string; error: Error };

export function resourceResult<T>(result: Resource<T> | undefined) {
  return {
    data: result && "data" in result ? result.data : undefined,
    error: result && "error" in result ? result.error : undefined,
  };
}

export function useResource<T>(
  key: string | undefined,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const [value, setValue] = useState<Resource<T>>();
  useEffect(() => {
    if (key === undefined) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setValue({ key, data });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setValue({ key, error });
      },
    );
    return () => controller.abort();
  }, [key]);
  return value && value.key === key ? value : undefined;
}

function filePath(directory: string, name: string) {
  return directory ? `${directory}/${name}` : name;
}

function TextEditor({
  path,
  original,
  busy,
  onDirty,
  onSave,
}: {
  path: string;
  original: string;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (files: ReadonlyMap<string, Blob>) => void;
}) {
  const normalized = original.replace(/\r\n?/g, "\n");
  const [value, setValue] = useState(normalized);
  const dirty = value !== normalized;
  const restoreLineEndings = (text: string) => {
    if (
      original.includes("\r\n") &&
      !original.replaceAll("\r\n", "").includes("\n")
    ) {
      return text.replaceAll("\n", "\r\n");
    }
    if (original.includes("\r") && !original.includes("\n")) {
      return text.replaceAll("\n", "\r");
    }
    return text;
  };
  return (
    <form
      class="text-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty && !busy) {
          onSave(new Map([[path, new Blob([restoreLineEndings(value)])]]));
        }
      }}
    >
      <textarea
        aria-label={`Edit ${path}`}
        value={value}
        spellcheck={false}
        disabled={busy}
        onInput={(event) => {
          const text = event.currentTarget.value;
          setValue(text);
          onDirty(text !== normalized);
        }}
      />
      <div class="editor-actions">
        <button type="submit" class="file-primary" disabled={!dirty || busy}>
          Save as upload
        </button>
        <button
          type="button"
          disabled={!dirty || busy}
          onClick={() => {
            setValue(normalized);
            onDirty(false);
          }}
        >
          Discard changes
        </button>
      </div>
    </form>
  );
}

function FileWorkspace({
  id,
  upload,
  latest,
  openLatest,
  canLaunch,
}: {
  id: string;
  upload: string;
  latest: string;
  openLatest: () => void;
  canLaunch: boolean;
}) {
  const [directory, setDirectory] = useState("");
  const [selectedPath, setSelection] = useState<string>();
  const [current, setCurrent] = useState(upload);
  const [newName, setNewName] = useState("");
  const [showNewFile, setShowNewFile] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const [firstPage, setFirstPage] = useState(
    '<!doctype html>\n<html lang="en">\n<meta charset="utf-8">\n<title>My website</title>\n<h1>Hello, world!</h1>\n</html>\n',
  );
  const [folderRetry, setFolderRetry] = useState(0);
  const [fileRetry, setFileRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [launched, setLaunched] = useState("");
  const inFlight = useRef(false);
  const operations = useRef<Partial<Record<EditKind, string>>>({});

  const folder = useResource(
    JSON.stringify([current, directory, folderRetry]),
    (signal) => getDirectory(id, current, directory, signal),
  );
  const entries = folder && "data" in folder ? folder.data : undefined;
  const selection =
    selectedPath ??
    (current !== "0" &&
    entries?.some((entry) => entry.name === "index.html" && !entry.directory)
      ? "index.html"
      : "");
  const text = useResource(
    selection ? JSON.stringify([current, selection, fileRetry]) : undefined,
    (signal) => readText(id, current, selection, signal),
  );

  useEffect(() => {
    if (!dirty && !busy) return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const guardNavigation = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.target ||
        link.hasAttribute("download")
      )
        return;
      if (new URL(link.href).origin !== window.location.origin) return;
      if (!mayNavigate()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", protect);
    document.addEventListener("click", guardNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", protect);
      document.removeEventListener("click", guardNavigation, true);
    };
  }, [dirty, busy]);

  function mayNavigate() {
    return (
      !inFlight.current &&
      (!dirty || window.confirm("Discard your file changes?"))
    );
  }

  function openDirectory(path: string) {
    if (inFlight.current) return;
    setSelection(selection);
    setDirectory(path);
    setShowNewFile(false);
    setNewName("");
    setPendingFiles([]);
    delete operations.current.create;
    delete operations.current.upload;
  }

  function openFile(path: string) {
    if (path === selection || !mayNavigate()) return;
    setSelection(path);
    setDirty(false);
    setError("");
    delete operations.current.edit;
  }

  async function save(files: ReadonlyMap<string, Blob>, kind: EditKind) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const operation = (operations.current[kind] ??= crypto.randomUUID());
      const next = await saveFiles(
        id,
        current,
        operation,
        files,
        kind === "create",
      );
      setSaved(next);
      setCurrent(next);
      setDirty(false);
      operations.current = {};
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function createFile(event: SubmitEvent) {
    event.preventDefault();
    if (!mayNavigate()) return;
    const path = filePath(directory, newName);
    if (await save(new Map([[path, new Blob([])]]), "create")) {
      setSelection(path);
      setNewName("");
      setShowNewFile(false);
    }
  }

  async function uploadFiles(event: SubmitEvent) {
    event.preventDefault();
    if (!mayNavigate()) return;
    const files = new Map(
      pendingFiles.map((file) => [filePath(directory, file.name), file]),
    );
    if (files.size !== pendingFiles.length) {
      setError("Select files with distinct names.");
      return;
    }
    const replacing = pendingFiles.filter((file) =>
      entries?.some((entry) => entry.name === file.name && !entry.directory),
    );
    if (
      replacing.length &&
      !window.confirm(
        `Replace ${replacing.length} existing ${replacing.length === 1 ? "file" : "files"} in the new upload?`,
      )
    )
      return;
    if (await save(files, "upload")) setPendingFiles([]);
  }

  async function launch() {
    if (
      !mayNavigate() ||
      !window.confirm(`Launch upload #${current} on the live site?`)
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await launchUpload(id, current);
      setLaunched(current);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const parts = directory ? directory.split("/") : [];
  const canWrite = entries !== undefined && !busy;
  const hasVersion = current !== "0";

  return (
    <>
      {saved && (
        <p role="status">
          Saved upload #{saved}.{" "}
          {!canLaunch && (
            <a href={`/admin/site/${id}#upload-${saved}`}>Manage launches</a>
          )}
        </p>
      )}
      {launched && <p role="status">Launched upload #{launched}.</p>}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
      <div class="files-workspace">
        <div class="files-version">
          <strong>{hasVersion ? `Upload #${current}` : "Empty site"}</strong>
          <div class="version-actions">
            {hasVersion && (
              <a href={previewURL(id, current)} target="_blank" rel="noopener">
                Open preview ↗
              </a>
            )}
            {canLaunch && hasVersion && (
              <button
                class="file-primary"
                onClick={launch}
                disabled={busy || current === launched}
              >
                🚀 Launch upload
              </button>
            )}
            {(upload !== latest || saved) && (
              <button
                disabled={busy}
                onClick={() => {
                  if (mayNavigate()) openLatest();
                }}
              >
                Open latest upload
              </button>
            )}
          </div>
        </div>
        <div class="files-layout">
          <section class="files-browser" aria-label="File browser">
            <nav class="files-path" aria-label="Folder path">
              {["Site root", ...parts].map((part, index) => (
                <span key={index}>
                  {index > 0 && (
                    <span class="path-divider" aria-hidden="true">
                      /
                    </span>
                  )}
                  {index === parts.length ? (
                    <strong aria-current="location">{part}</strong>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        openDirectory(parts.slice(0, index).join("/"))
                      }
                    >
                      {part}
                    </button>
                  )}
                </span>
              ))}
            </nav>
            <div class="browser-actions">
              <button
                type="button"
                disabled={!canWrite}
                aria-expanded={showNewFile}
                onClick={() => {
                  setPendingFiles([]);
                  setShowNewFile(!showNewFile);
                }}
              >
                <span aria-hidden="true">＋</span> New file
              </button>
              <button
                type="button"
                disabled={!canWrite}
                onClick={() => picker.current?.click()}
              >
                <span aria-hidden="true">↑</span> Upload files
              </button>
              <input
                hidden
                ref={picker}
                type="file"
                multiple
                aria-label="Upload files"
                disabled={!canWrite}
                onChange={(event) => {
                  const chosen = Array.from(event.currentTarget.files ?? []);
                  if (!chosen.length) return;
                  setPendingFiles(chosen);
                  setShowNewFile(false);
                  event.currentTarget.value = "";
                  delete operations.current.upload;
                }}
              />
            </div>
            {showNewFile ? (
              <form class="browser-form" onSubmit={createFile}>
                <label>
                  File name
                  <input
                    type="text"
                    autoFocus
                    required
                    placeholder="notes.txt"
                    value={newName}
                    disabled={!canWrite}
                    onInput={(event) => {
                      setNewName(event.currentTarget.value);
                      delete operations.current.create;
                    }}
                  />
                </label>
                <div>
                  <button type="submit" disabled={!canWrite}>
                    Create
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setShowNewFile(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              pendingFiles.length > 0 && (
                <form class="browser-form" onSubmit={uploadFiles}>
                  <p role="status">
                    {pendingFiles.map((file) => file.name).join(", ")}
                  </p>
                  <div>
                    <button type="submit" disabled={!canWrite}>
                      Upload
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingFiles([])}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )
            )}
            {folder === undefined ? (
              <p role="status">Loading files…</p>
            ) : "error" in folder ? (
              <p role="alert">
                {folder.error.message}{" "}
                <button onClick={() => setFolderRetry((value) => value + 1)}>
                  Retry
                </button>
              </p>
            ) : !folder.data.length ? (
              <p>This folder is empty.</p>
            ) : (
              <ul class="files-list">
                {folder.data.map(({ name, directory: isDirectory }) => {
                  const path = filePath(directory, name);
                  return (
                    <li key={name}>
                      <button
                        type="button"
                        class="file-row"
                        disabled={busy}
                        aria-description={isDirectory ? "Folder" : undefined}
                        aria-pressed={
                          !isDirectory ? selection === path : undefined
                        }
                        onClick={() =>
                          isDirectory ? openDirectory(path) : openFile(path)
                        }
                      >
                        <span
                          class={isDirectory ? "folder-icon" : "document-icon"}
                          aria-hidden="true"
                        />
                        <span class="file-name">{name}</span>
                        {isDirectory && (
                          <span class="folder-arrow" aria-hidden="true">
                            ›
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section class="files-editor" aria-label="File editor">
            {!hasVersion && !selection ? (
              <form
                class="text-editor"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (
                    await save(
                      new Map([["index.html", new Blob([firstPage])]]),
                      "create",
                    )
                  )
                    setSelection("index.html");
                }}
              >
                <div class="files-editor-heading">
                  <label for="first-page">
                    <code>index.html</code>
                  </label>
                </div>
                <textarea
                  id="first-page"
                  spellcheck={false}
                  disabled={busy}
                  value={firstPage}
                  onInput={(event) => {
                    setFirstPage(event.currentTarget.value);
                    setDirty(true);
                    delete operations.current.create;
                  }}
                />
                <div class="editor-actions">
                  <button
                    class="file-primary"
                    type="submit"
                    disabled={!canWrite}
                  >
                    Save first upload
                  </button>
                </div>
              </form>
            ) : selection ? (
              <>
                <div class="files-editor-heading">
                  <code>{selection}</code>
                  <a
                    href={downloadFile(id, current, selection)}
                    download
                    data-native
                  >
                    Download
                  </a>
                </div>
                {text === undefined ? (
                  <p role="status">Loading file…</p>
                ) : "error" in text ? (
                  <p role="alert">
                    {text.error.message}{" "}
                    <button onClick={() => setFileRetry((value) => value + 1)}>
                      Retry
                    </button>
                  </p>
                ) : text.data === null ? (
                  <p>The editor opens UTF-8 text files up to 1 MiB.</p>
                ) : (
                  <TextEditor
                    key={text.key}
                    path={selection}
                    original={text.data}
                    busy={busy}
                    onDirty={(value) => {
                      setDirty(value);
                      delete operations.current.edit;
                    }}
                    onSave={(files) => {
                      void save(files, "edit");
                    }}
                  />
                )}
              </>
            ) : (
              <p class="editor-empty">Select a file to open it.</p>
            )}
            {busy && <p role="status">Saving upload…</p>}
          </section>
        </div>
      </div>
    </>
  );
}

export function SiteFiles({ id, upload }: { id: string; upload?: string }) {
  const [retry, setRetry] = useState(0);
  const site = useResource(JSON.stringify([id, retry]), (signal) =>
    getFileSite(id, signal),
  );
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState("");

  async function signIn() {
    setSigningIn(true);
    setSignInError("");
    try {
      await signin();
      setRetry((value) => value + 1);
    } catch (error) {
      setSignInError(error instanceof Error ? error.message : String(error));
    } finally {
      setSigningIn(false);
    }
  }
  return (
    <div class="with-header">
      <Header />
      <main class="site-files">
        <div class="breadcrumb">
          <Link href={`/admin/site/${id}`}>← Site #{id}</Link>
        </div>
        <h1>
          <span class="icon">📁</span>Files
          {site && "data" in site && site.data.name && ` · ${site.data.name}`}
        </h1>
        {site === undefined ? (
          <p role="status">Loading site…</p>
        ) : "error" in site ? (
          <p role="alert">
            {site.error.message}{" "}
            {site.error instanceof FilesError && site.error.status === 401 ? (
              <button onClick={signIn} disabled={signingIn}>
                Sign in
              </button>
            ) : (
              <button onClick={() => setRetry(retry + 1)}>Retry</button>
            )}
          </p>
        ) : (
          <FileWorkspace
            key={JSON.stringify([id, upload])}
            id={id}
            upload={upload ?? site.data.latest}
            latest={site.data.latest}
            canLaunch={site.data.canLaunch === true}
            openLatest={() => {
              if (upload !== undefined) route(`/admin/site/${id}/files`);
              setRetry((value) => value + 1);
            }}
          />
        )}
        {signInError && (
          <p class="files-error" role="alert">
            {signInError}
          </p>
        )}
      </main>
      <Footer />
    </div>
  );
}
