import { Link } from "preact-router/match";
import { useState } from "preact/hooks";
import { useAccount } from "./account";
import { validateDomain } from "./domainChecker";
import { Footer } from "./footer";
import { Header } from "./header";
import { liveDomain } from "./launchConfirmation";
import { teamApiKeysUrl } from "./nativeAdmin";
import { AgentPrompt, CopyText } from "./publishPrompt";
import { PublishZip, type ZipDraft } from "./publishZip";
import { resourceResult, useResource } from "./resource";
import { getSiteDomains, request } from "./siteFilesApi";

const publishMethods = [
  {
    id: "zip",
    name: "ZIP upload",
    level: "Beginner",
    use: "Publish a finished site",
  },
  {
    id: "browser",
    name: "Browser editor",
    level: "Intermediate",
    use: "Edit files online",
  },
  {
    id: "onclebob",
    name: "Oncle Bob",
    level: "Advanced",
    use: "Work in a desktop app",
  },
  {
    id: "cli",
    name: "xmit CLI",
    level: "Expert",
    use: "Use a terminal or CI",
  },
] as const;

const downloads = [
  ["Windows", "win/Oncle%20Bob%20setup.exe"],
  ["macOS", "mac/Oncle%20Bob.zip"],
  ["Linux", "linux/onclebob.flatpakref"],
] as const;

export type DeployMethod = (typeof publishMethods)[number]["id"];

export function getDeployMethod(value?: string | null): DeployMethod {
  return publishMethods.find(({ id }) => id === value)?.id ?? "zip";
}

export function PublishMethods({
  selected,
  onSelect,
  disabled,
}: {
  selected: DeployMethod;
  onSelect: (method: DeployMethod) => void;
  disabled?: boolean;
}) {
  return (
    <div class="publish-methods" role="group" aria-label="Publishing method">
      {publishMethods.map(({ id, name, level, use }) => (
        <button
          key={id}
          type="button"
          aria-label={name}
          aria-describedby={`level-${id} use-${id}`}
          aria-pressed={selected === id}
          disabled={disabled}
          onClick={() => onSelect(id)}
        >
          <span class="publish-level" id={`level-${id}`}>
            {level}
          </span>
          <strong>{name}</strong>
          <span id={`use-${id}`}>{use}</span>
        </button>
      ))}
    </div>
  );
}

export function publishGuide(
  deploy: DeployMethod,
  domain?: string,
  team?: string,
  section = "publish",
) {
  const query = new URLSearchParams({ deploy });
  if (domain) query.set("domain", domain);
  if (team) query.set("team", team);
  return `/docs?${query}#${section}`;
}

interface PublishSettings {
  name: string;
  team: string;
  publishInstantly: boolean;
  canWrite: boolean;
}

