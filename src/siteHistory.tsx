import { LinkLabel } from "./linkLabel";
import { useErrorMessage } from "./serverError";
import { t } from "./locales/files";
import { locale } from "./i18n";
import { Link } from "preact-router/match";
import { useState } from "preact/hooks";
import { LaunchConfirmation } from "./launchConfirmation";
import { previewURL } from "./preview.ts";
import { useResource } from "./resource";
import { deleteUpload, launchUpload, request } from "./siteFilesApi.ts";

type Kind = "launches" | "uploads";

interface Entry {
  id: string;
  upload: string;
  at: number | null;
  actor: string | null;
  bundle: string | null;
  live: boolean;
}

interface Page {
  entries: Entry[];
  before: string | null;
}

export function SiteHistory({
  id,
  siteName,
  canWrite,
  workspace,
}: {
  id: string;
  siteName: string;
  canWrite: boolean;
  workspace?: { current: string; revision: string; close: () => void };
}) {
  const dateFormat = new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  const [kind, setKind] = useState<Kind>(workspace ? "uploads" : "launches");
  const [pages, setPages] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [launched, setLaunched] = useState("");
  const [deleted, setDeleted] = useState("");
  const [error, setError] = useErrorMessage();
  const cursor = pages.at(-1);
  const path = `/api/web/files/${id}/history/${kind}${cursor ? `?${new URLSearchParams({ before: cursor })}` : ""}`;
  const result = useResource(
    `${path}:${revision}:${workspace?.revision ?? ""}`,
    async (signal): Promise<Page> => (await request(path, { signal })).json(),
  );

  function select(kind: Kind) {
    setKind(kind);
    setPages([]);
    setError("");
    setLaunched("");
    setDeleted("");
  }

  async function launch(upload: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setLaunched("");
    setDeleted("");
    try {
      await launchUpload(id, upload);
      select("launches");
      setRevision((value) => value + 1);
      setLaunched(upload);
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  async function remove(upload: string) {
    if (
      busy ||
      !window.confirm(t("Permanently delete upload #{upload}?", { upload }))
    )
      return;
    setBusy(true);
    setError("");
    setDeleted("");
    try {
      await deleteUpload(id, upload);
      if (
        cursor &&
        result &&
        "data" in result &&
        result.data.entries.length === 1
      ) {
        setPages((previous) => previous.slice(0, -1));
      }
      setRevision((value) => value + 1);
      setDeleted(upload);
    } catch (error) {
      setError(error);
      setRevision((value) => value + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id={workspace ? "files-history" : "history"}
      class={
        workspace
          ? "site-history workspace-panel files-history"
          : "site-history"
      }
      aria-labelledby="history-title"
      onKeyDown={(event) => {
        if (workspace && event.key === "Escape") workspace.close();
      }}
    >
      <div class={workspace ? "workspace-panel-heading" : "history-heading"}>
        <h2 id="history-title">
          {workspace ? t("History") : t("Publishing history")}
        </h2>
        {workspace && (
          <button
            type="button"
            aria-label={t("Close history")}
            autoFocus
            onClick={workspace.close}
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
      <div class="history-switch" role="group" aria-label={t("History view")}>
        {(["launches", "uploads"] as const).map((tab) => (
          <button
            key={tab}
            aria-pressed={kind === tab}
            disabled={busy}
            onClick={() => select(tab)}
          >
            {tab === "launches" ? t("Launches") : t("Uploads")}
          </button>
        ))}
      </div>
      {launched && (
        <LaunchConfirmation id={id} siteName={siteName} upload={launched} />
      )}
      {deleted && (
        <p role="status">
          {t("Deleted upload #{upload}.", { upload: deleted })}
        </p>
      )}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
      {!result ? (
        <p role="status">
          {kind === "launches" ? t("Loading launches…") : t("Loading uploads…")}
        </p>
      ) : "error" in result ? (
        <p role="alert">
          {kind === "launches"
            ? t("Couldn’t load launches.")
            : t("Couldn’t load uploads.")}{" "}
          <button onClick={() => setRevision((value) => value + 1)}>
            {t("Retry")}
          </button>
        </p>
      ) : (
        <>
          {result.data.entries.length === 0 ? (
            <p>
              {cursor
                ? t("No older records.")
                : kind === "launches"
                  ? t("No launches yet.")
                  : t("No uploads yet.")}
            </p>
          ) : (
            <ol
              class="history-entries"
              aria-label={
                kind === "launches" ? t("Launch history") : t("Upload history")
              }
            >
              {result.data.entries.map((entry) => (
                <li
                  key={entry.id}
                  aria-current={
                    workspace?.current === entry.upload ? "true" : undefined
                  }
                >
                  <div>
                    <div class="history-event">
                      <strong>
                        {kind === "launches"
                          ? t("Launch #{launch}", { launch: entry.id })
                          : t("Upload #{upload}", { upload: entry.id })}
                      </strong>
                      {kind === "launches" && (
                        <span>
                          {t("Upload #{upload}", { upload: entry.upload })}
                        </span>
                      )}
                      {entry.live && (
                        <span class="history-live">{t("Live")}</span>
                      )}
                    </div>
                    <div class="history-meta">
                      {entry.at !== null && (
                        <time
                          dateTime={new Date(entry.at * 1000).toISOString()}
                        >
                          {dateFormat.format(entry.at * 1000)}
                        </time>
                      )}
                      {entry.actor && (
                        <span>{t("by {actor}", { actor: entry.actor })}</span>
                      )}
                      {entry.bundle && (
                        <code title={entry.bundle}>
                          {entry.bundle.slice(0, 8)}
                        </code>
                      )}
                    </div>
                  </div>
                  {entry.bundle ? (
                    <div class="history-actions">
                      {workspace?.current === entry.upload ? (
                        <span class="history-current">{t("Viewing")}</span>
                      ) : (
                        <Link
                          href={`/admin/site/${id}/files?upload=${entry.upload}`}
                          aria-label={
                            workspace
                              ? t("Open upload #{upload}", {
                                  upload: entry.upload,
                                })
                              : undefined
                          }
                        >
                          {workspace ? t("Open files") : t("Files")}
                        </Link>
                      )}
                      <a
                        href={previewURL(id, entry.upload)}
                        target="_blank"
                        rel="noopener"
                        aria-label={
                          workspace
                            ? t("Preview upload #{upload}", {
                                upload: entry.upload,
                              })
                            : undefined
                        }
                      >
                        <LinkLabel after="↗">{t("Preview")}</LinkLabel>
                      </a>
                      {kind === "uploads" && canWrite && !entry.live && (
                        <>
                          <button
                            onClick={() => void launch(entry.upload)}
                            disabled={busy}
                          >
                            {t("Launch")}
                          </button>
                          <button
                            class="delete"
                            aria-label={t("Delete upload #{upload}", {
                              upload: entry.upload,
                            })}
                            onClick={() => void remove(entry.upload)}
                            disabled={busy}
                          >
                            {t("Delete")}
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <span class="history-meta">{t("Upload unavailable")}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
          {(cursor || result.data.before) && (
            <div
              class="history-pages"
              role="group"
              aria-label={t("History pages")}
            >
              {cursor && (
                <button
                  disabled={busy}
                  onClick={() => setPages(pages.slice(0, -1))}
                >
                  ← {t("Newer")}
                </button>
              )}
              {result.data.before && (
                <button
                  disabled={busy}
                  onClick={() => setPages([...pages, result.data.before!])}
                >
                  {t("Older")} →
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
