import { Link } from "preact-router/match";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import tlds from "tlds";
import { logError } from "./app";
import { teamApiKeysUrl, useAccount } from "./nativeAdmin";
import { resourceResult } from "./siteFiles";
import {
  DomainChecker,
  freeDomainSuffixes,
  useDomainChecker,
} from "./domainChecker.tsx";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import { teamLabelText } from "./models.tsx";
import { getDeployMethod, PublishMethods, type DeployMethod } from "./publish";
import { t as admin } from "./locales/admin";
import { t as files } from "./locales/files";
import { t as publish } from "./locales/publish";
import { t, rich } from "./locales/docs";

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

const guideSections: Record<string, DeployMethod> = {
  "#zip": "zip",
  "#browser": "browser",
  "#onclebob": "onclebob",
  "#install": "cli",
  "#api": "cli",
  "#upload": "cli",
};

function getInitialParams(url: string) {
  const params = new URL(url, window.location.origin).searchParams;
  return {
    domain: params.get("domain") || "",
    team: params.get("team") || undefined,
    deploy: getDeployMethod(
      params.get("deploy") ?? guideSections[location.hash],
    ),
    install: params.get("install") || "brew",
    configTab: params.get("configTab") || "404",
    configFormat: params.get("configFormat") === "json5" ? "json5" : "toml",
  } as const;
}

export function Docs({ url }: { url: string }) {
  return <DocsPage key={url} initial={getInitialParams(url)} />;
}

