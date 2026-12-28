import { LinkLabel } from "./linkLabel";
import type { ComponentChildren } from "preact";
import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useLayoutEffect, useState } from "preact/hooks";
import { getDomain } from "tldts";
import { useDomainSetup } from "./domainSetup";
import { ManualDNS, manualDNS } from "./manualDNS";
import { WildcardSetup } from "./wildcardSetup";
import { logError } from "./app";
import { teamApiKeysUrl, useAccount } from "./nativeAdmin";
import { resourceResult } from "./siteFiles";
import { DomainChecker, useDomainChecker } from "./domainChecker.tsx";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import { teamLabelText } from "./models.tsx";
import { getDeployMethod, PublishMethods, type DeployMethod } from "./publish";
import { t as admin } from "./locales/admin";
import { t as files } from "./locales/files";
import { t as publish } from "./locales/publish";
import { t, rich } from "./locales/docs";

function DocsSection({
  id,
  icon,
  title,
  children,
}: {
  id?: string;
  icon: string;
  title: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <section class="section" id={id}>
      <h2>
        <span aria-hidden="true">{icon}</span>
        <span>{title}</span>
      </h2>
      {children}
    </section>
  );
}

function CopiableCode({ children }: { children: string }) {
  return (
    <code
      class="clickable"
      onClick={() => navigator.clipboard.writeText(children).catch(logError)}
    >
      {children}
      <button aria-label={t("Copy to clipboard")}>📋</button>
    </code>
  );
}

function getInitialParams(url: string) {
  const params = new URL(url, window.location.origin).searchParams;
  return {
    domain: params.get("domain") || "",
    team: params.get("team") || undefined,
    wildcard: params.get("dns") === "wildcard",
    error: params.get("error"),
    deploy: getDeployMethod(params.get("deploy")),
    install: params.get("install") || "brew",
    configTab: params.get("configTab") || "404",
    configFormat: params.get("configFormat") === "json5" ? "json5" : "toml",
  } as const;
}

const tabIDs = ["dns", "publish", "config"] as const;
type DocsTab = (typeof tabIDs)[number];

function isCliAnchor(method: DeployMethod, hash: string) {
  return method === "cli" && (hash === "#api" || hash === "#upload");
}

