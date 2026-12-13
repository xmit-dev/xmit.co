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

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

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
  const [kind, setKind] = useState<Kind>(workspace ? "uploads" : "launches");
  const [pages, setPages] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [launched, setLaunched] = useState("");
  const [deleted, setDeleted] = useState("");
  const [error, setError] = useState("");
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
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove(upload: string) {
    if (busy || !window.confirm(`Permanently delete upload #${upload}?`))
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
      setError(error instanceof Error ? error.message : String(error));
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
          {workspace ? "History" : "Publishing history"}
        </h2>
        {workspace && (
          <button
            type="button"
            aria-label="Close history"
            autoFocus
            onClick={workspace.close}
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
      <div class="history-switch" role="group" aria-label="History view">
        {(["launches", "uploads"] as const).map((tab) => (
          <button
            key={tab}
            aria-pressed={kind === tab}
            disabled={busy}
            onClick={() => select(tab)}
          >
            {tab === "launches" ? "Launches" : "Uploads"}
          </button>
        ))}
      </div>
      {launched && (
        <LaunchConfirmation id={id} siteName={siteName} upload={launched} />
      )}
      {deleted && <p role="status">Deleted upload #{deleted}.</p>}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
      {!result ? (
        <p role="status">Loading {kind}…</p>
      ) : "error" in result ? (
        <p role="alert">
          Couldn’t load {kind}.{" "}
          <button onClick={() => setRevision((value) => value + 1)}>
            Retry
          </button>
        </p>
      ) : (
        <>
          {result.data.entries.length === 0 ? (
            <p>
              {cursor
                ? "No older records."
                : kind === "launches"
                  ? "No launches yet."
                  : "No uploads yet."}
            </p>
          ) : (
            <ol
              class="history-entries"
              aria-label={
                kind === "launches" ? "Launch history" : "Upload history"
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
                          ? `Launch #${entry.id}`
                          : `Upload #${entry.id}`}
                      </strong>
                      {kind === "launches" && (
                        <span>Upload #{entry.upload}</span>
                      )}
                      {entry.live && <span class="history-live">Live</span>}
                    </div>
                    <div class="history-meta">
                      {entry.at !== null && (
                        <time
                          dateTime={new Date(entry.at * 1000).toISOString()}
                        >
                          {dateFormat.format(entry.at * 1000)}
                        </time>
                      )}
                      {entry.actor && <span>by {entry.actor}</span>}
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
                        <span class="history-current">Viewing</span>
                      ) : (
                        <Link
                          href={`/admin/site/${id}/files?upload=${entry.upload}`}
                          aria-label={
                            workspace
                              ? `Open upload #${entry.upload}`
                              : undefined
                          }
                        >
                          {workspace ? "Open files" : "Files"}
                        </Link>
                      )}
                      <a
                        href={previewURL(id, entry.upload)}
                        target="_blank"
                        rel="noopener"
                        aria-label={
                          workspace
                            ? `Preview upload #${entry.upload}`
                            : undefined
                        }
                      >
                        Preview ↗
                      </a>
                      {kind === "uploads" && canWrite && !entry.live && (
                        <>
                          <button
                            onClick={() => void launch(entry.upload)}
                            disabled={busy}
                          >
                            Launch
                          </button>
                          <button
                            class="delete"
                            aria-label={`Delete upload #${entry.upload}`}
                            onClick={() => void remove(entry.upload)}
                            disabled={busy}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <span class="history-meta">Upload unavailable</span>
                  )}
                </li>
              ))}
            </ol>
          )}
          {(cursor || result.data.before) && (
            <div class="history-pages" role="group" aria-label="History pages">
              {cursor && (
                <button
                  disabled={busy}
                  onClick={() => setPages(pages.slice(0, -1))}
                >
                  ← Newer
                </button>
              )}
              {result.data.before && (
                <button
                  disabled={busy}
                  onClick={() => setPages([...pages, result.data.before!])}
                >
                  Older →
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
