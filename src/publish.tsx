import { Link } from "preact-router/match";
import { useAccount } from "./account";
import { Footer } from "./footer";
import { Header } from "./header";
import { PublishZip } from "./publishZip";
import { resourceResult, useResource } from "./resource";
import { getFileSite } from "./siteFilesApi";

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
  const teamName = user?.teams.find((entry) => entry.id === team)?.name;
  const site = `/admin/site/${encodeURIComponent(id)}`;
  const { data: fileSite } = resourceResult(
    useResource(id, (signal) => getFileSite(id, signal)),
  );
  const address = fileSite?.name || domain;
  const destinations = {
    browser: `${site}/files`,
    cli: publishGuide("cli", address, team, "install"),
  };
  return (
    <div class="with-header">
      <Header />
      <main class="new-site publish-site">
        <h1>Choose how to publish</h1>
        <p class="publish-address">
          <strong>{address || `Site #${id}`}</strong>
          {team && ` · ${teamName || `Team #${team}`}`}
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
        <p class="launch-docs">
          You can switch methods at any time.{" "}
          <Link href={site}>Site settings</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
