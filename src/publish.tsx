import { Link } from "preact-router/match";
import { useAccount } from "./account";
import { Footer } from "./footer";
import { Header } from "./header";
import { resourceResult } from "./resource";

export const publishMethods = [
  {
    id: "browser",
    name: "Browser editor",
    description:
      "Drop in a folder or start with a sample page, then preview and publish.",
    action: "Open editor",
  },
  {
    id: "onclebob",
    name: "Oncle Bob",
    description: "Build, preview, and publish your site from a desktop app.",
    action: "Download and set up",
  },
  {
    id: "cli",
    name: "xmit CLI",
    description: "Deploy your build output from a terminal or CI.",
    action: "Install and deploy",
  },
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
  const destinations = {
    browser: `${site}/files`,
    onclebob: publishGuide("onclebob", domain, team, "onclebob"),
    cli: publishGuide("cli", domain, team, "install"),
  };
  return (
    <div class="with-header">
      <Header />
      <main class="new-site publish-site">
        <h1>Choose how to publish</h1>
        <p class="publish-address">
          <strong>{domain || `Site #${id}`}</strong>
          {team && ` · ${teamName || `Team #${team}`}`}
        </p>
        <div class="publish-methods">
          {publishMethods.map(({ id: method, name, description, action }) => (
            <Link key={method} href={destinations[method]}>
              <strong>{name}</strong>
              <span>{description}</span>
              <b>
                {action} <span aria-hidden="true">→</span>
              </b>
            </Link>
          ))}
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
