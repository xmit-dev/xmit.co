import { LinkLabel } from "./linkLabel";
import { errorMessage, useErrorMessage } from "./serverError";
import { t } from "./locales/files";
import { isOne } from "./i18n";
import { LanguagePicker } from "./languagePicker";
import { previewURL } from "./preview.ts";
import { route } from "preact-router";
import { Link } from "preact-router/match";
import { lazy, Suspense } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { LaunchConfirmation } from "./launchConfirmation";
import { resourceResult, useResource } from "./resource";
import { SiteHistory } from "./siteHistory";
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
const compactWorkspace = "(max-width: 60rem)";

type EditKind = "edit" | "create" | "starter" | "upload" | "config";

export { resourceResult, useResource } from "./resource";

function filePath(directory: string, name: string) {
  return directory ? `${directory}/${name}` : name;
}

function isFileDrag(event: DragEvent) {
  return event.dataTransfer?.types.includes("Files") === true;
}

function FilesHeading({
  id,
  siteName,
  upload,
}: {
  id: string;
  siteName?: string;
  upload?: string;
}) {
  return (
    <div class="files-page-heading">
      <Link href={`/admin/site/${id}`}>
        <LinkLabel before="←">{t("Settings")}</LinkLabel>
      </Link>
      <h1 title={siteName}>
        {siteName ? t("{site} · Files", { site: siteName }) : t("Files")}
      </h1>
      {upload !== undefined && (
        <span class="files-current-upload">
          {upload === "0" ? t("Empty site") : t("Upload #{upload}", { upload })}
        </span>
      )}
      <LanguagePicker />
    </div>
  );
}

function useEditorViewport() {
  const workspace = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = workspace.current;
    const viewport = window.visualViewport;
    if (!element || !window.matchMedia("(pointer: coarse)").matches) return;

    const viewportMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="viewport"]',
    );
    const previousViewport = viewportMeta?.content;
    if (viewportMeta && previousViewport) {
      viewportMeta.content = `${previousViewport}, maximum-scale=1`;
    }
    const restoreScale = () => {
      if (viewportMeta && previousViewport)
        viewportMeta.content = previousViewport;
    };
    if (!viewport || !("adoptedStyleSheets" in document)) return restoreScale;

    const sheet = new CSSStyleSheet();
    sheet.replaceSync(".site-files {}");
    const { style } = sheet.cssRules[0] as CSSStyleRule;
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    let frame = 0;

    function update() {
      frame = 0;
      if (!viewport || !element || viewport.height <= 0) return;
      const keyboardOpen =
        viewport.height * viewport.scale <
        document.documentElement.clientHeight * 0.85;
      // Safari can retain a visual offset briefly after dismissing the keyboard.
      const top = keyboardOpen ? Math.max(0, viewport.offsetTop) : 0;
      style.setProperty("--editor-viewport-top", `${top}px`);
      style.setProperty(
        "--editor-viewport-bottom",
        `${top + viewport.height}px`,
      );
      element.toggleAttribute("data-keyboard-open", keyboardOpen);
      element.toggleAttribute(
        "data-short-keyboard",
        keyboardOpen && viewport.height < 350,
      );
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      viewport.removeEventListener("resize", schedule);
      viewport.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      element.removeAttribute("data-keyboard-open");
      element.removeAttribute("data-short-keyboard");
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (entry) => entry !== sheet,
      );
      restoreScale();
    };
  }, []);

  return workspace;
}

