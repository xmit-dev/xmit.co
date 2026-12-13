import { Link } from "preact-router/match";
import { useState } from "preact/hooks";
import { previewURL } from "./preview.ts";
import { useResource } from "./siteFiles.tsx";
import { launchUpload, request } from "./siteFilesApi.ts";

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
  canWrite,
}: {
  id: string;
  canWrite: boolean;
}) {
  const [kind, setKind] = useState<Kind>("launches");
  const [pages, setPages] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [launching, setLaunching] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const cursor = pages.at(-1);
  const path = `/api/web/files/${id}/history/${kind}${cursor ? `?before=${cursor}` : ""}`;
  const result = useResource(
    `${path}:${revision}`,
    async (signal): Promise<Page> => (await request(path, { signal })).json(),
  );

  function select(kind: Kind) {
    setKind(kind);
    setPages([]);
    setError("");
    setNotice("");
  }

  async function launch(upload: string) {
    if (
      launching ||
      !window.confirm(`Launch upload #${upload} on the live site?`)
    )
      return;
    setLaunching(true);
    setError("");
    setNotice("");
    try {
      await launchUpload(id, upload);
      select("launches");
      setRevision((value) => value + 1);
      setNotice(`Launched upload #${upload}.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setLaunching(false);
    }
  }

  return (
    <section id="history" class="site-history" aria-labelledby="history-title">
      <h2 id="history-title">Publishing history</h2>
      <div class="history-switch" role="group" aria-label="History view">
        {(["launches", "uploads"] as const).map((tab) => (
          <button
            key={tab}
            aria-pressed={kind === tab}
            disabled={launching}
            onClick={() => select(tab)}
          >
            {tab === "launches" ? "Launches" : "Uploads"}
          </button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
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
                <li key={entry.id}>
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
                      <Link
                        href={`/admin/site/${id}/files?upload=${entry.upload}`}
                      >
                        Files
                      </Link>
                      <a
                        href={previewURL(id, entry.upload)}
                        target="_blank"
                        rel="noopener"
                      >
                        Preview ↗
                      </a>
                      {kind === "uploads" && canWrite && !entry.live && (
                        <button
                          onClick={() => void launch(entry.upload)}
                          disabled={launching}
                        >
                          Launch
                        </button>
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
                <button onClick={() => setPages(pages.slice(0, -1))}>
                  ← Newer
                </button>
              )}
              {result.data.before && (
                <button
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