export function Docs({ url }: { url: string }) {
  const initial = getInitialParams(url);
  const labels = {
    dns: t("Setup DNS"),
    publish: t("Publish"),
    config: t("Optional configuration"),
  };
  const hash = location.hash;
  const active =
    hash === "#config"
      ? "config"
      : hash === "#publish" || isCliAnchor(initial.deploy, hash)
        ? "publish"
        : "dns";

  function selectTab(id: DocsTab) {
    if (active !== id) route("/docs" + location.search + "#" + id);
  }

  return (
    <div class="with-header">
      <Header />
      <main className="docs">
        <h1>
          <span className="icon">📚</span>
          {t("Documentation")}
        </h1>
        <p class="docs-guides">
          <a href="https://xmit.dev/#guides" target="_blank" rel="noopener">
            <LinkLabel after="↗">{t("Read the guides")}</LinkLabel>
          </a>
        </p>
        <div class="tabs" role="tablist" aria-label={t("Documentation")}>
          {tabIDs.map((id, index) => (
            <button
              key={id}
              role="tab"
              id={"tab-" + id}
              class={active === id ? "active" : ""}
              aria-controls={id}
              aria-selected={active === id}
              tabIndex={active === id ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={(event) => {
                const keys: Record<string, number> = {
                  ArrowLeft: (index + tabIDs.length - 1) % tabIDs.length,
                  ArrowRight: (index + 1) % tabIDs.length,
                  Home: 0,
                  End: tabIDs.length - 1,
                };
                const next = tabIDs[keys[event.key]];
                if (!next) return;
                event.preventDefault();
                document.getElementById("tab-" + next)?.focus();
                selectTab(next);
              }}
            >
              {labels[id]}
            </button>
          ))}
        </div>
        <DocsContent
          key={url.split("#")[0]}
          initial={initial}
          active={active}
        />
      </main>
      <Footer />
    </div>
  );
}

function DocsContent({
  initial,
  active,
}: {
  initial: ReturnType<typeof getInitialParams>;
  active: DocsTab;
}) {
  const account = resourceResult(useAccount().account);
  const teams = account.data?.teams || [];
  const teamIDs = teams
    .map((team) => team.id)
    .sort((a, b) => Number(b) - Number(a));
  const [requestedTeam, setSelectedTeamID] = useState(initial.team);
  const selectedTeamID =
    requestedTeam && teamIDs.includes(requestedTeam)
      ? requestedTeam
      : teamIDs[0];
  const selectedTeam = teams.find((team) => team.id === selectedTeamID);
  const [installTab, setInstallTab] = useState(initial.install);
  const [configTab, setConfigTab] = useState(initial.configTab);
  const [configFormat, setConfigFormat] = useState(initial.configFormat);
  const [deployMethod, setDeployMethod] = useState<DeployMethod>(
    initial.deploy,
  );
  const usesSiteForm = deployMethod === "zip" || deployMethod === "browser";
  const domainState = useDomainChecker(initial.domain);
  const siteTeam = selectedTeamID ?? requestedTeam;
  const wildcardReturn =
    initial.wildcard &&
    !!initial.team &&
    initial.team === siteTeam &&
    initial.domain === domainState.trimmedDomain;
  const isLoading = account.data === undefined && !account.error;
  const hash = location.hash;
  const cliAnchor = isCliAnchor(deployMethod, hash);

  // Keep the address and guide choices when sharing or switching tabs.
  const params = new URLSearchParams();
  if (domainState.input) {
    params.set("domain", domainState.input);
  }
  if (requestedTeam && siteTeam) {
    params.set("team", siteTeam);
  }
  if (wildcardReturn) {
    params.set("dns", "wildcard");
    if (initial.error !== null) params.set("error", initial.error);
  }
  if (deployMethod !== "zip") {
    params.set("deploy", deployMethod);
  }
  if (deployMethod === "cli" && installTab !== "brew") {
    params.set("install", installTab);
  }
  if (configTab !== "404") {
    params.set("configTab", configTab);
  }
  if (configFormat !== "toml") {
    params.set("configFormat", configFormat);
  }
  const search = params.toString();
  const path = search ? "/docs?" + search : "/docs";
  useLayoutEffect(() => {
    if (
      location.pathname === "/docs" &&
      location.pathname + location.search !== path
    )
      history.replaceState(history.state, "", path + hash);
  }, [path, hash]);

  useLayoutEffect(() => {
    if (cliAnchor) {
      if (!isLoading) document.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      document
        .querySelector('.docs [role="tablist"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [hash, cliAnchor, isLoading]);

  const teamNumber = selectedTeamID ?? "<team-id>";

  // Parse domain to determine DNS instructions
  const { trimmedDomain, free: canSkipDNS } = domainState;
  const validDomain = domainState.domainStatus !== "Taken" && domainState.host;
  const existingSiteURL =
    domainState.match &&
    (trimmedDomain.endsWith(".localhost") &&
    location.hostname.endsWith(".localhost")
      ? `${location.protocol}//${trimmedDomain}${location.port ? `:${location.port}` : ""}`
      : `https://${trimmedDomain}`);
  // Discover the DNS provider even at the root. A separately delegated
  // subdomain also needs apex records in its own zone.
  const registeredDomain = validDomain ? getDomain(trimmedDomain) : null;
  const checkZone = active === "dns" && !canSkipDNS && registeredDomain;
  const { data: setup } = useDomainSetup(
    checkZone ? trimmedDomain : "",
    undefined,
    false,
  );
  const rootDomain = checkZone ? setup?.zone : registeredDomain;
  const manual = manualDNS(setup, trimmedDomain, selectedTeamID);
  const isZoneApex = trimmedDomain === rootDomain;
  const subdomainName =
    rootDomain && !isZoneApex
      ? trimmedDomain.slice(0, -rootDomain.length - 1)
      : "";
  const wwwName = subdomainName ? `www.${subdomainName}` : "www";

  // Format xmit command based on domain and team
  const xmitCommand = validDomain
    ? canSkipDNS && selectedTeamID
      ? `xmit ${trimmedDomain}@${teamNumber}`
      : `xmit ${trimmedDomain}`
    : "";
  const siteParams = new URLSearchParams({ deploy: deployMethod });
  if (domainState.input) siteParams.set("domain", domainState.input);
  if (siteTeam) siteParams.set("team", siteTeam);

  const render = {
    dns: renderDNS,
    publish: renderPublish,
    config: renderConfig,
  };
  return (
    <>
      {tabIDs.map((id) => (
        <div
          key={id}
          class="tab-content"
          role="tabpanel"
          id={id}
          aria-labelledby={"tab-" + id}
          hidden={id !== active}
          tabIndex={0}
        >
          {id === active && render[id]()}
        </div>
      ))}
    </>
  );

  function renderDNS() {
    return (
      <>
        <DocsSection icon="🌐" title={t("Choose a domain")}>
          <DomainChecker state={domainState} />
          {canSkipDNS && validDomain && (
            <p>{t("Free subdomains don’t need any DNS changes.")}</p>
          )}
          {!isLoading && !account.data && !canSkipDNS && (
            <p>{t("Sign in to get the DNS records for your team.")}</p>
          )}
        </DocsSection>

        {account.data && (
          <DocsSection icon="👥" title={t("Choose a team")}>
            {teamIDs.length > 0 ? (
              <>
                {teamIDs.map((teamID: string) => {
                  const team = teams.find((team) => team.id === teamID);
                  return (
                    <p key={teamID}>
                      <label>
                        <input
                          type="radio"
                          name="team"
                          value={teamID}
                          checked={selectedTeamID === teamID}
                          onChange={() => setSelectedTeamID(teamID)}
                        />{" "}
                        {teamLabelText(teamID, team?.name)}
                      </label>
                    </p>
                  );
                })}
                <p>
                  <Link href="/admin">{t("Manage teams")}</Link>.
                </p>
              </>
            ) : (
              <p>
                {t("You don’t have any teams yet.")}{" "}
                <Link href="/admin">{t("Manage teams")}</Link>.
              </p>
            )}
          </DocsSection>
        )}
        {!canSkipDNS && validDomain && (
          <DocsSection icon="📇" title={t("Configure DNS")}>
            {isLoading || (checkZone && !setup) ? (
              <p>{t("Loading…")}</p>
            ) : (
              <>
                {!rootDomain && (
                  <p>
                    {t(
                      "Enter a domain above to see DNS configuration instructions.",
                    )}
                  </p>
                )}
                {rootDomain && (
                  <>
                    {manual ? (
                      <ManualDNS
                        setup={manual}
                        onChangeHost={domainState.setInput}
                      />
                    ) : (
                      <ul>
                        {isZoneApex ? (
                          <li>
                            {rich(
                              "For the zone apex, create an {alias} or {aname} record.",
                              {
                                alias: <strong>ALIAS</strong>,
                                aname: <strong>ANAME</strong>,
                              },
                            )}
                            <pre>{`@ ALIAS ${teamNumber}.xmit.co.`}</pre>
                            {rich(
                              "On Cloudflare, use a DNS-only {cname} at {root} in place of {alias}. Cloudflare flattens it automatically.",
                              {
                                cname: <strong>CNAME</strong>,
                                root: <code>@</code>,
                                alias: <strong>ALIAS</strong>,
                              },
                            )}
                          </li>
                        ) : (
                          <li>
                            {rich(
                              "For the subdomain, create a {cname} record.",
                              {
                                cname: <strong>CNAME</strong>,
                              },
                            )}
                            <pre>{`${subdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                          </li>
                        )}
                        {!trimmedDomain.startsWith("www.") && (
                          <li>
                            {rich(
                              "For its {www} subdomain, create a {cname} record.",
                              {
                                www: <code>www</code>,
                                cname: <strong>CNAME</strong>,
                              },
                            )}
                            <pre>{`${wwwName} CNAME ${teamNumber}.xmit.co.`}</pre>
                          </li>
                        )}
                        {isZoneApex && (
                          <li>
                            {rich(
                              "Create a {txt} record to establish ownership.",
                              {
                                txt: <strong>TXT</strong>,
                              },
                            )}
                            <pre>{`@ TXT "xmit=${teamNumber}"`}</pre>
                          </li>
                        )}
                      </ul>
                    )}
                    {!isZoneApex && !manual && (
                      <p>
                        {t(
                          "Choose DNS only (no proxy) and disable CNAME flattening so xmit can verify your subdomain.",
                        )}
                      </p>
                    )}
                    <WildcardSetup
                      key={`${trimmedDomain}/${selectedTeamID}`}
                      host={trimmedDomain}
                      subdomain={subdomainName}
                      target={manual?.target}
                      team={selectedTeamID}
                      canWrite={!!account.data?.canWrite}
                      deploy={deployMethod}
                      returning={wildcardReturn}
                      cancelled={wildcardReturn && initial.error !== null}
                    />
                  </>
                )}
              </>
            )}
          </DocsSection>
        )}
        {validDomain && (
          <p>
            <Link class="docs-next" href={path + "#publish"}>
              <LinkLabel after="→">{t("Publish")}</LinkLabel>
            </Link>
          </p>
        )}
      </>
    );
  }

  function renderPublish() {
    return (
      <>
        <DocsSection icon="🚀" title={publish("Choose how to publish")}>
          <PublishMethods
            selected={deployMethod}
            onSelect={(method) => {
              if (cliAnchor)
                history.replaceState(history.state, "", path + "#publish");
              setDeployMethod(method);
            }}
          />
          {existingSiteURL && (
            <p class="publish-address">
              <a href={existingSiteURL} target="_blank" rel="noopener">
                {existingSiteURL}
              </a>
            </p>
          )}
        </DocsSection>
        {usesSiteForm && (
          <DocsSection
            id={deployMethod}
            icon={deployMethod === "zip" ? "📦" : "✏️"}
            title={
              deployMethod === "zip"
                ? t("Upload a ZIP")
                : t("Edit in the browser")
            }
          >
            {deployMethod === "zip" ? (
              <ol class="publish-steps">
                <li>
                  {rich(
                    "Zip the folder containing {index} or its contents. Include the whole site, even when updating it. The ZIP can be up to 100 MB.",
                    { index: <code>index.html</code> },
                  )}
                </li>
                <li>
                  {rich(
                    "Choose a site address, then drop your ZIP into {upload}. This saves a private draft.",
                    { upload: <strong>{publish("ZIP upload")}</strong> },
                  )}
                </li>
                <li>
                  {rich(
                    "Click {preview} to check your pages and links. Return to xmit and click {launch} to replace the live site.",
                    {
                      preview: <strong>{files("Open preview")}</strong>,
                      launch: <strong>{publish("Launch site")}</strong>,
                    },
                  )}
                </li>
              </ol>
            ) : (
              <ol class="publish-steps">
                <li>
                  {rich("Choose a site address, then click {editor}.", {
                    editor: <strong>{publish("Open editor")}</strong>,
                  })}
                </li>
                <li>
                  {t(
                    "Drop in a folder, edit existing files or start with a sample page.",
                  )}
                </li>
                <li>
                  {rich(
                    "Save your changes, click {preview} to check them and choose {launch} when you’re ready.",
                    {
                      preview: <strong>{files("Preview")}</strong>,
                      launch: <strong>{files("Launch")}</strong>,
                    },
                  )}
                </li>
              </ol>
            )}
            <Link class="launch-primary" href={`/admin/new?${siteParams}`}>
              {publish("Publish a site")}
            </Link>
          </DocsSection>
        )}
        {deployMethod === "onclebob" && (
          <DocsSection id="onclebob" icon="🖥️" title={t("Set up Oncle Bob")}>
            <ol class="publish-steps">
              <li>
                {rich(
                  "{download}, then create a project or import your site folder.",
                  {
                    download: (
                      <a
                        href="https://onclebob.com/"
                        target="_blank"
                        rel="noopener"
                      >
                        {t("Download Oncle Bob")}
                      </a>
                    ),
                  },
                )}
              </li>
              <li>
                {rich(
                  "Under {launch}, add a target. Use {provider} as the hosting provider and {host} as the domain.",
                  {
                    launch: <strong lang="en">Launch</strong>,
                    provider: <code>xmit.co</code>,
                    host: validDomain ? (
                      <code>{trimmedDomain}</code>
                    ) : (
                      t("your site’s hostname")
                    ),
                  },
                )}
              </li>
              <li>
                {rich(
                  "Choose {launch}. If Bob asks for an API key, open the request in your browser and choose {personal} or {team} under {issue}. Approve the request, then return to Bob.",
                  {
                    launch: <strong lang="en">Launch</strong>,
                    personal: <strong>{admin("Personal account")}</strong>,
                    team: selectedTeam ? (
                      <strong>
                        {selectedTeam.name ||
                          admin("Team #{id}", { id: selectedTeam.id })}
                      </strong>
                    ) : (
                      t("a team")
                    ),
                    issue: <strong>{admin("Issue key for")}</strong>,
                  },
                )}
              </li>
            </ol>
          </DocsSection>
        )}
        {deployMethod === "cli" && (
          <DocsSection
            id="install"
            icon="📥"
            title={rich("Install {cli}", { cli: <code>xmit</code> })}
          >
            {xmitCommand && !isLoading && (
              <p>
                {rich("Already installed? {key} or {skip}.", {
                  key: <a href="#api">{t("Set an API key")}</a>,
                  skip: <a href="#upload">{t("skip to the upload command")}</a>,
                })}
              </p>
            )}
            <div className="tabs">
              <button
                className={installTab === "brew" ? "active" : ""}
                onClick={() => setInstallTab("brew")}
              >
                brew (Mac)
              </button>
              <button
                className={installTab === "go" ? "active" : ""}
                onClick={() => setInstallTab("go")}
              >
                go
              </button>
              <button
                className={installTab === "npm-project" ? "active" : ""}
                onClick={() => setInstallTab("npm-project")}
              >
                {t("npm (in your project)")}
              </button>
              <button
                className={installTab === "npm-global" ? "active" : ""}
                onClick={() => setInstallTab("npm-global")}
              >
                {t("npm (global)")}
              </button>
              <button
                className={installTab === "archive" ? "active" : ""}
                onClick={() => setInstallTab("archive")}
              >
                {t("archive")}
              </button>
            </div>
            <div className="tab-content">
              {installTab === "brew" && (
                <ul>
                  <li>
                    {rich("Install {brew} if you haven’t already.", {
                      brew: <a href="https://brew.sh/">brew</a>,
                    })}
                  </li>
                  <li>
                    {rich("Run {command}.", {
                      command: (
                        <CopiableCode>
                          brew install xmit-dev/tap/xmit
                        </CopiableCode>
                      ),
                    })}
                  </li>
                </ul>
              )}
              {installTab === "go" && (
                <ul>
                  <li>
                    {rich("Install with {command}.", {
                      command: (
                        <CopiableCode>
                          go install github.com/xmit-dev/xmit@latest
                        </CopiableCode>
                      ),
                    })}
                  </li>
                  <li>
                    {rich("Make sure your {path} includes {bin}.", {
                      path: <code>PATH</code>,
                      bin: <code>$(go env GOPATH)/bin</code>,
                    })}
                  </li>
                </ul>
              )}
              {installTab === "archive" && (
                <ul>
                  <li>
                    {rich("Download xmit from the {release}.", {
                      release: (
                        <a href="https://github.com/xmit-dev/xmit/releases/latest">
                          {t("latest release")}
                        </a>
                      ),
                    })}
                  </li>
                  <li>
                    {rich("Place the {binary} binary in your {path}.", {
                      binary: <code>xmit</code>,
                      path: <code>PATH</code>,
                    })}
                  </li>
                </ul>
              )}
              {installTab === "npm-project" && (
                <ul>
                  <li>
                    {rich("Add a dependency with {command}.", {
                      command: (
                        <CopiableCode>
                          npm install --save-dev @xmit.co/xmit
                        </CopiableCode>
                      ),
                    })}
                  </li>
                  <li>
                    {rich(
                      "Create a {deploy} script in {file}. This example runs a build script first.",
                      {
                        deploy: <code>deploy</code>,
                        file: <code>package.json</code>,
                      },
                    )}
                    <pre>
                      {xmitCommand
                        ? `{\n  "scripts": {\n    "deploy":  "npm run build && ${xmitCommand}"\n  }\n}`
                        : '{\n  "scripts": {\n    "deploy":  "npm run build && xmit example.com"\n  }\n}'}
                    </pre>
                  </li>
                  <li>
                    {rich("Run {command}.", {
                      command: <CopiableCode>npm run deploy</CopiableCode>,
                    })}
                  </li>
                </ul>
              )}
              {installTab === "npm-global" && (
                <p>
                  {rich("Install with {command}.", {
                    command: (
                      <CopiableCode>
                        npm install --global @xmit.co/xmit
                      </CopiableCode>
                    ),
                  })}
                </p>
              )}
            </div>
          </DocsSection>
        )}
        {deployMethod === "cli" && !isLoading && (
          <>
            <DocsSection id="api" icon="🔑" title={t("Set an API key")}>
              <p>
                {rich(
                  "On your own computer, create a {key} and run {command}. Enter the key when prompted to keep it out of your shell history and terminal output. A personal key works across your teams.",
                  {
                    key: (
                      <Link href="/admin/user#api-keys">
                        {t("personal API key")}
                      </Link>
                    ),
                    command: (
                      <CopiableCode>
                        {installTab === "npm-project"
                          ? "npx xmit set-key"
                          : "xmit set-key"}
                      </CopiableCode>
                    ),
                  },
                )}
              </p>
              <p>
                {selectedTeam
                  ? rich("For CI and shared deployments, open {keys}.", {
                      keys: (
                        <Link href={teamApiKeysUrl(selectedTeam.id)}>
                          {admin("Team API keys for {team}", {
                            team:
                              selectedTeam.name ||
                              admin("Team #{id}", { id: selectedTeam.id }),
                          })}
                        </Link>
                      ),
                    })
                  : rich(
                      "For CI and shared deployments, go to {admin} and choose {keys} under your team.",
                      {
                        admin: <Link href="/admin">{admin("Admin")}</Link>,
                        keys: <strong>{admin("Team API keys")}</strong>,
                      },
                    )}{" "}
                {rich(
                  "Create a key and store it as the {variable} environment variable.",
                  { variable: <code>XMIT_KEY</code> },
                )}
              </p>
            </DocsSection>
            <DocsSection id="upload" icon="📦" title={t("Upload your site")}>
              <p>
                {validDomain && !canSkipDNS
                  ? rich("You’ve already {key} and {dns}.", {
                      key: <a href="#api">{t("provisioned an API key")}</a>,
                      dns: <a href={path + "#dns"}>{t("configured DNS")}</a>,
                    })
                  : rich("You’ve already {key}.", {
                      key: <a href="#api">{t("provisioned an API key")}</a>,
                    })}
              </p>
              <ul>
                <li>
                  {rich(
                    "Upload your project with {command} in the root of your site hierarchy (or, if it’s called {dist}, its parent directory). To specify a directory, pass a second argument, like {example}.",
                    {
                      command: (
                        <CopiableCode>
                          {xmitCommand || "xmit example.com"}
                        </CopiableCode>
                      ),
                      dist: <code>dist</code>,
                      example: <code>example/</code>,
                    },
                  )}
                </li>
                <li>
                  {t(
                    "By default, uploads are launched automatically. If you’ve turned that off, visit your site’s admin page to launch the upload.",
                  )}
                </li>
              </ul>
            </DocsSection>
          </>
        )}
      </>
    );
  }

  function renderConfig() {
    return (
      <>
        <DocsSection icon="⚙️" title={t("Choose a file format")}>
          <div class="docs-formats">
            <button
              className={configFormat === "toml" ? "active" : ""}
              aria-pressed={configFormat === "toml"}
              onClick={() => setConfigFormat("toml")}
            >
              TOML
            </button>
            <button
              className={configFormat === "json5" ? "active" : ""}
              aria-pressed={configFormat === "json5"}
              onClick={() => setConfigFormat("json5")}
            >
              JSON5
            </button>
          </div>
          <p>
            {rich(
              "To configure your site, create a file called {file} in the uploaded directory (in {public} for Vite).",
              {
                file: (
                  <code>
                    {configFormat === "toml" ? "xmit.toml" : "xmit.json"}
                  </code>
                ),
                public: <code>public</code>,
              },
            )}
          </p>
          {configFormat === "json5" ? (
            <p>
              {rich(
                "The {format} format supports comments, trailing commas, single-quoted strings, and unquoted keys.",
                {
                  format: (
                    <a href="https://json5.org/" target="_blank">
                      JSON5
                    </a>
                  ),
                },
              )}
            </p>
          ) : (
            <p>
              <a href="https://toml.io/" target="_blank">
                {t("Learn more about TOML syntax")}
              </a>
              .
            </p>
          )}
        </DocsSection>
        <DocsSection icon="📄" title={t("Configuration examples")}>
          <div className="tabs">
            <button
              className={configTab === "404" ? "active" : ""}
              onClick={() => setConfigTab("404")}
            >
              {t("Custom 404")}
            </button>
            <button
              className={configTab === "headers" ? "active" : ""}
              onClick={() => setConfigTab("headers")}
            >
              {t("Custom headers")}
            </button>
            <button
              className={configTab === "redirects" ? "active" : ""}
              onClick={() => setConfigTab("redirects")}
            >
              {t("Redirects")}
            </button>
            <button
              className={configTab === "spa" ? "active" : ""}
              onClick={() => setConfigTab("spa")}
            >
              SPA
            </button>
            <button
              className={configTab === "form2mail" ? "active" : ""}
              onClick={() => setConfigTab("form2mail")}
            >
              Form2Mail
            </button>
            <button
              className={configTab === "indieauth" ? "active" : ""}
              onClick={() => setConfigTab("indieauth")}
            >
              IndieAuth
            </button>
          </div>
          <div className="tab-content">
            {configTab === "spa" && (
              <>
                <p>
                  {t(
                    "Use this setting for single-page applications (SPAs) where every path without a matching file should serve the same page. A regular one-page website doesn’t need it.",
                  )}
                </p>
                <pre>
                  {configFormat === "toml"
                    ? 'fallback = "index.html"'
                    : "{ fallback: 'index.html' }"}
                </pre>
              </>
            )}
            {configTab === "404" && (
              <pre>
                {configFormat === "toml"
                  ? '404 = "404.html"'
                  : "{ '404': '404.html' }"}
              </pre>
            )}
            {configTab === "headers" && (
              <pre>
                {configFormat === "toml"
                  ? `[[headers]] # ${t("cache assets for a year")}
name = "cache-control"
value = "public, max-age=31536000"
on = "^/assets/"

[[headers]] # ${t("add CORS")}
name = "access-control-allow-origin"
value = "*"

[[headers]] # ${t("unset referrer-policy")}
name = "referrer-policy"`
                  : `{
  headers: [
    // ${t("cache assets for a year")}
    { name: 'cache-control', value: 'public, max-age=31536000', on: '^/assets/' },
    // ${t("add CORS")}
    { name: 'access-control-allow-origin', value: '*' },
    // ${t("unset referrer-policy")}
    { name: 'referrer-policy' },
  ],
}`}
              </pre>
            )}
            {configTab === "redirects" && (
              <>
                <pre>
                  {configFormat === "toml"
                    ? '[[redirects]]\nfrom = "^/login$"\nto = "https://login.acme.com"\n\n[[redirects]]\nfrom = "^/new/(.*)"\nto = "/$1"\npermanent = true'
                    : `{
  redirects: [
    { from: '^/login$', to: 'https://login.acme.com' },
    { from: '^/new/(.*)', to: '/$1', permanent: true },
  ],
}`}
                </pre>
                <p>
                  {rich(
                    "Redirects match only the path and pass the query string through. For example, {from} redirects to {to}. If the destination already has query parameters, xmit appends the incoming ones.",
                    {
                      from: <code>/new/page?foo=bar</code>,
                      to: <code>/page?foo=bar</code>,
                    },
                  )}
                </p>
              </>
            )}
            {configTab === "form2mail" && (
              <>
                <p>
                  {t("Receive form submissions by email without backend code.")}
                </p>
                <pre>
                  {configFormat === "toml"
                    ? '[[forms]]\nfrom = "/contact"\nto = "you@example.com"\nthen = "/thank-you"'
                    : `{
  forms: [
    { from: '/contact', to: 'you@example.com', then: '/thank-you' },
  ],
}`}
                </pre>
                <p>
                  <a
                    href="https://nothing.pcarrier.com/posts/form2mail/"
                    target="_blank"
                  >
                    {t("Learn how to configure and use Form2Mail")}
                  </a>
                  .
                </p>
              </>
            )}
            {configTab === "indieauth" && (
              <>
                <p>
                  {rich(
                    "Your site is an {indieAuth} identity by default. Members of its team can sign in to IndieAuth clients with the site’s URL and approve sign-ins with their xmit passkey. This section supplies data for the {profile} and {email} scopes. All fields are optional.",
                    {
                      indieAuth: (
                        <a
                          href="https://indieauth.spec.indieweb.org/"
                          target="_blank"
                        >
                          IndieAuth
                        </a>
                      ),
                      profile: <code>profile</code>,
                      email: <code>email</code>,
                    },
                  )}
                </p>
                <pre>
                  {configFormat === "toml"
                    ? '[indieauth]\nname = "Alice"\nphoto = "https://example.com/me.jpg"\nemail = "alice@example.com"'
                    : `{
  indieauth: {
    name: 'Alice',
    photo: 'https://example.com/me.jpg',
    email: 'alice@example.com',
  },
}`}
                </pre>
                <p>
                  {t(
                    "To disable IndieAuth for the site, including discovery headers and sign-ins, use this setting.",
                  )}
                </p>
                <pre>
                  {configFormat === "toml"
                    ? "[indieauth]\ndisable = true"
                    : `{ indieauth: { disable: true } }`}
                </pre>
                <p>
                  {rich(
                    "You can then advertise another IndieAuth provider with a custom {header} header or a {element} element in your HTML. Learn more in the {announcement}.",
                    {
                      header: <code>link</code>,
                      element: (
                        <code>&lt;link rel="authorization_endpoint"&gt;</code>
                      ),
                      announcement: (
                        <a
                          href="https://xmit.dev/posts/indieauth/"
                          target="_blank"
                        >
                          {t("IndieAuth announcement")}
                        </a>
                      ),
                    },
                  )}
                </p>
              </>
            )}
          </div>
        </DocsSection>
      </>
    );
  }
}
