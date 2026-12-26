import { LinkLabel } from "./linkLabel";
import { t, rich } from "./locales/publish";
import { t as fileText } from "./locales/files";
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

const methods = ["zip", "browser", "onclebob", "cli"] as const;

const downloads = [
  ["Windows", "win/Oncle%20Bob%20setup.exe"],
  ["macOS", "mac/Oncle%20Bob.zip"],
  ["Linux", "linux/onclebob.flatpakref"],
] as const;

export type DeployMethod = (typeof methods)[number];

export function getDeployMethod(value?: string | null): DeployMethod {
  return methods.find((id) => id === value) ?? "zip";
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
  const publishMethods = [
    {
      id: "zip",
      name: t("ZIP upload"),
      label: t("Drop"),
      use: t("Publish a finished site"),
    },
    {
      id: "browser",
      name: t("Browser editor"),
      label: t("Tinker"),
      use: t("Edit files online"),
    },
    {
      id: "onclebob",
      name: "Oncle Bob",
      label: t("Build"),
      use: t("Work in a desktop app"),
    },
    {
      id: "cli",
      name: "xmit CLI",
      label: t("Automate"),
      use: t("Use a terminal or CI"),
    },
  ] as const;

  return (
    <div
      class="publish-methods"
      role="group"
      aria-label={t("Publishing method")}
    >
      {publishMethods.map(({ id, name, label, use }) => (
        <button
          key={id}
          type="button"
          aria-label={name}
          aria-describedby={`publish-label-${id} use-${id}`}
          aria-pressed={selected === id}
          disabled={disabled}
          onClick={() => onSelect(id)}
        >
          <span class="publish-label" id={`publish-label-${id}`}>
            {label}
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
  section: "publish" | "dns" = "publish",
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
  const accessKey = user ? id : undefined;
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
                preview: t("Preview your site"),
                launch: t("Ready to launch?"),
                done: t("Site launched"),
              }[draft.step]
            : t("Choose how to publish")}
        </h1>
        <p class="publish-address">
          <strong>{address || t("Site #{id}", { id })}</strong>
          {teamId && ` · ${teamName || t("Team #{id}", { id: teamId })}`}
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
            <h2>{t("Edit your site in the browser")}</h2>
            <p>
              {rich(
                "Open a file to edit it, drop in a folder, or start with a sample page on an empty site. Save your changes, check the preview, then click {launch} when you’re ready.",
                {
                  launch: <strong>{fileText("Launch")}</strong>,
                },
              )}
            </p>
            <Link class="launch-primary" href={`${site}/files`}>
              <LinkLabel after="→">{t("Open editor")}</LinkLabel>
            </Link>
          </section>
        )}
        {method === "onclebob" && (
          <section class="publish-instructions">
            <h2>{t("Download Oncle Bob")}</h2>
            <p>
              {t(
                "Choose your operating system, then install the app and import your site folder.",
              )}
            </p>
            <div class="bob-downloads">
              {downloads.map(([os, path]) => (
                <a
                  key={os}
                  class="launch-outlined"
                  href={`https://onclebob.com/${path}`}
                  download
                  aria-label={t("Download Oncle Bob for {os}", { os })}
                >
                  <LinkLabel before="↓">
                    {os}
                    {os === "Linux" && " (Flatpak)"}
                  </LinkLabel>
                </a>
              ))}
            </div>
            <p>
              {rich(
                "Under {tab}, add a target with {provider} as the provider and {host} as the destination. Click {launch} and approve the API key request if prompted.",
                {
                  tab: <strong lang="en">Launch</strong>,
                  provider: <code>xmit.co</code>,
                  host: host ? <code>{host}</code> : t("your site’s domain"),
                  launch: <strong lang="en">Launch</strong>,
                },
              )}
            </p>
          </section>
        )}
        {method === "cli" && (
          <section class="publish-instructions publish-tip">
            <h2>{t("Deploy from your terminal or CI")}</h2>
            <Link
              class="launch-primary"
              href={publishGuide("cli", host || domain, teamId)}
            >
              <LinkLabel after="→">{t("Install and deploy")}</LinkLabel>
            </Link>
            {settings && (
              <p>
                {rich(
                  "Run {command} once on your computer. For CI, open {keys} and save a key as the {secret} secret.",
                  {
                    command: <code>xmit set-key</code>,
                    keys: (
                      <Link href={teamApiKeysUrl(settings.team)}>
                        {t("Team API keys")}
                      </Link>
                    ),
                    secret: <code>XMIT_KEY</code>,
                  },
                )}
              </p>
            )}
            {command && settings && (
              <>
                <p>
                  {rich("Replace {path} with your build output folder.", {
                    path: <code>dist/</code>,
                  })}
                </p>
                <pre>{command}</pre>
                <CopyText
                  key={command}
                  text={command}
                  label={t("Copy command")}
                />
                <p>
                  {settings.publishInstantly
                    ? t(
                        "This site goes live as soon as the CLI upload finishes.",
                      )
                    : t(
                        "Open {settings} and choose {uploads} to preview and launch this version.",
                        {
                          settings: t("Site settings"),
                          uploads: fileText("Uploads"),
                        },
                      )}
                </p>
              </>
            )}
          </section>
        )}
        {!draft && (
          <AgentPrompt key={method} method={method} host={validHost} />
        )}
        <p class="launch-docs">
          <Link href={site}>{t("Site settings")}</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