export function PublishSite({
  id,
  domain,
  team,
  deploy,
}: {
  id: string;
  domain?: string;
  team?: string;
  deploy?: string;
}) {
  const { data: user } = resourceResult(useAccount().account);
  const site = `/admin/site/${encodeURIComponent(id)}`;
  const accessKey = user
    ? JSON.stringify([id, user.name, user.teams])
    : undefined;
  const [method, select] = useState(() => getDeployMethod(deploy));
  function chooseMethod(next: DeployMethod) {
    select(next);
    const url = new URL(location.href);
    if (next === "zip") url.searchParams.delete("deploy");
    else url.searchParams.set("deploy", next);
    history.replaceState(history.state, "", url);
  }
  const [uploading, setUploading] = useState(false);
  // Keep the exact upload on refresh, but start fresh on a new visit.
  const [saved, setSaved] = useState<ZipDraft | undefined>(
    () => history.state?.zipDraft,
  );
  const draft = saved?.id === id ? saved : undefined;
  function changeDraft(next?: ZipDraft) {
    setSaved(next);
    history.replaceState(
      { ...history.state, zipDraft: next?.step === "done" ? undefined : next },
      "",
    );
  }
  const { data: settings, error } = resourceResult(
    useResource(
      accessKey,
      async (signal): Promise<PublishSettings> =>
        (
          await request(`/api/web/sites/${encodeURIComponent(id)}`, { signal })
        ).json(),
    ),
  );
  const { data: domains } = resourceResult(
    useResource(accessKey, (signal) => getSiteDomains(id, signal)),
  );
  const teamId = settings?.team || team;
  const teamName = user?.teams.find((entry) => entry.id === teamId)?.name;
  // A site's display name can be changed independently of its domain.
  const host =
    domains?.find(({ name }) => name === domain)?.name ||
    domains?.find(({ name }) => name === settings?.name)?.name ||
    domains?.[0]?.name;
  const address = host || settings?.name || domain;
  const validHost = host && validateDomain(host).valid ? host : undefined;
  const command = validHost && `xmit ${validHost} dist/`;
  return (
    <div class="with-header">
      <Header />
      <main class="new-site publish-site">
        <h1>
          {draft
            ? {
                preview: "Preview your site",
                launch: "Ready to launch?",
                done: "Site launched",
              }[draft.step]
            : "Choose how to publish"}
        </h1>
        <p class="publish-address">
          <strong>{address || `Site #${id}`}</strong>
          {teamId && ` · ${teamName || `Team #${teamId}`}`}
        </p>
        {!draft && (
          <PublishMethods
            selected={method}
            onSelect={chooseMethod}
            disabled={uploading}
          />
        )}
        {method === "zip" && (
          <PublishZip
            key={id}
            id={id}
            draft={draft}
            changeDraft={changeDraft}
            onUploading={setUploading}
            canLaunch={user === null || error ? false : settings?.canWrite}
            liveHost={liveDomain(domains, host)?.name}
          />
        )}
        {method === "browser" && (
          <section class="publish-instructions">
            <h2>Edit your site in the browser</h2>
            <p>
              Open a file to edit it, drop in a folder, or start with a sample
              page on an empty site. Save your changes, check the preview, then
              click <strong>Launch</strong> when you’re ready.
            </p>
            <Link class="launch-primary" href={`${site}/files`}>
              Open editor →
            </Link>
          </section>
        )}
        {method === "onclebob" && (
          <section class="publish-instructions">
            <h2>Download Oncle Bob</h2>
            <p>
              Choose your operating system, then install the app and import your
              site folder.
            </p>
            <div class="bob-downloads">
              {downloads.map(([os, path]) => (
                <a
                  key={os}
                  class="launch-outlined"
                  href={`https://onclebob.com/${path}`}
                  download
                  aria-label={`Download Oncle Bob for ${os}`}
                >
                  <span aria-hidden="true">↓</span> {os}
                  {os === "Linux" && " (Flatpak)"}
                </a>
              ))}
            </div>
            <p>
              Under <strong>Launch</strong>, add a target with{" "}
              <code>xmit.co</code> as the provider and{" "}
              {host ? <code>{host}</code> : "your site’s domain"} as the
              destination. Click <strong>Launch</strong> and approve the API key
              request if prompted.
            </p>
          </section>
        )}
        {method === "cli" && (
          <section class="publish-instructions publish-tip">
            <h2>Deploy from your terminal or CI</h2>
            <Link
              class="launch-primary"
              href={publishGuide("cli", host || domain, teamId, "install")}
            >
              Install and deploy →
            </Link>
            {settings && (
              <p>
                Run <code>xmit set-key</code> once on your computer. For CI,
                open{" "}
                <Link href={teamApiKeysUrl(settings.team)}>Team API keys</Link>{" "}
                and save a key as the <code>XMIT_KEY</code> secret.
              </p>
            )}
            {command && settings && (
              <>
                <p>
                  Replace <code>dist/</code> with your build output folder.
                </p>
                <pre>{command}</pre>
                <CopyText key={command} text={command} label="Copy command" />
                <p>
                  {settings.publishInstantly
                    ? "This site goes live as soon as the CLI upload finishes."
                    : "Open Site settings and choose Uploads to preview and launch this version."}
                </p>
              </>
            )}
          </section>
        )}
        {!draft && (
          <AgentPrompt key={method} method={method} host={validHost} />
        )}
        <p class="launch-docs">
          <Link href={site}>Site settings</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
