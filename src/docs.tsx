import { Link } from "preact-router/match";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import tlds from "tlds";
import { logError } from "./app";
import { teamApiKeysUrl, useAccount } from "./nativeAdmin";
import { resourceResult } from "./siteFiles";
import { DomainChecker, freeDomainSuffixes, useDomainChecker } from "./domainChecker.tsx";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import { teamLabelText } from "./models.tsx";
import { getDeployMethod, PublishMethods, type DeployMethod } from "./publish";

function CopiableCode({ children }: { children: string }) {
  return (
    <code
      class="clickable"
      onClick={() => navigator.clipboard.writeText(children).catch(logError)}
    >
      {children}
      <button>📋</button>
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
    deploy: getDeployMethod(params.get("deploy") ?? guideSections[location.hash]),
    install: params.get("install") || "brew",
    configTab: params.get("configTab") || "404",
    configFormat: params.get("configFormat") === "json5" ? "json5" : "toml",
  } as const;
}

export function Docs({ url }: { url: string }) {
  return <DocsPage key={url} initial={getInitialParams(url)} />;
}

function DocsPage({ initial }: { initial: ReturnType<typeof getInitialParams> }) {
  const account = resourceResult(useAccount().account);
  const teams = account.data?.teams || [];
  const teamIDs = teams.map(team => team.id).sort((a,b) => Number(b) - Number(a));
  const [requestedTeam, setSelectedTeamID] = useState(initial.team);
  const selectedTeamID = requestedTeam && teamIDs.includes(requestedTeam) ? requestedTeam : teamIDs[0];
  const selectedTeam = teams.find(team => team.id === selectedTeamID);
  const [installTab, setInstallTab] = useState(initial.install);
  const [configTab, setConfigTab] = useState(initial.configTab);
  const [configFormat, setConfigFormat] = useState(initial.configFormat);
  const [deployMethod, setDeployMethod] = useState<DeployMethod>(initial.deploy);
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
    const hash = section && section !== deployMethod ? "#publish" : location.hash;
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
  const canSkipDNS = freeDomainSuffixes.some(suffix => trimmedDomain.endsWith(suffix));
  const validDomain = domainState.domainValidation.valid && trimmedDomain;
  const siteURL = validDomain && (
    trimmedDomain.endsWith(".localhost") && location.hostname.endsWith(".localhost")
      ? `${location.protocol}//${trimmedDomain}${location.port ? `:${location.port}` : ""}`
      : `https://${trimmedDomain}`
  );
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
      If you intend to deploy multiple sites on subdomains, you can use instead:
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
          <span className="icon">📚</span>Documentation
        </h1>
        <div class="publish-guide" id="publish">
          <h2>Choose how to publish</h2>
          <PublishMethods selected={deployMethod} onSelect={setDeployMethod} />
          {siteURL && (
            <p class="publish-address">
              Site address{" "}
              {domainState.domainStatus === "AlreadyPresent" && !domainState.checkingDomain
                ? <a href={siteURL} target="_blank" rel="noopener">{siteURL}</a>
                : <code>{siteURL}</code>}
            </p>
          )}
        </div>
        {usesSiteForm && (
          <div class="section publish-next" id={deployMethod}>
            {deployMethod === "zip" ? (
              <>
                <h2>Upload a ZIP</h2>
                <ol class="publish-steps">
                  <li>
                    Zip the folder containing <code>index.html</code> or its
                    contents. Include the whole site, even when updating it.
                    The ZIP can be up to 100 MB.
                  </li>
                  <li>
                    Choose a site address, then drop your ZIP into{" "}
                    <strong>ZIP upload</strong>. This saves a private draft.
                  </li>
                  <li>
                    Click <strong>Open preview</strong> to check your pages and
                    links. Return to xmit and click <strong>Launch site</strong>{" "}
                    to replace the live site.
                  </li>
                </ol>
              </>
            ) : (
              <>
                <h2>Edit in the browser</h2>
                <ol class="publish-steps">
                  <li>
                    Choose a site address, then click <strong>Open editor</strong>.
                  </li>
                  <li>
                    Drop in a folder, edit existing files or start with a sample page.
                  </li>
                  <li>
                    Save your changes, click <strong>Preview</strong> to check
                    them and choose <strong>Launch</strong> when you’re ready.
                  </li>
                </ol>
              </>
            )}
            <Link class="launch-primary" href={`/admin/new?${siteParams}`}>
              Publish a site
            </Link>
          </div>
        )}
        {deployMethod === "onclebob" && (
          <div class="section" id="onclebob">
            <h2>Set up Oncle Bob</h2>
            <ol class="publish-steps">
              <li><a href="https://onclebob.com/" target="_blank" rel="noopener">Download Oncle Bob</a>, then create a project or import your site folder.</li>
              <li>Under <strong>Launch</strong>, add a target. Use <code>xmit.co</code> as the hosting provider and {validDomain ? <code>{trimmedDomain}</code> : "your site’s hostname"} as the domain.</li>
              <li>
                Choose <strong>Launch</strong>. If Bob asks for an API key, open
                the request in your browser and choose <strong>Personal account</strong>{" "}
                or {selectedTeam ? <strong>{selectedTeam.name || `Team #${selectedTeam.id}`}</strong> : "a team"}{" "}
                under <strong>Issue key for</strong>. Approve the
                request, then return to Bob.
              </li>
            </ol>
          </div>
        )}
        {deployMethod === "cli" && (
          <div className="section" id="install">
            <h2>
              <span className="icon">📥</span>Install <code>xmit</code>
            </h2>
            {xmitCommand && !isLoading && (
              <p>
                Already installed? <a href="#api">Set an API key</a> or{" "}
                <a href="#upload">skip to the upload command</a>.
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
                npm (in your project)
              </button>
              <button
                className={installTab === "npm-global" ? "active" : ""}
                onClick={() => setInstallTab("npm-global")}
              >
                npm (global)
              </button>
              <button
                className={installTab === "archive" ? "active" : ""}
                onClick={() => setInstallTab("archive")}
              >
                archive
              </button>
            </div>
            <div className="tab-content">
              {installTab === "brew" && (
                <ul>
                  <li>
                    Install <a href="https://brew.sh/">brew</a> if you haven't
                    already;
                  </li>
                  <li>
                    Run{" "}
                    <CopiableCode>brew install xmit-dev/tap/xmit</CopiableCode>
                    .
                  </li>
                </ul>
              )}
              {installTab === "go" && (
                <ul>
                  <li>
                    Install with{" "}
                    <CopiableCode>
                      go install github.com/xmit-co/xmit@latest
                    </CopiableCode>
                    ;
                  </li>
                  <li>
                    Make sure your <code>PATH</code> includes{" "}
                    <code>$(go env GOPATH)/bin</code>.
                  </li>
                </ul>
              )}
              {installTab === "archive" && (
                <ul>
                  <li>
                    Download from the{" "}
                    <a href="https://github.com/xmit-dev/xmit/releases/latest">
                      latest release
                    </a>
                    ;
                  </li>
                  <li>
                    Place the <code>xmit</code> binary in your{" "}
                    <code>PATH</code>.
                  </li>
                </ul>
              )}
              {installTab === "npm-project" && (
                <ul>
                  <li>
                    Add a dependency with{" "}
                    <CopiableCode>
                      npm install --save-dev @xmit.co/xmit
                    </CopiableCode>
                    ;
                  </li>
                  <li>
                    Create a <code>deploy</code> script in{" "}
                    <code>package.json</code> like this example where we first
                    run a build script:
                    <pre>
                      {xmitCommand
                        ? `{\n  "scripts": {\n    "deploy":  "npm run build && ${xmitCommand}"\n  }\n}`
                        : '{\n  "scripts": {\n    "deploy":  "npm run build && xmit example.com"\n  }\n}'}
                    </pre>
                  </li>
                  <li>
                    Invoke it with <CopiableCode>npm run deploy</CopiableCode>
                    .
                  </li>
                </ul>
              )}
              {installTab === "npm-global" && (
                <p>
                  Install with <CopiableCode>npm install --global @xmit.co/xmit</CopiableCode>.
                </p>
              )}
            </div>
          </div>
        )}
        {usesSiteForm ? null : isLoading ? (
          <div className="section">
            <p>Loading…</p>
          </div>
        ) : !account.data ? (
          <div className="section">
            <p>
              Sign in to see your teams and get DNS instructions for your site.
            </p>
          </div>
        ) : (
          <>
            <div className="section">
              <h2>
                <span className="icon">🌐</span>Choose a domain
              </h2>
              <DomainChecker state={domainState} />
            </div>
            <div className="section">
              <h2>
                <span className="icon">👥</span>Choose a team
              </h2>
              {teamIDs.length > 0 ? (
                <>
                  {teamIDs.map((teamID: string) => {
                    const team = teams.find(team => team.id === teamID);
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
                    <Link href="/admin">Manage teams</Link>.
                  </p>
                </>
              ) : (
                <p>
                  You don't have any teams yet.{" "}
                  <Link href="/admin">Manage teams</Link>.
                </p>
              )}
            </div>
          </>
        )}
        {domainMode === "custom" && (!usesSiteForm || validDomain) && (
          <div className="section" id="dns">
            <h2>
              <span className="icon">📇</span>Configure DNS
            </h2>
            {isLoading ? (
              <p>Loading…</p>
            ) : !account.data ? (
              <p>Sign in to get the DNS records for your team.</p>
            ) : (
              <>
                {!trimmedDomain && (
                  <p>
                    Enter a domain above to see DNS configuration instructions.
                  </p>
                )}
                {trimmedDomain && isZoneApex && (
                  <>
                    <ul>
                      <li>
                        For the zone apex, create an <strong>ALIAS</strong> or{" "}
                        <strong>ANAME</strong> record:
                        <pre>{`@ ALIAS ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        For its <code>www</code> subdomain, create a{" "}
                        <strong>CNAME</strong> record:
                        <pre>{`www CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        Create a <strong>TXT</strong> record to establish
                        ownership:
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
                        Create a <strong>CNAME</strong> record:
                        <pre>{`${wwwSubdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        Create a <strong>TXT</strong> record to establish
                        ownership:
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
                        For the subdomain, create a <strong>CNAME</strong>{" "}
                        record:
                        <pre>{`${subdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        For its <code>www</code> subdomain, create a{" "}
                        <strong>CNAME</strong> record:
                        <pre>{`www.${subdomainName} CNAME ${teamNumber}.xmit.co.`}</pre>
                      </li>
                      <li>
                        Create a <strong>TXT</strong> record to establish
                        ownership:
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
                <span className="icon">🔑</span>Set an API key
              </h2>
              <p>
                On your own computer, create a{" "}
                <Link href="/admin/user#api-keys">personal API key</Link> and run{" "}
                <CopiableCode>{installTab === "npm-project" ? "npx xmit set-key" : "xmit set-key"}</CopiableCode>.
                Enter the key when prompted to keep it out of your shell history
                and terminal output. A personal key works across your teams.
              </p>
              <p>
                For CI and shared deployments, {selectedTeam ? (
                  <>
                    open{" "}
                    <Link href={teamApiKeysUrl(selectedTeam.id)}>
                      Team API keys for {selectedTeam.name || `Team #${selectedTeam.id}`}
                    </Link>
                  </>
                ) : (
                  <>
                    go to <Link href="/admin">Admin</Link> and choose{" "}
                    <strong>Team API keys</strong> under your team
                  </>
                )}. Create a key and store it as the <code>XMIT_KEY</code>{" "}
                environment variable.
              </p>
            </div>
            <div className="section" id="upload">
              <h2>
                <span className="icon">📦</span>Upload your site
              </h2>
              <p>
                You've already <a href="#api">provisioned an API key</a>
                {trimmedDomain && !canSkipDNS && (
                  <>
                    {" "}
                    and <a href="#dns">configured DNS</a>
                  </>
                )}
                .
              </p>
              <ul>
                <li>
                  Upload your project with{" "}
                  {xmitCommand ? (
                    <CopiableCode>{xmitCommand}</CopiableCode>
                  ) : (
                    <CopiableCode>xmit example.com</CopiableCode>
                  )}{" "}
                  in the root of your site hierarchy (or, if it's called{" "}
                  <code>dist</code>, its parent directory). Alternatively, to
                  specify a directory, pass a second argument, like{" "}
                  <code>example/</code>.
                </li>
                <li>
                  By default, uploads are launched automatically; if you've
                  turned that off, visit your site's admin page to launch the
                  upload.
                </li>
              </ul>
            </div>
          </>
        )}
        <div className="section" id="config">
          <h2>
            <span className="icon">⚙️</span>Optional configuration
          </h2>
          <p>
            Choose your preferred configuration format:{" "}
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
            Create a file called{" "}
            <code>{configFormat === "toml" ? "xmit.toml" : "xmit.json"}</code>{" "}
            in the uploaded directory (in <code>public</code> for Vite) to
            configure your site's behavior.
          </p>
          {configFormat === "json5" ? (
            <p>
              The format is{" "}
              <a href="https://json5.org/" target="_blank">
                JSON5
              </a>
              , which supports comments, trailing commas, single-quoted strings,
              and unquoted keys.
            </p>
          ) : (
            <p>
              Learn more about{" "}
              <a href="https://toml.io/" target="_blank">
                TOML syntax
              </a>
              .
            </p>
          )}
          <div className="tabs">
            <button
              className={configTab === "404" ? "active" : ""}
              onClick={() => setConfigTab("404")}
            >
              Custom 404
            </button>
            <button
              className={configTab === "headers" ? "active" : ""}
              onClick={() => setConfigTab("headers")}
            >
              Custom headers
            </button>
            <button
              className={configTab === "redirects" ? "active" : ""}
              onClick={() => setConfigTab("redirects")}
            >
              Redirects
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
                  This setting is not for single page websites but specifically
                  single page applications, where you want any path that's not
                  backed by an asset to serve the same page. It should contain,
                  for example:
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
                <p>It should contain, for example:</p>
                <pre>
                  {configFormat === "toml"
                    ? '404 = "404.html"'
                    : "{ '404': '404.html' }"}
                </pre>
              </>
            )}
            {configTab === "headers" && (
              <>
                <p>It should contain, for example:</p>
                <pre>
                  {configFormat === "toml"
                    ? '[[headers]] # cache assets for a year\nname = "cache-control"\nvalue = "public, max-age=31536000"\non = "^/assets/"\n\n[[headers]] # add CORS\nname = "access-control-allow-origin"\nvalue = "*"\n\n[[headers]] # unset referrer-policy\nname = "referrer-policy"'
                    : `{
  headers: [
    // cache assets for a year
    { name: 'cache-control', value: 'public, max-age=31536000', on: '^/assets/' },
    // add CORS
    { name: 'access-control-allow-origin', value: '*' },
    // unset referrer-policy
    { name: 'referrer-policy' },
  ],
}`}
                </pre>
              </>
            )}
            {configTab === "redirects" && (
              <>
                <p>It should contain, for example:</p>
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
                  Redirects match only the path and pass the query string
                  through. For example, <code>/new/page?foo=bar</code> redirects
                  to <code>/page?foo=bar</code>. If the destination already has
                  query parameters, xmit appends the incoming ones.
                </p>
              </>
            )}
            {configTab === "form2mail" && (
              <>
                <p>
                  Handle form submissions by email without backend code. It
                  should contain, for example:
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
                  Learn more about{" "}
                  <a
                    href="https://nothing.pcarrier.com/posts/form2mail/"
                    target="_blank"
                  >
                    form2mail configuration and usage
                  </a>
                  .
                </p>
              </>
            )}
            {configTab === "indieauth" && (
              <>
                <p>
                  Your site is an{" "}
                  <a href="https://indieauth.spec.indieweb.org/" target="_blank">
                    IndieAuth
                  </a>{" "}
                  identity by default: members of its team can sign in to
                  IndieAuth clients with the site's URL, approving sign-ins with
                  their xmit passkey. The <code>profile</code> and{" "}
                  <code>email</code> scopes are answered from this section (all
                  fields optional):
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
                  To opt the site out entirely (no discovery headers, no
                  sign-ins):
                </p>
                <pre>
                  {configFormat === "toml"
                    ? "[indieauth]\ndisable = true"
                    : `{ indieauth: { disable: true } }`}
                </pre>
                <p>
                  You can then advertise another IndieAuth provider yourself
                  with a <code>link</code> custom header or a{" "}
                  <code>&lt;link rel="authorization_endpoint"&gt;</code> element
                  in your HTML. Learn more in the{" "}
                  <a href="https://xmit.dev/posts/indieauth/" target="_blank">
                    IndieAuth announcement
                  </a>
                  .
                </p>
              </>
            )}
          </div>
        </div>
        <p>
          We also publish guides on{" "}
          <a href="https://xmit.dev/" target="_blank" rel="noopener">
            our blog
          </a>
          .
        </p>
      </main>
      <Footer />
    </div>
  );
}
