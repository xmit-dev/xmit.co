import { useState } from "preact/hooks";
import type { DeployMethod } from "./publish";

export function CopyText({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied");
    } catch {
      setMessage("Select the text to copy it manually.");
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

export function AgentPrompt({
  method,
  host,
}: {
  method: "zip" | DeployMethod;
  host?: string;
}) {
  const guide = {
    zip: {
      title: "Ask your AI agent for a ZIP",
      next: "Paste the prompt into your chat, then drop the ZIP your agent gives you here.",
      prompt:
        "Give me a downloadable ZIP of my complete website for xmit, including unchanged files. Build it first if needed. " +
        "Put index.html at the top level and include all pages, styles, scripts, fonts and images. " +
        "Check that the links work on static hosting without a server-side app. " +
        "Leave out secrets, .env files, .git and node_modules. Keep the ZIP under 100 MB.",
    },
    browser: {
      title: "Ask your AI agent for a page",
      next: "Send the prompt with your changes. Paste the returned HTML into index.html, save and preview it.",
      prompt:
        "Help me create or update a page in the xmit browser editor. Ask for my existing HTML if you need it. " +
        "Return the complete index.html in one code block, with CSS and JavaScript included. Preserve existing links and content outside my requested changes. " +
        "Make it work on mobile and desktop without a build step or a server-side app. Leave out secrets and API keys.",
    },
    onclebob: {
      title: "Ask your AI agent for a site folder",
      next: "Send this to the agent working on your project. Import the folder it prepares into Oncle Bob.",
      prompt:
        "Prepare my website for Oncle Bob and xmit. Build it if needed and put the complete static site in a separate folder with index.html at the top level. " +
        "Include all public assets, check that links and images work, and leave out secrets, .env files, .git and node_modules. " +
        "Tell me exactly which folder to import into Oncle Bob and how to preview it. Leave publishing to me.",
    },
    cli: {
      title: "Ask your AI agent for deploy commands",
      next: "Send this to your coding agent. Review the build output and commands before running them.",
      prompt:
        "Inspect my project and prepare a static build for xmit. Verify the output includes index.html and all public assets, with no secrets or source-only files. " +
        `Show me the build command and the xmit CLI command for ${host || "my domain"} using the correct output directory. ` +
        "Explain how to use xmit set-key locally or XMIT_KEY as a CI secret without asking me to share a key. Do not deploy or change CI settings.",
    },
  }[method];
  return (
    <section class="publish-tip agent-prompt">
      <div>
        <h2>{guide.title}</h2>
        <p>{guide.next}</p>
        <details>
          <summary>Read prompt</summary>
          <blockquote>{guide.prompt}</blockquote>
        </details>
      </div>
      <div>
        <CopyText key={guide.prompt} text={guide.prompt} label="Copy prompt" />
      </div>
    </section>
  );
}
