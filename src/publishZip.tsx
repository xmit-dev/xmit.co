import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useRef, useState } from "preact/hooks";
import { formatFileSize } from "./siteFileUploads";
import { replaceSite } from "./siteFilesApi";

const prompt =
  "Give me a downloadable ZIP of my complete website for xmit, including unchanged files. Build it first if needed. " +
  "Put index.html at the top level and include all pages, styles, scripts, fonts and images. " +
  "Check that the links work on static hosting without a server-side app. " +
  "Leave out secrets, .env files, .git and node_modules. " +
  "Keep the ZIP under 100 MB.";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied");
    } catch {
      setMessage("Select the text above to copy it manually.");
    }
  }

  return (
    <>
      <button type="button" onClick={copy}>
        {label}
      </button>
      <span role="status">{message}</span>
    </>
  );
}

export function PublishZip({ id }: { id: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [activity, setActivity] = useState("");
  const [error, setError] = useState("");

  async function upload(selection: FileList) {
    if (activity) return;
    const archive = selection[0];
    if (selection.length !== 1 || !/\.zip$/i.test(archive.name)) {
      setError("Choose one ZIP file containing your site.");
      return;
    }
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
        route(
          `/admin/site/${encodeURIComponent(id)}/files?upload=${encodeURIComponent(next)}`,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setError(`Couldn’t import the ZIP. ${message}`);
    } finally {
      setActivity("");
    }
  }

  return (
    <div class="publish-zip">
      <button
        type="button"
        class="zip-dropzone"
        data-dragging={dragging || undefined}
        disabled={!!activity}
        onClick={() => picker.current?.click()}
        onDragOver={(event) => {
          if (!event.dataTransfer?.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = activity ? "none" : "copy";
          setDragging(!activity);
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
            Fastest for a finished site, including one made by an AI agent. Up
            to 100 MB.
          </span>
        </span>
        <span class="launch-primary">Choose ZIP</span>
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
      <ol class="zip-steps">
        <li>
          <strong>Choose ZIP</strong>
          Include the whole site, with <code>index.html</code> at the top level.
        </li>
        <li>
          <strong>Preview</strong>
          In the editor, click Preview to check your pages privately in a new
          tab.
        </li>
        <li>
          <strong>Launch</strong>
          Return to the editor and click Launch to replace the live site.
        </li>
      </ol>
      <details class="publish-tip zip-prompt">
        <summary>How do I ask my AI agent for a ZIP?</summary>
        <p>
          Send this prompt to your agent, then drop the ZIP it gives you here.
        </p>
        <blockquote>{prompt}</blockquote>
        <CopyText text={prompt} label="Copy prompt" />
      </details>
      <details class="publish-tip">
        <summary>How do updates and rollbacks work?</summary>
        <p>
          Upload the complete ZIP each time. Your browser checks each file and
          sends only new content, even if you rename or move files. Your live
          site stays the same until you click Launch.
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
    </div>
  );
}
