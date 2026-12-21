import { Link } from "preact-router/match";
import { useEffect, useRef, useState } from "preact/hooks";
import { previewURL } from "./preview";
import { formatFileSize } from "./siteFileUploads";
import { launchUpload, replaceSite } from "./siteFilesApi";

export interface ZipDraft {
  id: string;
  upload: string;
  name: string;
  count: number;
  homepage: boolean;
  step: "preview" | "launch" | "done";
}

interface PublishZipProps {
  id: string;
  draft?: ZipDraft;
  changeDraft: (draft?: ZipDraft) => void;
  onUploading: (busy: boolean) => void;
  canLaunch?: boolean;
  liveHost?: string;
}

const steps = [
  ["upload", "Upload ZIP"],
  ["preview", "Preview"],
  ["launch", "Launch"],
] as const;

export function PublishZip(props: PublishZipProps) {
  const { id, draft } = props;
  const step = draft?.step ?? "upload";
  return (
    <section class="publish-zip" aria-label="Publish a ZIP">
      <ol
        class="zip-steps"
        aria-label="Publishing progress"
        data-complete={step === "done" || undefined}
      >
        {steps.map(([key, title], index) => (
          <li key={key} aria-current={key === step ? "step" : undefined}>
            <span aria-hidden="true">{step === "done" ? "✓" : index + 1}</span>
            {title}
          </li>
        ))}
      </ol>
      {draft ? (
        <ZipReview {...props} draft={draft} />
      ) : (
        <ZipUpload {...props} />
      )}
      <details class="publish-tip">
        <summary>How do updates and rollbacks work?</summary>
        <p>
          Upload the complete ZIP each time. Your browser checks each file and
          sends only new content, even if you rename or move files. Your live
          site stays the same until you click Launch site.
        </p>
        <p>
          Files left out of the ZIP disappear from the new version. For up to
          ten minutes, visitors can still load missing files from recent
          launches.
        </p>
        <p>
          To roll back, open{" "}
          <Link href={`/admin/site/${encodeURIComponent(id)}`}>
            Site settings
          </Link>
          , choose <strong>Uploads</strong> under Publishing history, then click
          <strong> Launch</strong> on the version you want.
        </p>
      </details>
    </section>
  );
}