function FileWorkspace({
  id,
  siteName,
  upload,
  latest,
  canLaunch,
}: {
  id: string;
  siteName: string;
  upload?: string;
  latest: string;
  canLaunch: boolean;
}) {
  const [directory, setDirectory] = useState("");
  const [selectedPath, setSelection] = useState<
    string | typeof configuration
  >();
  const [latestUpload, setLatestUpload] = useState(latest);
  const [openedUpload, setOpenedUpload] = useState(latest);
  const current = upload ?? openedUpload;
  const previousUpload = useRef(upload);
  const [compact, setCompact] = useState(
    () => window.matchMedia(compactWorkspace).matches,
  );
  const [desktopFilesOpen, setDesktopFilesOpen] = useState(true);
  const [mobileFilesOpen, setMobileFilesOpen] = useState<boolean>();
  const filesToggle = useRef<HTMLButtonElement>(null);
  const filesClose = useRef<HTMLButtonElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyToggle = useRef<HTMLButtonElement>(null);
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
  const hasDraft = dirty || pendingFiles.size > 0 || (showNewFile && !!newName);
  // A language change may refresh the initial example, never a user's edits.
  const starter = useRef("");
  if (!dirty && current === "0") starter.current = starterPage();
  const activities = {
    latest: t("Opening latest upload…"),
    upload: t("Uploading files…"),
    save: t("Saving upload…"),
    drop: t("Reading dropped files…"),
    launch: t("Launching upload…"),
  };
  const [activity, setActivity] = useState<keyof typeof activities | "">("");
  const busy = activity !== "";
  const [error, setError] = useErrorMessage();
  const [saved, setSaved] = useState("");
  const [launched, setLaunched] = useState("");
  const inFlight = useRef(false);
  const operations = useRef<Partial<Record<EditKind, string>>>({});

  // Keep the draft based on its original upload. While pinned or editing,
  // only the Latest button follows changes from other publishers.
  useLayoutEffect(() => setLatestUpload(latest), [latest]);
  useLayoutEffect(() => {
    if (upload !== undefined || busy || hasDraft || current === latestUpload)
      return;
    setOpenedUpload(latestUpload);
    operations.current = {};
    if (latestUpload === "0") {
      setDirectory("");
      setSelection(undefined);
    }
  }, [upload, busy, hasDraft, current, latestUpload]);

  useEffect(() => {
    const media = window.matchMedia(compactWorkspace);
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    if (previousUpload.current === upload) return;
    previousUpload.current = upload;
    resetWorkspace();
  }, [upload, compact, historyOpen]);

  function resetWorkspace() {
    setDirectory("");
    setSelection(undefined);
    setMobileFilesOpen(undefined);
    if (compact && historyOpen) closeHistory();
    setShowNewFile(false);
    setNewName("");
    setPendingFiles(new Map());
    setError("");
    setDirty(false);
    operations.current = {};
  }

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
  const filesOpen = compact
    ? !historyOpen &&
      (mobileFilesOpen ??
        (current !== "0" && folder !== undefined && !selection))
    : desktopFilesOpen;

  useLayoutEffect(() => {
    if (filesOpen && document.activeElement === filesToggle.current)
      filesClose.current?.focus();
  }, [filesOpen]);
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
    if (!hasDraft && !busy) return;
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
      if (!mayNavigate(hasDraft)) {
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
  }, [hasDraft, busy]);

  function mayNavigate(discard = dirty) {
    return (
      !inFlight.current &&
      (!discard || window.confirm(t("Discard your file changes?")))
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

  function closeHistory() {
    setHistoryOpen(false);
    historyToggle.current?.focus();
  }

  function toggleHistory() {
    if (historyOpen) {
      closeHistory();
      return;
    }
    if (compact) setMobileFilesOpen(false);
    setHistoryOpen(true);
  }

  function showFiles() {
    if (compact) {
      setHistoryOpen(false);
      setMobileFilesOpen(true);
    } else setDesktopFilesOpen(true);
  }

  function closeFiles() {
    if (compact) setMobileFilesOpen(false);
    else setDesktopFilesOpen(false);
    filesToggle.current?.focus();
  }

  function closeMobileFiles() {
    if (compact && filesOpen) closeFiles();
  }

  async function openLatest() {
    if (!mayNavigate(hasDraft)) return;
    inFlight.current = true;
    setActivity("latest");
    setError("");
    try {
      const site = await getFileSite(id);
      setLatestUpload(site.latest);
      setOpenedUpload(site.latest);
      if (upload === undefined && current !== site.latest) resetWorkspace();
      route(`/admin/site/${id}/files`);
    } catch (error) {
      setError(error);
    } finally {
      inFlight.current = false;
      setActivity("");
    }
  }

  function openFile(path: string | typeof configuration) {
    if (path === selection || path === selectedFile) {
      closeMobileFiles();
      return;
    }
    if (!mayNavigate()) return;
    setSelection(path);
    setDirty(false);
    setError("");
    delete operations.current.edit;
    delete operations.current.config;
    closeMobileFiles();
  }

  async function save(
    files: ReadonlyMap<string, Blob>,
    kind: EditKind,
    createOnly = kind === "create" || kind === "starter",
  ) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setActivity(kind === "upload" ? "upload" : "save");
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
            isOne(replacing)
              ? t("Replace {count} existing file in the new upload?", {
                  count: replacing,
                })
              : t("Replace {count} existing files in the new upload?", {
                  count: replacing,
                }),
          )
        )
          return false;
      }
      const operation = (operations.current[kind] ??= crypto.randomUUID());
      const next = await saveFiles(id, current, operation, files, createOnly);
      setSaved(next);
      setOpenedUpload(next);
      setLatestUpload((value) => (BigInt(value) > BigInt(next) ? value : next));
      if (upload !== undefined) {
        previousUpload.current = undefined;
        route(`/admin/site/${id}/files`, true);
      }
      setDirty(false);
      operations.current = {};
      return true;
    } catch (error) {
      setError(error);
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
      closeMobileFiles();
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
      setError(error);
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
    setActivity("drop");
    try {
      const files = await droppedFiles(event.dataTransfer);
      updateQueue(stageFiles(directory, pendingFiles, files));
      showFiles();
      setShowNewFile(false);
    } catch (error) {
      setError(error);
    } finally {
      inFlight.current = false;
      setActivity("");
    }
  }

  async function launch() {
    if (inFlight.current) return;
    inFlight.current = true;
    setActivity("launch");
    setError("");
    try {
      await launchUpload(id, current);
      setLaunched(current);
    } catch (error) {
      setError(error);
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
      <FilesHeading id={id} siteName={siteName} upload={current} />
      <div class="files-version">
        <button
          type="button"
          class="workspace-panel-toggle files-toggle"
          ref={filesToggle}
          aria-expanded={filesOpen}
          aria-controls="site-file-browser"
          onClick={() => {
            if (filesOpen) closeFiles();
            else {
              filesToggle.current?.focus();
              showFiles();
            }
          }}
        >
          {t("Files")}
        </button>
        <div class="version-actions">
          {hasVersion && (
            <a
              href={previewURL(id, current)}
              aria-label={t("Open preview")}
              target="_blank"
              rel="noopener"
            >
              {t("Preview")}
            </a>
          )}
          {canLaunch && hasVersion && (
            <button
              class="file-primary"
              onClick={launch}
              disabled={busy || current === launched}
            >
              {t("Launch")}
            </button>
          )}
          {current !== latestUpload && (
            <button
              disabled={busy}
              title={t("Switch to upload #{upload}", { upload: latestUpload })}
              aria-label={t("Switch to latest version")}
              onClick={openLatest}
            >
              {t("Latest")}
            </button>
          )}
        </div>
        <button
          type="button"
          class="workspace-panel-toggle history-toggle"
          ref={historyToggle}
          aria-expanded={historyOpen}
          aria-controls={historyOpen ? "files-history" : undefined}
          onClick={toggleHistory}
        >
          {t("History")}
        </button>
      </div>
      <span class="files-save-status" role="status">
        {saved && t("Saved upload #{upload}.", { upload: saved })}
      </span>
      {(launched || error || activity) && (
        <div class="files-notices">
          {launched && (
            <LaunchConfirmation id={id} siteName={siteName} upload={launched} />
          )}
          {error && (
            <p class="files-error" role="alert">
              {error}
            </p>
          )}
          {activity && <p role="status">{activities[activity]}</p>}
        </div>
      )}
      <div
        key="layout"
        class="files-layout"
        data-files-open={filesOpen ? "" : undefined}
        data-history-open={historyOpen ? "" : undefined}
      >
        <section
          id="site-file-browser"
          class="workspace-panel files-browser"
          aria-label={t("File browser")}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeFiles();
          }}
        >
          <div class="workspace-panel-heading">
            <h2>{t("Files")}</h2>
            <button
              ref={filesClose}
              type="button"
              aria-label={t("Close files")}
              onClick={closeFiles}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <nav class="files-path" aria-label={t("Folder path")}>
            {[t("Site root"), ...parts].map((part, index) => (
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
              <span aria-hidden="true">＋</span> {t("New file")}
            </button>
            <button
              type="button"
              class="config-shortcut"
              disabled={busy}
              aria-pressed={configSelected}
              onClick={() => openFile(configuration)}
            >
              <span aria-hidden="true">⚙</span> {t("Site config")}
            </button>
          </div>
          <button
            type="button"
            class="files-dropzone"
            disabled={!canWrite}
            onClick={() => picker.current?.click()}
            aria-label={t("Choose files to upload")}
          >
            <span class="files-drop-icon" aria-hidden="true">
              ↑
            </span>
            <span>
              <strong>
                {dragActive && canWrite
                  ? t("Drop to add files")
                  : t("Drop files or folders")}
              </strong>
              <span>{t("or choose files")}</span>
            </span>
          </button>
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            aria-label={t("Upload files")}
            disabled={!canWrite}
            onChange={(event) => addPickedFiles(event.currentTarget)}
          />
          {showNewFile && (
            <form class="browser-form" onSubmit={createFile}>
              <label>
                {t("File name")}
                <input
                  type="text"
                  autoFocus
                  required
                  placeholder={t("notes.txt")}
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
                  {t("Create")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowNewFile(false)}
                >
                  {t("Cancel")}
                </button>
              </div>
            </form>
          )}
          {pendingFiles.size > 0 && (
            <form class="browser-form upload-queue" onSubmit={uploadFiles}>
              <p class="upload-summary">
                <strong role="status">
                  {isOne(pendingFiles.size)
                    ? t("{count} file queued", { count: pendingFiles.size })
                    : t("{count} files queued", { count: pendingFiles.size })}
                </strong>
                <span>{formatFileSize(filesSize(pendingFiles))}</span>
              </p>
              <ul class="upload-list" aria-label={t("Queued files")}>
                {Array.from(pendingFiles.keys(), (path) => (
                  <li key={path}>
                    <code>{path}</code>
                    <button
                      type="button"
                      aria-label={t("Remove {path}", { path })}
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
                  {activity === "upload" ? t("Uploading…") : t("Upload")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => updateQueue(new Map())}
                >
                  {t("Clear")}
                </button>
              </div>
            </form>
          )}
          {folder === undefined ? (
            <p role="status">{t("Loading files…")}</p>
          ) : "error" in folder ? (
            <p role="alert">
              {errorMessage(folder.error)}{" "}
              <button onClick={() => setFolderRetry((value) => value + 1)}>
                {t("Retry")}
              </button>
            </p>
          ) : !folder.data.length ? (
            <p>{t("This folder is empty.")}</p>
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
                      aria-description={isDirectory ? t("Folder") : undefined}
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
        <section class="files-editor" aria-label={t("File editor")}>
          {configSelected ? (
            <>
              <div class="files-editor-heading">
                <strong>{t("Site configuration")}</strong>
                {configExists && selectedFile && (
                  <a
                    href={downloadFile(id, current, selectedFile)}
                    download
                    data-native
                  >
                    {t("Download {file}", { file: selectedFile })}
                  </a>
                )}
              </div>
              {configRoot === undefined ? (
                <p role="status">{t("Loading configuration…")}</p>
              ) : "error" in configRoot ? (
                <p role="alert">
                  {errorMessage(configRoot.error)}{" "}
                  <button onClick={() => setConfigRetry((value) => value + 1)}>
                    {t("Retry")}
                  </button>
                </p>
              ) : !selectedFile || !isConfigPath(selectedFile) ? (
                <p role="alert">
                  {t(
                    "The site root has folders named xmit.toml and xmit.json.",
                  )}
                </p>
              ) : configExists && text === undefined ? (
                <p role="status">
                  {t("Loading {file}…", { file: selectedFile })}
                </p>
              ) : text && "error" in text ? (
                <p role="alert">
                  {errorMessage(text.error)}{" "}
                  <button onClick={() => setFileRetry((value) => value + 1)}>
                    {t("Retry")}
                  </button>
                </p>
              ) : text?.data === null ? (
                <p>{t("The editor opens UTF-8 text files up to 1 MiB.")}</p>
              ) : (
                <>
                  {activeConfig === jsonPath && selectedFile === tomlPath && (
                    <p class="config-override">
                      {t("This upload uses xmit.json.")}{" "}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openFile(jsonPath)}
                      >
                        {t("Open xmit.json")}
                      </button>
                    </p>
                  )}
                  <Suspense
                    fallback={
                      <p role="status">{t("Loading configuration editor…")}</p>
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
              <Suspense fallback={<p role="status">{t("Loading editor…")}</p>}>
                <CodeEditor
                  path="index.html"
                  original={starter.current}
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
                <code title={selectedFile}>{selectedFile}</code>
                <a
                  href={downloadFile(id, current, selectedFile)}
                  download
                  data-native
                >
                  {t("Download")}
                </a>
              </div>
              {text === undefined ? (
                <p role="status">{t("Loading file…")}</p>
              ) : "error" in text ? (
                <p role="alert">
                  {errorMessage(text.error)}{" "}
                  <button onClick={() => setFileRetry((value) => value + 1)}>
                    {t("Retry")}
                  </button>
                </p>
              ) : text.data === null ? (
                <p>{t("The editor opens UTF-8 text files up to 1 MiB.")}</p>
              ) : (
                <Suspense
                  fallback={<p role="status">{t("Loading editor…")}</p>}
                >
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
            <p class="editor-empty">{t("Select a file to open it.")}</p>
          )}
        </section>
        {historyOpen && (
          <SiteHistory
            id={id}
            siteName={siteName}
            canWrite={false}
            workspace={{
              current,
              revision: `${saved}:${launched}`,
              close: closeHistory,
            }}
          />
        )}
      </div>
    </div>
  );
}

export function SiteFiles({ id, upload }: { id: string; upload?: string }) {
  const workspace = useEditorViewport();
  const [retry, setRetry] = useState(0);
  const site = useResource(JSON.stringify([id, retry]), (signal) =>
    getFileSite(id, signal),
  );
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useErrorMessage();

  async function signIn() {
    setSigningIn(true);
    setSignInError("");
    try {
      await signin();
      setRetry((value) => value + 1);
    } catch (error) {
      setSignInError(error);
    } finally {
      setSigningIn(false);
    }
  }
  return (
    <main class="site-files" ref={workspace}>
      {(!site || "error" in site) && <FilesHeading id={id} />}
      {site === undefined ? (
        <p role="status">{t("Loading site…")}</p>
      ) : "error" in site ? (
        <p role="alert">
          {errorMessage(site.error)}{" "}
          {site.error instanceof FilesError && site.error.status === 401 ? (
            <button onClick={signIn} disabled={signingIn}>
              {t("Sign in")}
            </button>
          ) : (
            <button onClick={() => setRetry(retry + 1)}>{t("Retry")}</button>
          )}
        </p>
      ) : (
        <FileWorkspace
          key={id}
          id={id}
          siteName={site.data.name}
          upload={upload}
          latest={site.data.latest}
          canLaunch={site.data.canLaunch === true}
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
