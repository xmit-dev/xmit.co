import { LinkLabel } from "./linkLabel";
import { useErrorMessage, errorMessage, LocalizedError } from "./serverError";
import { t, rich } from "./locales/publish";
import { isOne, locale } from "./i18n";
import { Link } from "preact-router/match";
import { useEffect, useRef, useState } from "preact/hooks";
import { previewURL } from "./preview";
import { formatFileSize } from "./siteFileUploads";
import { t as fileText } from "./locales/files";
import { launchUpload, replaceSite, type UploadProgress } from "./siteFilesApi";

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

export function PublishZip(props: PublishZipProps) {
  const steps = [
    ["upload", t("Upload ZIP")],
    ["preview", fileText("Preview")],
    ["launch", fileText("Launch")],
  ] as const;

  const { id, draft } = props;
  const step = draft?.step ?? "upload";
  return (
    <section class="publish-zip" aria-label={t("Publish a ZIP")}>
      <ol
        class="zip-steps"
        aria-label={t("Publishing progress")}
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
        <summary>{t("How do updates and rollbacks work?")}</summary>
        <p>
          {t(
            "Upload the complete ZIP each time. Your browser checks each file and sends only new content, even if you rename or move files. Your live site stays the same until you click {launch}.",
            { launch: t("Launch site") },
          )}
        </p>
        <p>
          {t(
            "Files left out of the ZIP disappear from the new version. For up to ten minutes, visitors can still load missing files from recent launches.",
          )}
        </p>
        <p>
          {rich(
            "To roll back, open {settings}, choose {uploads} under {history}, then click {launch} on the version you want.",
            {
              settings: (
                <Link href={`/admin/site/${encodeURIComponent(id)}`}>
                  {t("Site settings")}
                </Link>
              ),
              history: fileText("Publishing history"),
              uploads: <strong>{fileText("Uploads")}</strong>,
              launch: <strong>{fileText("Launch")}</strong>,
            },
          )}
        </p>
      </details>
    </section>
  );
}

function fileCount(count: number) {
  return t(isOne(count) ? "{count} file" : "{count} files", {
    count: count.toLocaleString(locale.value),
  });
}

function activityText(activity: UploadProgress | "unpacking") {
  if (activity === "unpacking") return t("Unpacking ZIP…");
  if (activity === "saving") return fileText("Saving draft…");
  if (activity === "checking") return fileText("Checking for changes…");
  return fileText(
    activity.phase === "uploading"
      ? "Uploading changes (files checked: {checked} of {total})…"
      : "Checking files ({checked} of {total})…",
    {
      checked: activity.checked.toLocaleString(locale.value),
      total: activity.total.toLocaleString(locale.value),
    },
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
  const [activity, setActivity] = useState<UploadProgress | "unpacking">();
  const [error, setError] = useErrorMessage();

  async function upload(selection: FileList) {
    if (activity || canLaunch === false) return;
    const archive = selection[0];
    if (selection.length !== 1 || !/\.zip$/i.test(archive.name)) {
      setError(
        new LocalizedError(() =>
          t("Choose one ZIP file containing your site."),
        ),
      );
      return;
    }
    onUploading(true);
    setActivity("unpacking");
    setError("");
    try {
      const { readSiteZip } = await import("./siteZip");
      const { files, expanded } = await readSiteZip(archive);
      if (!picker.current) return;
      if (
        expanded > 1024 ** 3 &&
        !window.confirm(
          t(
            "Uncompressed size of this ZIP: {size} ({count}). Continue only if you expect a site this large.",
            { size: formatFileSize(expanded), count: fileCount(files.size) },
          ),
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
      setError(
        new LocalizedError(() =>
          t("Couldn’t import the ZIP. {message}", {
            message: errorMessage(error),
          }),
        ),
      );
    } finally {
      setActivity(undefined);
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
            {activity
              ? activityText(activity)
              : dragging
                ? t("Drop to upload")
                : t("Drop your site ZIP here")}
          </strong>
          <span>
            {rich(
              "Zip the folder containing {index} or just its contents. Up to 100 MB.",
              {
                index: <code>index.html</code>,
              },
            )}
          </span>
        </span>
        <span class="launch-primary">
          {activity ? t("Working…") : t("Choose ZIP")}
        </span>
      </button>
      <input
        hidden
        ref={picker}
        type="file"
        accept=".zip,application/zip"
        aria-label={t("Site ZIP")}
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
          {t(
            "Sign in with an account that can publish to this site to upload a ZIP.",
          )}
        </p>
      ) : (
        <p>
          {rich(
            "Uploading saves a draft. Your site only changes when you click {launch}.",
            {
              launch: <strong>{t("Launch site")}</strong>,
            },
          )}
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
  const [error, setError] = useErrorMessage();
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
      setError(
        new LocalizedError(() =>
          t("Couldn’t launch upload #{upload}. {message}", {
            upload,
            message: errorMessage(error),
          }),
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={panel} tabIndex={-1} class="zip-review">
      <p class="zip-summary">
        <strong>{name}</strong> · {fileCount(count)} ·{" "}
        {fileText("Upload #{upload}", { upload })}
      </p>
      {step !== "done" && !draft.homepage && (
        <p class="zip-warning">
          {rich(
            "We couldn’t find {index} at the top level. Check that the homepage opens before you launch.",
            {
              index: <code>index.html</code>,
            },
          )}
        </p>
      )}
      {step === "done" ? (
        <>
          <p role="status">
            {liveHost
              ? t(
                  "Your new version is live. Open the site to check it or share the link.",
                )
              : t(
                  "Your version is published. You can preview it while you check your domain in Site settings.",
                )}
          </p>
          <a
            class="launch-primary"
            href={liveHost ? `https://${liveHost}/` : preview}
            target="_blank"
            rel="noopener"
          >
            <LinkLabel after="↗">
              {liveHost
                ? t("Open {host}", { host: liveHost })
                : fileText("Open preview")}
            </LinkLabel>
          </a>
        </>
      ) : (
        <>
          {step === "preview" ? (
            <p>
              {t(
                "Your draft is ready. Open the private preview in a new tab, check your pages, links and images, then come back here to launch.",
              )}
            </p>
          ) : (
            <p>
              {t(
                "Launching this version will replace the entire live site. Files left out of this ZIP will be removed. You can restore a previous upload from Site settings.",
              )}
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
              <LinkLabel after="↗">{fileText("Open preview")}</LinkLabel>
            </a>
            {step === "preview" ? (
              <button
                key="skip"
                type="button"
                class="zip-link"
                onClick={() => changeDraft({ ...draft, step: "launch" })}
              >
                {t("Skip preview")}
              </button>
            ) : (
              <button
                key="launch"
                type="button"
                class="launch-primary"
                disabled={busy || !canLaunch}
                onClick={launch}
              >
                {busy ? t("Launching…") : t("Launch site")}
              </button>
            )}
          </div>
          {step === "launch" && canLaunch === false && (
            <p role="alert">
              {t(
                "Launching is unavailable. Check that you’re signed in and have access to this site.",
              )}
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
        {step === "done"
          ? t("Publish another ZIP")
          : t("Choose a different ZIP")}
      </button>
    </div>
  );
}