function ZipUpload({
  id,
  changeDraft,
  onUploading,
  canLaunch,
}: PublishZipProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [activity, setActivity] = useState("");
  const [error, setError] = useState("");

  async function upload(selection: FileList) {
    if (activity || canLaunch === false) return;
    const archive = selection[0];
    if (selection.length !== 1 || !/\.zip$/i.test(archive.name)) {
      setError("Choose one ZIP file containing your site.");
      return;
    }
    onUploading(true);
    setActivity("Unpacking ZIP…");
    setError("");
    try {
      const { readSiteZip } = await import("./siteZip");
      const { files, expanded } = await readSiteZip(archive);
      if (!picker.current) return;
      if (
        expanded > 1024 ** 3 &&
        !window.confirm(
          `This ZIP expands to ${formatFileSize(expanded)} across ${files.size} files. Continue only if you expect a site this large.`,
        )
      )
        return;
      const next = await replaceSite(id, files, setActivity);
      if (picker.current) {
        changeDraft({
          id,
          upload: next,
          name: archive.name,
          count: files.size,
          homepage: files.has("index.html"),
          step: "preview",
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setError(`Couldn’t import the ZIP. ${message}`);
    } finally {
      setActivity("");
      onUploading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        class="zip-dropzone"
        data-dragging={dragging || undefined}
        disabled={!!activity || canLaunch === false}
        onClick={() => picker.current?.click()}
        onDragOver={(event) => {
          if (!event.dataTransfer?.types.includes("Files")) return;
          event.preventDefault();
          const enabled = !activity && canLaunch !== false;
          event.dataTransfer.dropEffect = enabled ? "copy" : "none";
          setDragging(enabled);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer) void upload(event.dataTransfer.files);
        }}
      >
        <span class="files-drop-icon" aria-hidden="true">
          ↑
        </span>
        <span class="zip-description">
          <strong aria-live="polite">
            {activity ||
              (dragging ? "Drop to upload" : "Drop your site ZIP here")}
          </strong>
          <span>
            Zip the folder containing <code>index.html</code> or just its
            contents. Up to 100 MB.
          </span>
        </span>
        <span class="launch-primary">
          {activity ? "Working…" : "Choose ZIP"}
        </span>
      </button>
      <input
        hidden
        ref={picker}
        type="file"
        accept=".zip,application/zip"
        aria-label="Site ZIP"
        onChange={({ currentTarget }) => {
          if (currentTarget.files?.length) void upload(currentTarget.files);
          currentTarget.value = "";
        }}
      />
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
      {canLaunch === false ? (
        <p>
          Sign in with an account that can publish to this site to upload a ZIP.
        </p>
      ) : (
        <p>
          Uploading saves a draft. Your site only changes when you click{" "}
          <strong>Launch site</strong>.
        </p>
      )}
    </>
  );
}

function ZipReview({
  draft,
  changeDraft,
  canLaunch,
  liveHost,
}: PublishZipProps & { draft: ZipDraft }) {
  const { id, upload, name, count, step } = draft;
  const panel = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = previewURL(id, upload);
  useEffect(() => {
    panel.current?.focus();
  }, [step]);

  async function launch() {
    if (busy || !canLaunch || step !== "launch") return;
    setBusy(true);
    setError("");
    try {
      await launchUpload(id, upload);
      if (panel.current) changeDraft({ ...draft, step: "done" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setError(`Couldn’t launch upload #${upload}. ${message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={panel} tabIndex={-1} class="zip-review">
      <p class="zip-summary">
        <strong>{name}</strong> · {count.toLocaleString()}{" "}
        {count === 1 ? "file" : "files"} · Upload #{upload}
      </p>
      {step !== "done" && !draft.homepage && (
        <p class="zip-warning">
          We couldn’t find <code>index.html</code> at the top level. Check that
          the homepage opens before you launch.
        </p>
      )}
      {step === "done" ? (
        <>
          <p role="status">
            {liveHost
              ? "Your new version is live. Open the site to check it or share the link."
              : "Your version is published. You can preview it while you check your domain in Site settings."}
          </p>
          <a
            class="launch-primary"
            href={liveHost ? `https://${liveHost}/` : preview}
            target="_blank"
            rel="noopener"
          >
            {liveHost ? `Open ${liveHost} ↗` : "Open preview ↗"}
          </a>
        </>
      ) : (
        <>
          {step === "preview" ? (
            <p>
              Your draft is ready. Open the private preview in a new tab, check
              your pages, links and images, then come back here to launch.
            </p>
          ) : (
            <p>
              Launching this version will replace the entire live site. Files
              left out of this ZIP will be removed. You can restore a previous
              upload from Site settings.
            </p>
          )}
          <div class="launch-actions">
            <a
              class={step === "preview" ? "launch-primary" : "launch-outlined"}
              href={preview}
              target="_blank"
              rel="noopener"
              onClick={() => {
                if (step === "preview")
                  changeDraft({ ...draft, step: "launch" });
              }}
            >
              Open preview ↗
            </a>
            {step === "preview" ? (
              <button
                key="skip"
                type="button"
                class="zip-link"
                onClick={() => changeDraft({ ...draft, step: "launch" })}
              >
                Skip preview
              </button>
            ) : (
              <button
                key="launch"
                type="button"
                class="launch-primary"
                disabled={busy || !canLaunch}
                onClick={launch}
              >
                {busy ? "Launching…" : "Launch site"}
              </button>
            )}
          </div>
          {step === "launch" && canLaunch === false && (
            <p role="alert">
              Launching is unavailable. Check that you’re signed in and have
              access to this site.
            </p>
          )}
          {error && (
            <p class="files-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <button
        type="button"
        class="zip-link zip-restart"
        disabled={busy}
        onClick={() => changeDraft()}
      >
        {step === "done" ? "Publish another ZIP" : "Choose a different ZIP"}
      </button>
    </div>
  );
}
