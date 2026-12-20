import { route } from "preact-router";
import { useRef, useState } from "preact/hooks";
import { replaceSite } from "./siteFilesApi";

const prompt =
  "Give me a downloadable ZIP of my complete website for xmit, including unchanged files. Build it first if needed. " +
  "Put index.html at the top level and include all pages, styles, scripts, fonts and images. " +
  "Check that the links work on static hosting without a server-side app. " +
  "Leave out secrets, .env files, .git and node_modules. " +
  "Keep the ZIP under 100 MB and the unzipped site under 256 MiB.";

function AgentPrompt() {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setMessage("Copied");
    } catch {
      setMessage("Select the text above to copy it manually.");
    }
  }

  return (
    <details class="zip-prompt" onToggle={() => setMessage("")}>
      <summary>How do I ask my AI agent for a ZIP?</summary>
      <p>
        Send this prompt to your agent, then drop the ZIP it gives you here.
      </p>
      <blockquote>{prompt}</blockquote>
      <button type="button" onClick={copy}>
        Copy prompt
      </button>
      <span role="status">{message}</span>
    </details>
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
      const files = await readSiteZip(archive);
      if (!picker.current) return;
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
            The quickest way to publish a finished site. Up to 100 MB.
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
      <p>
        We upload only what’s changed. Preview the draft, then launch it to
        replace the whole site.
      </p>
      <AgentPrompt />
    </div>
  );
}
