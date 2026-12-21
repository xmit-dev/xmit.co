import { Link } from "preact-router/match";
import { useAccount } from "./account";
import { validateDomain } from "./domainChecker";
import { Footer } from "./footer";
import { Header } from "./header";
import { CopyText, PublishZip } from "./publishZip";
import { resourceResult, useResource } from "./resource";
import { getSiteDomains, request } from "./siteFilesApi";

export const publishMethods = [
  {
    id: "browser",
    name: "Browser editor",
    description:
      "For a first site or quick edits. Start with a sample page or drop in a folder. No setup needed.",
    action: "Open editor",
  },
  {
    id: "onclebob",
    name: "Oncle Bob",
    description:
      "For local projects. Download the desktop app to preview and publish without a terminal.",
  },
  {
    id: "cli",
    name: "xmit CLI",
    description:
      "For developers. Deploy from a terminal or automate publishing in your CI pipeline.",
    action: "Install and deploy",
  },
] as const;

const downloads = [
  ["Windows", "win/Oncle%20Bob%20setup.exe"],
  ["macOS", "mac/Oncle%20Bob.zip"],
  ["Linux", "linux/onclebob.flatpakref"],
] as const;

export type DeployMethod = (typeof publishMethods)[number]["id"];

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

export function PublishSite({
  id,
  domain,
  team,
}: {
  id: string;
  domain?: string;
  team?: string;
}) {
  const { data: user } = resourceResult(useAccount().account);
  const site = `/admin/site/${encodeURIComponent(id)}`;
  const { data: settings } = resourceResult(
    useResource(
      id,
      async (
        signal,
      ): Promise<{ name: string; team: string; publishInstantly: boolean }> =>
        (
          await request(`/api/web/sites/${encodeURIComponent(id)}`, { signal })
        ).json(),
    ),
  );
  const { data: domains } = resourceResult(
    useResource(id, (signal) => getSiteDomains(id, signal)),
  );
  const teamId = settings?.team || team;
  const teamName = user?.teams.find((entry) => entry.id === teamId)?.name;
  // A site's display name can be changed independently of its domain.
  const host =
    domains?.find(({ name }) => name === settings?.name)?.name ||
    domains?.[0]?.name;
  const address = host || settings?.name || domain;
  const command =
    host && validateDomain(host).valid ? `xmit ${host} dist/` : undefined;
  const destinations = {
    browser: `${site}/files`,
    cli: publishGuide("cli", host || domain, teamId, "install"),
  };
  return (
    <div class="with-header">
      <Header />
      <main class="new-site publish-site">
        <h1>Choose how to publish</h1>
        <p class="publish-address">
          <strong>{address || `Site #${id}`}</strong>
          {teamId && ` · ${teamName || `Team #${teamId}`}`}
        </p>
        <PublishZip key={id} id={id} />
        <h2>Other ways to publish</h2>
        <div class="publish-methods">
          {publishMethods.map((method) => {
            const details = (
              <>
                <strong>{method.name}</strong>
                <span>{method.description}</span>
              </>
            );
            return method.id === "onclebob" ? (
              <div key={method.id}>
                {details}
                <div class="bob-downloads">
                  {downloads.map(([os, path]) => (
                    <a
                      key={os}
                      href={`https://onclebob.com/${path}`}
                      download
                      title={os === "Linux" ? "Linux (Flatpak)" : undefined}
                      aria-label={`Download Oncle Bob for ${os}${os === "Linux" ? " (Flatpak)" : ""}`}
                    >
                      <span aria-hidden="true">↓</span> {os}
                    </a>
                  ))}
                </div>
              </div>
            ) : (
              <Link key={method.id} href={destinations[method.id]}>
                {details}
                <b>
                  {method.action} <span aria-hidden="true">→</span>
                </b>
              </Link>
            );
          })}
        </div>
        {host && (
          <details class="publish-tip">
            <summary>How do I connect Oncle Bob to this site?</summary>
            <p>
              Import your site folder into Oncle Bob. Under{" "}
              <strong>Launch</strong>, add a target with <code>xmit.co</code> as
              the provider and <code>{host}</code> as the domain. Click{" "}
              <strong>Launch</strong> and approve the API key request if
              prompted.
            </p>
          </details>
        )}
        {command && settings && (
          <details class="publish-tip">
            <summary>
              Already have the CLI? Show this site’s deploy command
            </summary>
            <p>
              Run <code>xmit set-key</code> once on your computer. In CI, store
              a team API key as the <code>XMIT_KEY</code> secret. Replace{" "}
              <code>dist/</code> with your build output folder.
            </p>
            <pre>{command}</pre>
            <CopyText key={command} text={command} label="Copy command" />
            <p>
              {settings.publishInstantly
                ? "This site goes live as soon as the CLI upload finishes."
                : "Open Site settings and choose Uploads to preview and launch this version."}
            </p>
          </details>
        )}
        <p class="launch-docs">
          You can switch methods at any time.{" "}
          <Link href={site}>Site settings</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