function DocsPage({
  initial,
}: {
  initial: ReturnType<typeof getInitialParams>;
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
  const domainState = useDomainChecker(initial.domain, !!account.data);
  const pendingFragment = useRef(window.location.hash);
  const isLoading = account.data === undefined && !account.error;

  // Update URL when state changes
  useLayoutEffect(() => {
    const params = new URLSearchParams();
    if (domainState.trimmedDomain) {
      params.set("domain", domainState.trimmedDomain);
    }
    if (requestedTeam) {
      params.set("team", selectedTeamID ?? requestedTeam);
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
    const section = guideSections[location.hash];
    const hash =
      section && section !== deployMethod ? "#publish" : location.hash;
    const newUrl = `/docs${search ? `?${search}` : ""}${hash}`;
    if (window.location.pathname === "/docs") {
      window.history.replaceState(window.history.state, "", newUrl);
    }
  }, [
    domainState.trimmedDomain,
    selectedTeamID,
    requestedTeam,
    deployMethod,
    installTab,
    configTab,
    configFormat,
  ]);

  useLayoutEffect(() => {
    const fragment = pendingFragment.current;
    if (isLoading || !fragment) return;
    pendingFragment.current = "";

    let id: string;
    try {
      id = decodeURIComponent(fragment.slice(1));
    } catch {
      return;
    }

    // The router uses history.pushState, so fragment navigation needs a scroll
    // after the account-dependent sections have rendered.
    const frame = requestAnimationFrame(() => {
      if (window.location.hash === fragment)
        document.getElementById(id)?.scrollIntoView();
    });
    return () => cancelAnimationFrame(frame);
  }, [isLoading]);

  const teamNumber = selectedTeamID ?? "<team-id>";

  // Parse domain to determine DNS instructions
  const { trimmedDomain, domainMode } = domainState;
  const canSkipDNS = freeDomainSuffixes.some((suffix) =>
    trimmedDomain.endsWith(suffix),
  );
  const validDomain = domainState.domainValidation.valid && trimmedDomain;
  const siteURL =
    validDomain &&
    (trimmedDomain.endsWith(".localhost") &&
    location.hostname.endsWith(".localhost")
      ? `${location.protocol}//${trimmedDomain}${location.port ? `:${location.port}` : ""}`
      : `https://${trimmedDomain}`);
  const parts = trimmedDomain.split(".");

  // Find matching TLD by checking all possible suffixes (longest first)
  let matchedTld = null;
  for (let i = 1; i < parts.length; i++) {
    const suffix = parts.slice(-i).join(".");
    if (tlds.includes(suffix)) {
      matchedTld = suffix;
    }
  }

  // Determine if this is a zone apex (root domain) or subdomain
  const tldPartCount = matchedTld ? matchedTld.split(".").length : 1;
  const minPartsForApex = tldPartCount + 1; // domain + TLD (e.g., "pcarrier" + "co.uk" = 2 parts)
  const isZoneApex =
    parts.length === minPartsForApex && trimmedDomain.length > 0;
  // isWWW is true for any domain starting with www.
  const isWWW = trimmedDomain.startsWith("www.");
  const isSubdomain = parts.length > minPartsForApex && !isWWW;
  // For subdomains, extract everything before the root domain (e.g., "hello.foo" from "hello.foo.pcarrier.co.uk")
  const subdomainName = isSubdomain
    ? parts.slice(0, parts.length - minPartsForApex).join(".")
    : "";
  const wwwSubdomainName = isWWW
    ? parts.slice(0, parts.length - minPartsForApex).join(".")
    : "";
  const note = (
    <p>
      {t(
        "For multiple sites on subdomains, you can use these records instead.",
      )}
      <pre>
        {isZoneApex && `@ ALIAS ${teamNumber}.xmit.co.\n`}
        {`* CNAME ${teamNumber}.xmit.co.\n@ TXT "xmit=${teamNumber}"`}
      </pre>
    </p>
  );

  // Format xmit command based on domain and team
  const xmitCommand = validDomain
    ? canSkipDNS && selectedTeamID
      ? `xmit ${trimmedDomain}@${teamNumber}`
      : `xmit ${trimmedDomain}`
    : "";
  const siteParams = new URLSearchParams({ deploy: deployMethod });
  if (trimmedDomain) siteParams.set("domain", trimmedDomain);
  const siteTeam = selectedTeamID ?? requestedTeam;
  if (siteTeam) siteParams.set("team", siteTeam);

  return (
    <div class="with-header">
      <Header />
      <main className="docs">
        <h1>
          <span className="icon">📚</span>
          {t("Documentation")}
        </h1>
        <div class="publish-guide" id="publish">
          <h2>{t("Choose how to publish")}</h2>
          <PublishMethods selected={deployMethod} onSelect={setDeployMethod} />
          {siteURL && (
            <p class="publish-address">
              {rich("Site address {address}", {
                address:
                  domainState.domainStatus === "AlreadyPresent" &&
                  !domainState.checkingDomain ? (
                    <a href={siteURL} target="_blank" rel="noopener">
                      {siteURL}
                    </a>
                  ) : (
                    <code>{siteURL}</code>
                  ),
              })}
            </p>
          )}
        </div>
        {usesSiteForm && (
          <div class="section publish-next" id={deployMethod}>
            {deployMethod === "zip" ? (
              <>
                <h2>{t("Upload a ZIP")}</h2>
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
                        preview: <strong>{publish("Open preview")}</strong>,
                        launch: <strong>{publish("Launch site")}</strong>,
                      },
                    )}
                  </li>
                </ol>
              </>
            ) : (
              <>
                <h2>{t("Edit in the browser")}</h2>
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
              </>
            )}
            <Link class="launch-primary" href={`/admin/new?${siteParams}`}>
              {publish("Publish a site")}
            </Link>
          </div>
        )}
        {deployMethod === "onclebob" && (
          <div class="section" id="onclebob">
            <h2>{t("Set up Oncle Bob")}</h2>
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
          </div>
        )}
        {deployMethod === "cli" && (
          <div className="section" id="install">
            <h2>
              <span className="icon">📥</span>
              {rich("Install {cli}", { cli: <code>xmit</code> })}
            </h2>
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
                          go install github.com/xmit-co/xmit@latest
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
          </div>
        )}
        {usesSiteForm ? null : isLoading ? (
          <div className="section">
            <p>{t("Loading…")}</p>
          </div>
        ) : !account.data ? (
          <div className="section">
            <p>
              {t(
                "Sign in to see your teams and get DNS instructions for your site.",
              )}
            </p>
          </div>
        ) : (
          <>
            <div className="section">
              <h2>
                <span className="icon">🌐</span>
                {t("Choose a domain")}
              </h2>
              <DomainChecker state={domainState} />
            </div>
            <div className="section">
              <h2>
                <span className="icon">👥</span>
                {t("Choose a team")}
              </h2>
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
            </div>
          </>
        )}
        {domainMode === "custom" && (!usesSiteForm || validDomain) && (
          <div className="section" id="dns">
            <h2>
              <span className="icon">📇</span>
              {t("Configure DNS")}
            </h2>
            {isLoading ? (
              <p>{t("Loading…")}</p>
            ) : !account.data ? (
              <p>{t("Sign in to get the DNS records for your team.")}</p>
            ) : (
              <>
                {!trimmedDomain && (
                  <p>
                    {t(
                      "Enter a domain above to see DNS configuration instructions.",
                    )}
                  </p>
                )}
                {trimmedDomain && isZoneApex && (
                  <>
                    <ul>
                      <li>
                        {rich(
                          "For the zone apex, create an {alias} or {aname} record.",
                          {
                            alias: <strong>ALIAS</strong>,
                            aname: <strong>ANAME</strong>,
                          },
                        )}
                        <pre>{`@ ALIAS ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        {rich(
                          "For its {www} subdomain, create a {cname} record.",
                          {
                            www: <code>www</code>,
                            cname: <strong>CNAME</strong>,
                          },
                        )}
                        <pre>{`www CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        {rich("Create a {txt} record to establish ownership.", {
                          txt: <strong>TXT</strong>,
                        })}
                        <pre>{`@ TXT "xmit=${teamNumber}"`}</pre>
                      </li>
                    </ul>
                    {note}
                  </>
                )}
                {trimmedDomain && isWWW && (
                  <>
                    <ul>
                      <li>
                        {rich("Create a {cname} record.", {
                          cname: <strong>CNAME</strong>,
                        })}
                        <pre>{`${wwwSubdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        {rich("Create a {txt} record to establish ownership.", {
                          txt: <strong>TXT</strong>,
                        })}
                        <pre>{`${wwwSubdomainName} TXT "xmit=${teamNumber}"`}</pre>
                      </li>
                    </ul>
                    {note}
                  </>
                )}
                {trimmedDomain && isSubdomain && (
                  <>
                    <ul>
                      <li>
                        {rich("For the subdomain, create a {cname} record.", {
                          cname: <strong>CNAME</strong>,
                        })}
                        <pre>{`${subdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        {rich(
                          "For its {www} subdomain, create a {cname} record.",
                          {
                            www: <code>www</code>,
                            cname: <strong>CNAME</strong>,
                          },
                        )}
                        <pre>{`www.${subdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        {rich("Create a {txt} record to establish ownership.", {
                          txt: <strong>TXT</strong>,
                        })}
                        <pre>{`${subdomainName} TXT "xmit=${teamNumber}"`}</pre>
                      </li>
                    </ul>
                    {note}
                  </>
                )}
              </>
            )}
          </div>
        )}
        {deployMethod === "cli" && !isLoading && (
          <>
            <div className="section" id="api">
              <h2>
                <span className="icon">🔑</span>
                {t("Set an API key")}
              </h2>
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
            </div>
            <div className="section" id="upload">
              <h2>
                <span className="icon">📦</span>
                {t("Upload your site")}
              </h2>
              <p>
                {trimmedDomain && !canSkipDNS
                  ? rich("You’ve already {key} and {dns}.", {
                      key: <a href="#api">{t("provisioned an API key")}</a>,
                      dns: <a href="#dns">{t("configured DNS")}</a>,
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
            </div>
          </>
        )}
        <div className="section" id="config">
          <h2>
            <span className="icon">⚙️</span>
            {t("Optional configuration")}
          </h2>
          <p>
            {t("Choose your preferred configuration format.")}{" "}
            <button
              className={configFormat === "toml" ? "active" : ""}
              onClick={() => setConfigFormat("toml")}
            >
              TOML
            </button>
            <button
              className={configFormat === "json5" ? "active" : ""}
              onClick={() => setConfigFormat("json5")}
            >
              JSON5
            </button>
          </p>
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
              <>
                <p>{t("Example configuration")}</p>
                <pre>
                  {configFormat === "toml"
                    ? '404 = "404.html"'
                    : "{ '404': '404.html' }"}
                </pre>
              </>
            )}
            {configTab === "headers" && (
              <>
                <p>{t("Example configuration")}</p>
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
              </>
            )}
            {configTab === "redirects" && (
              <>
                <p>{t("Example configuration")}</p>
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
        </div>
        <p>
          {rich("We also publish guides on {blog}.", {
            blog: (
              <a href="https://xmit.dev/" target="_blank" rel="noopener">
                {t("our blog")}
              </a>
            ),
          })}
        </p>
      </main>
      <Footer />
    </div>
  );
}
