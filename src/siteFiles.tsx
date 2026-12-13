import { previewURL } from "./preview.ts";
import { route } from "preact-router";
import { Link } from "preact-router/match";
import { lazy, Suspense } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";
import {
  downloadFile,
  FilesError,
  getDirectory,
  getFileSite,
  launchUpload,
  readText,
  saveFiles,
} from "./siteFilesApi.ts";
import {
  countReplacements,
  droppedFiles,
  filesSize,
  formatFileSize,
  stageFiles,
} from "./siteFileUploads.ts";
import { signin } from "./webauthn.tsx";
import { starterPage } from "./siteStarter";
import { isConfigPath, jsonPath, tomlPath } from "./siteConfigPaths";

const CodeEditor = lazy(() => import("./codeEditor.tsx"));
const SiteConfigEditor = lazy(() => import("./siteConfigEditor.tsx"));
const configuration = Symbol("site configuration");

type EditKind = "edit" | "create" | "starter" | "upload" | "config";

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

function isFileDrag(event: DragEvent) {
  return event.dataTransfer?.types.includes("Files") === true;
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
  const [selectedPath, setSelection] = useState<
    string | typeof configuration
  >();
  const [current, setCurrent] = useState(upload);
  const [newName, setNewName] = useState("");
  const [showNewFile, setShowNewFile] = useState(false);
  const [pendingFiles, setPendingFiles] = useState(
    () => new Map<string, File>(),
  );
  const picker = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragActive, setDragActive] = useState(false);
  const [folderRetry, setFolderRetry] = useState(0);
  const [fileRetry, setFileRetry] = useState(0);
  const [configRetry, setConfigRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [activity, setActivity] = useState("");
  const busy = activity !== "";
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
      ? filePath(directory, "index.html")
      : "");
  const configSelected = selection === configuration || isConfigPath(selection);
  const configRoot = useResource(
    configSelected ? JSON.stringify([current, configRetry]) : undefined,
    (signal) => getDirectory(id, current, "", signal),
  );
  const rootEntries = resourceResult(configRoot).data;
  const configFiles = rootEntries?.filter((entry) => !entry.directory) ?? [];
  const activeConfig = configFiles.some(({ name }) => name === jsonPath)
    ? jsonPath
    : configFiles.some(({ name }) => name === tomlPath)
      ? tomlPath
      : undefined;
  const configFormats = ([tomlPath, jsonPath] as const).filter(
    (path) =>
      !rootEntries?.some(({ name, directory }) => directory && name === path),
  );
  const selectedFile =
    selection === configuration ? activeConfig ?? configFormats[0] : selection;
  const configExists =
    configSelected && configFiles.some(({ name }) => name === selectedFile);
  const readPath = configSelected && !configExists ? "" : selectedFile;
  const text = useResource(
    readPath ? JSON.stringify([current, readPath, fileRetry]) : undefined,
    (signal) => readText(id, current, readPath!, signal),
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
    delete operations.current.create;
  }

  function openFile(path: string | typeof configuration) {
    if (path === selection || path === selectedFile || !mayNavigate()) return;
    setSelection(path);
    setDirty(false);
    setError("");
    delete operations.current.edit;
    delete operations.current.config;
  }

  async function save(
    files: ReadonlyMap<string, Blob>,
    kind: EditKind,
    createOnly = kind === "create" || kind === "starter",
  ) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setActivity(kind === "upload" ? "Uploading files…" : "Saving upload…");
    setError("");
    try {
      if (kind === "upload") {
        if (!entries) return false;
        const replacing = await countReplacements(
          id,
          current,
          directory,
          entries,
          files.keys(),
        );
        if (
          replacing > 0 &&
          !window.confirm(
            `Replace ${replacing} existing ${replacing === 1 ? "file" : "files"} in the new upload?`,
          )
        )
          return false;
      }
      const operation = (operations.current[kind] ??= crypto.randomUUID());
      const next = await saveFiles(id, current, operation, files, createOnly);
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
      setActivity("");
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
    if (!pendingFiles.size || !mayNavigate()) return;
    if (await save(pendingFiles, "upload")) setPendingFiles(new Map());
  }

  function updateQueue(files: Map<string, File>) {
    setPendingFiles(files);
    delete operations.current.upload;
    setError("");
  }

  function addPickedFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [], (file) => ({
      file,
      path: file.name,
    }));
    input.value = "";
    if (!canWrite || inFlight.current || !files.length) return;
    try {
      updateQueue(stageFiles(directory, pendingFiles, files));
      setShowNewFile(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    }
  }

  async function dropFiles(event: DragEvent) {
    if (!isFileDrag(event) || !event.dataTransfer) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current = 0;
    setDragActive(false);
    if (!canWrite || inFlight.current) return;
    inFlight.current = true;
    setActivity("Reading dropped files…");
    try {
      const files = await droppedFiles(event.dataTransfer);
      updateQueue(stageFiles(directory, pendingFiles, files));
      setShowNewFile(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      inFlight.current = false;
      setActivity("");
    }
  }

  async function launch() {
    if (
      !mayNavigate() ||
      !window.confirm(`Launch upload #${current} on the live site?`)
    )
      return;
    inFlight.current = true;
    setActivity("Launching upload…");
    setError("");
    try {
      await launchUpload(id, current);
      setLaunched(current);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      inFlight.current = false;
      setActivity("");
    }
  }

  const parts = directory ? directory.split("/") : [];
  const canWrite = entries !== undefined && !busy;
  const hasVersion = current !== "0";

  return (
    <div
      class="files-workspace"
      data-file-drag={dragActive && canWrite ? "" : undefined}
      onDragEnterCapture={(event) => {
        if (isFileDrag(event) && ++dragDepth.current === 1) setDragActive(true);
      }}
      onDragOverCapture={(event) => {
        if (!isFileDrag(event) || !event.dataTransfer) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = canWrite ? "copy" : "none";
      }}
      onDragLeaveCapture={() => {
        if (dragDepth.current > 0 && --dragDepth.current === 0)
          setDragActive(false);
      }}
      onDropCapture={dropFiles}
    >
      <div class="files-version">
        <strong>{hasVersion ? `Upload #${current}` : "Empty site"}</strong>
        <div class="version-actions">
          <Link href={`/admin/site/${id}#history`}>History</Link>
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
              🚀 Launch
            </button>
          )}
          {current !== (saved || latest) && (
            <button
              disabled={busy}
              title={`Switch to upload #${saved || latest}`}
              onClick={() => {
                if (mayNavigate()) openLatest();
              }}
            >
              Switch to latest version
            </button>
          )}
        </div>
      </div>
      <span class="files-save-status" role="status">
        {saved && `Saved upload #${saved}.`}
      </span>
      {(launched || error || activity) && (
        <div class="files-notices">
          {launched && <p role="status">Launched upload #{launched}.</p>}
          {error && (
            <p class="files-error" role="alert">
              {error}
            </p>
          )}
          {activity && <p role="status">{activity}</p>}
        </div>
      )}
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
              onClick={() => setShowNewFile(!showNewFile)}
            >
              <span aria-hidden="true">＋</span> New file
            </button>
            <button
              type="button"
              class="config-shortcut"
              disabled={busy}
              aria-pressed={configSelected}
              onClick={() => openFile(configuration)}
            >
              <span aria-hidden="true">⚙</span> Site config
            </button>
          </div>
          <button
            type="button"
            class="files-dropzone"
            disabled={!canWrite}
            onClick={() => picker.current?.click()}
            aria-label="Choose files to upload"
          >
            <span class="files-drop-icon" aria-hidden="true">
              ↑
            </span>
            <span>
              <strong>
                {dragActive && canWrite
                  ? "Drop to add files"
                  : "Drop files or folders"}
              </strong>
              <span>or choose files</span>
            </span>
          </button>
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            aria-label="Upload files"
            disabled={!canWrite}
            onChange={(event) => addPickedFiles(event.currentTarget)}
          />
          {showNewFile && (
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
          )}
          {pendingFiles.size > 0 && (
            <form class="browser-form upload-queue" onSubmit={uploadFiles}>
              <p class="upload-summary">
                <strong role="status">
                  {pendingFiles.size}{" "}
                  {pendingFiles.size === 1 ? "file" : "files"} queued
                </strong>
                <span>{formatFileSize(filesSize(pendingFiles))}</span>
              </p>
              <ul class="upload-list" aria-label="Queued files">
                {Array.from(pendingFiles.keys(), (path) => (
                  <li key={path}>
                    <code>{path}</code>
                    <button
                      type="button"
                      aria-label={`Remove ${path}`}
                      disabled={busy}
                      onClick={() => {
                        const next = new Map(pendingFiles);
                        next.delete(path);
                        updateQueue(next);
                      }}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div>
                <button class="file-primary" type="submit" disabled={!canWrite}>
                  {activity === "Uploading files…" ? "Uploading…" : "Upload"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateQueue(new Map())}
                >
                  Clear
                </button>
              </div>
            </form>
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
                        !isDirectory ? selectedFile === path : undefined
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
          {configSelected ? (
            <>
              <div class="files-editor-heading">
                <strong>Site configuration</strong>
                {configExists && selectedFile && (
                  <a
                    href={downloadFile(id, current, selectedFile)}
                    download
                    data-native
                  >
                    Download {selectedFile}
                  </a>
                )}
              </div>
              {configRoot === undefined ? (
                <p role="status">Loading configuration…</p>
              ) : "error" in configRoot ? (
                <p role="alert">
                  {configRoot.error.message}{" "}
                  <button onClick={() => setConfigRetry((value) => value + 1)}>
                    Retry
                  </button>
                </p>
              ) : !selectedFile || !isConfigPath(selectedFile) ? (
                <p role="alert">
                  The site root has folders named xmit.toml and xmit.json.
                </p>
              ) : configExists && text === undefined ? (
                <p role="status">Loading {selectedFile}…</p>
              ) : text && "error" in text ? (
                <p role="alert">
                  {text.error.message}{" "}
                  <button onClick={() => setFileRetry((value) => value + 1)}>
                    Retry
                  </button>
                </p>
              ) : text?.data === null ? (
                <p>The editor opens UTF-8 text files up to 1 MiB.</p>
              ) : (
                <>
                  {activeConfig === jsonPath && selectedFile === tomlPath && (
                    <p class="config-override">
                      This upload uses xmit.json.{" "}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openFile(jsonPath)}
                      >
                        Open xmit.json
                      </button>
                    </p>
                  )}
                  <Suspense
                    fallback={
                      <p role="status">Loading configuration editor…</p>
                    }
                  >
                    <SiteConfigEditor
                      key={JSON.stringify([current, selectedFile, fileRetry])}
                      path={selectedFile}
                      original={text?.data ?? ""}
                      exists={configExists}
                      formats={configFormats}
                      busy={busy}
                      onDirty={(value) => {
                        setDirty(value);
                        delete operations.current.config;
                      }}
                      onSave={(path, value) => {
                        void save(
                          new Map([[path, new Blob([value])]]),
                          "config",
                          !configExists,
                        );
                      }}
                    />
                  </Suspense>
                </>
              )}
            </>
          ) : !hasVersion && !selectedFile ? (
            <>
              <div class="files-editor-heading">
                <code>index.html</code>
              </div>
              <Suspense fallback={<p role="status">Loading editor…</p>}>
                <CodeEditor
                  path="index.html"
                  original={starterPage}
                  busy={busy}
                  canSave={canWrite}
                  allowUnchanged
                  onDirty={(value) => {
                    setDirty(value);
                    delete operations.current.starter;
                  }}
                  onSave={async (value) => {
                    if (
                      await save(
                        new Map([["index.html", new Blob([value])]]),
                        "starter",
                      )
                    )
                      setSelection("index.html");
                  }}
                />
              </Suspense>
            </>
          ) : selectedFile ? (
            <>
              <div class="files-editor-heading">
                <code>{selectedFile}</code>
                <a
                  href={downloadFile(id, current, selectedFile)}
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
                <Suspense fallback={<p role="status">Loading editor…</p>}>
                  <CodeEditor
                    key={text.key}
                    path={selectedFile}
                    original={text.data}
                    busy={busy}
                    canSave
                    onDirty={(value) => {
                      setDirty(value);
                      delete operations.current.edit;
                    }}
                    onSave={(value) => {
                      void save(
                        new Map([[selectedFile, new Blob([value])]]),
                        "edit",
                      );
                    }}
                  />
                </Suspense>
              )}
            </>
          ) : (
            <p class="editor-empty">Select a file to open it.</p>
          )}
        </section>
      </div>
    </div>
  );
}

export function SiteFiles({ id, upload }: { id: string; upload?: string }) {
  const [retry, setRetry] = useState(0);
  const site = useResource(JSON.stringify([id, retry]), (signal) =>
    getFileSite(id, signal),
  );
  const siteName = resourceResult(site).data?.name;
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
    <main class="site-files">
      <div class="files-page-heading">
        <Link href={`/admin/site/${id}`}>← Settings</Link>
        <h1 title={siteName || undefined}>
          {siteName ? `${siteName} · Files` : "Files"}
        </h1>
      </div>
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
  );
}
