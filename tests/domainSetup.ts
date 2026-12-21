import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { locale, locales } from "../src/i18n";
import { t } from "../src/locales/domainSetup";
import { t as publish } from "../src/locales/publish";

const executablePath = process.env.CHROMIUM_PATH || Bun.which("chromium");
assert(executablePath, "Install Chromium or set CHROMIUM_PATH");
// Keep real DNS, registry and provider services out of this test.
const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-domain-setup",
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
const browser = await chromium.launch({ executablePath });
const slow = Promise.withResolvers<void>();
try {
  await server.listen();
  const baseURL = server.resolvedUrls!.local[0];
  const page = await browser.newPage({ baseURL, locale: "en-US" });
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  const lookups: Record<string, string>[] = [];
  const connections: unknown[] = [];
  const providerURL = "https://dash.cloudflare.com/domainconnect/xmit-test";
  const teams = [
    { id: "7", name: "First team" },
    { id: "42", name: "Site team" },
  ];
  const existing = { name: "mine.example.com", team: "7", site: "1" };
  const mappedRoot = { name: "xmit.co", team: "42", site: "0" };
  const mapped = [existing, mappedRoot];
  const manualZones = new Map([
    ["name.example.com", "Name.com"],
    ["cheap.example.com", "Namecheap"],
    ["gandi.example.com", "Gandi LiveDNS"],
    ["signed.example.com", "Gandi LiveDNS"],
  ]);
  // Both a direct CNAME and a parent TXT can identify the publishing team.
  const dnsTeams = new Map([
    ["foo.xmit.co", "42"],
    ["blog.example.fr", "42"],
    ["other.example.com", "99"],
  ]);
  let verified = false;
  let wildcardVerified = false;
  let failLookup = true;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === providerURL && request.isNavigationRequest())
      return route.fulfill({
        contentType: "text/html",
        body: "Provider consent",
      });
    if (url.origin === new URL(baseURL).origin) {
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const domain = url.searchParams.get("domain") ?? "";
      switch (request.method() + " " + url.pathname) {
        case "GET /api/web/account":
          return route.fulfill({
            json: { name: "Sam", teams, canWrite: true },
          });
        case "GET /api/web/account/domains":
          return route.fulfill({ json: mapped });
        case "GET /api/web/tickets/counts":
          return route.fulfill({ json: { customer: 0, staff: 0 } });
        case "GET /api/web/status":
          return route.fulfill({
            body:
              domain === "taken.example.com" ||
              domain === "preview.xmit.co" ||
              domain.endsWith(".preview.xmit.co") ||
              domain === "2.1.xmit.co"
                ? "Taken"
                : mapped.some(({ name }) => domain === name)
                  ? "AlreadyPresent"
                  : "Available",
          });
        case "GET /api/web/domain-setup": {
          lookups.push(Object.fromEntries(url.searchParams));
          if (domain === "slow.example.com") await slow.promise;
          if (domain === "error.example.com" && failLookup) {
            failLookup = false;
            return route.fulfill({
              status: 503,
              json: { error: "Unavailable" },
            });
          }
          const root =
            ["example.com", "example.co.uk", "example.fr", "xmit.co"].find(
              (suffix) => domain.endsWith(`.${suffix}`),
            ) ?? domain;
          const wildcard = url.searchParams.get("wildcard") === "true";
          const dnsTeam = wildcard ? undefined : dnsTeams.get(domain);
          const manualZone = [...manualZones.keys()].find(
            (zone) => domain === zone || domain.endsWith("." + zone),
          );
          const zone =
            manualZone ??
            (domain.endsWith("delegated.example.com")
              ? "delegated.example.com"
              : root);
          const provider = [
            "blog.example.com",
            "slow.example.com",
            "error.example.com",
            "example.com",
            "example.net",
          ].includes(domain)
            ? "Cloudflare"
            : null;
          return route.fulfill({
            json: {
              domain: root,
              zone,
              registration:
                domain === "shop.example.com"
                  ? "unregistered"
                  : domain === "unknown.example.com"
                    ? "unknown"
                    : "registered",
              provider: manualZones.get(zone) ?? provider,
              dnssec: zone === "signed.example.com",
              canConnect: !!provider && domain !== "example.net",
              dnsTeam,
              verified: wildcard
                ? wildcardVerified
                : dnsTeam
                  ? dnsTeam === url.searchParams.get("team")
                  : verified,
            },
          });
        }
        case "POST /api/web/domain-connect": {
          const body = request.postDataJSON();
          connections.push(body);
          if (body.team === "7")
            return route.fulfill({
              status: 409,
              json: { error: "Automatic DNS setup is unavailable" },
            });
          return route.fulfill({ json: { url: providerURL } });
        }
      }
    }
    errors.push("Unexpected request: " + request.method() + " " + url.href);
    return route.abort();
  });

  const visit = (path: string) =>
    page.evaluate((path) => {
      history.pushState(null, "", path);
      dispatchEvent(new PopStateEvent("popstate"));
    }, path);
  const open = (domain: string, team = "42") =>
    visit(`/admin/new?domain=${domain}&team=${team}`);
  const address = page.getByRole("textbox", {
    name: publish("Site address"),
    exact: true,
  });
  const suggestion = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const available = page.locator(".domain-available");
  const taken = page.locator(".domain-taken");
  const setup = page.locator(".domain-setup");
  const create = page.getByRole("button", { name: "Create site" });
  const manual = page.locator(".domain-manual");
  const connect = page.locator(".domain-connect");
  const registrars = page.locator(".domain-registrars");
  const teamSelect = page.locator(".new-site-team select");

  async function checkRegistrars(domain?: string) {
    const links = registrars.locator("a");
    assert.equal(await links.count(), 4);
    for (const [name, search] of [
      ["NameSilo", "https://www.namesilo.com/domain/search-domains?query="],
      ["Cloudflare", "https://domains.cloudflare.com/?domain="],
      ["GoDaddy", "https://www.godaddy.com/domainsearch/find?domainToCheck="],
      [
        "IONOS",
        "https://www.ionos.com/domainshop/search?startSearch=true&skipContractSelection=true&domains=",
      ],
    ]) {
      assert.equal(
        await links.filter({ hasText: name }).getAttribute("href"),
        domain ? search + encodeURIComponent(domain) : new URL(search).origin,
      );
    }
  }

  // A label alone is incomplete. Mapping a domain never adds a free suffix.
  await page.goto("/admin/new?team=7&deploy=browser");
  await create.waitFor();
  assert.equal(
    await page.getByRole("heading", { name: "Site address" }).count(),
    0,
  );
  assert.equal(await page.locator("main input[type=radio]").count(), 0);
  await address.pressSequentially("demo");
  for (const host of ["demo.xmit.dev", "demo.madethis.site"]) {
    await suggestion(host).getByText("Free subdomain").waitFor();
  }
  assert.equal(await suggestion("demo.xmit.co").count(), 0);
  assert(await create.isDisabled());
  await address.press("Enter");
  assert.equal(new URL(page.url()).pathname, "/admin/new");
  assert.deepEqual(connections, []);

  await teamSelect.selectOption(mappedRoot.team);
  assert.equal(await suggestion("demo.xmit.co").count(), 0);
  await suggestion("demo.xmit.dev").focus();
  await page.keyboard.press("Enter");
  await available.waitFor();
  assert.match(await available.innerText(), /Free subdomain/);
  assert.equal(await address.inputValue(), "demo.xmit.dev");
  assert(await create.isEnabled());
  const saved = new URL(page.url());
  assert.equal(saved.searchParams.get("domain"), "demo.xmit.dev");
  assert.equal(saved.searchParams.get("team"), mappedRoot.team);
  assert.equal(saved.searchParams.get("deploy"), "browser");
  await page.reload();
  await available.waitFor();
  assert.equal(page.url(), saved.href);
  assert.equal(await address.inputValue(), "demo.xmit.dev");
  assert.equal(await teamSelect.inputValue(), mappedRoot.team);
  await address.fill("foo");
  assert.equal(await suggestion("foo.xmit.co").count(), 0);
  await address.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const choice = suggestion("foo.madethis.site");
  assert(await choice.evaluate((button) => button.matches(":focus")));
  await page.keyboard.press("Space");
  await available.waitFor();
  assert.equal(await address.inputValue(), "foo.madethis.site");
  assert.match(await available.innerText(), /Free subdomain/);
  assert(await create.isEnabled());
  assert.equal(await setup.count(), 0);
  for (const host of [
    "preview.xmit.co",
    "1-2.preview.xmit.co",
    "2.1.xmit.co",
  ]) {
    await address.fill(host);
    await taken.waitFor();
    assert(await create.isDisabled());
    assert.equal(await setup.count(), 0);
  }

  await open("taken.example.com");
  await page.locator(".domain-taken").waitFor();
  assert.match(await page.locator(".domain-taken").innerText(), /on xmit/);
  await create.waitFor();
  assert(await create.isDisabled());
  assert.equal(await setup.count(), 0);

  async function checkMapped(domain: typeof existing) {
    await page.getByRole("button", { name: "Choose how to publish" }).waitFor();
    await page.locator(".new-site-team select:disabled").waitFor();
    assert.equal(await address.inputValue(), domain.name);
    assert.equal(await teamSelect.inputValue(), domain.team);
    assert.equal(await setup.count(), 0);
  }
  assert.equal(await teamSelect.inputValue(), mappedRoot.team);
  await address.fill("mine");
  await suggestion(existing.name).click();
  await checkMapped(existing);
  await open(mappedRoot.name, existing.team);
  await checkMapped(mappedRoot);

  const sections = {
    dns: "Setup DNS",
    publish: "Publish",
    config: "Optional configuration",
  };
  type Section = keyof typeof sections;
  const tab = (section: Section) =>
    page.getByRole("tab", { name: sections[section], exact: true });
  const teamPicker = page.locator('input[name="team"]:checked');
  async function checkSection(section: Section, hash?: string) {
    await tab(section).and(page.locator('[aria-selected="true"]')).waitFor();
    assert.equal(await page.getByRole("tab", { selected: true }).count(), 1);
    const panel = page.getByRole("tabpanel");
    assert.equal(await panel.count(), 1);
    assert(
      await panel.locator(":scope > .section:first-child > h2").isVisible(),
      `${sections[section]} must start with a section with a visible heading`,
    );
    if (section === "dns") await address.waitFor();
    assert.equal(await address.isVisible(), section === "dns");
    assert.equal(await teamPicker.isVisible(), section === "dns");
    assert.equal(
      await page.locator(".publish-methods").isVisible(),
      section === "publish",
    );
    assert.equal(
      await page.locator("#config").isVisible(),
      section === "config",
    );
    if (hash) assert.equal(new URL(page.url()).hash, hash);
  }

  await visit("/docs");
  await checkSection("dns");
  await tab("dns").focus();
  for (const [key, section] of [
    ["ArrowRight", "publish"],
    ["End", "config"],
    ["ArrowLeft", "publish"],
    ["Home", "dns"],
  ] as const) {
    await page.keyboard.press(key);
    await checkSection(section, `#${section}`);
    assert(await tab(section).evaluate((element) => element.matches(":focus")));
  }

  for (const method of ["zip", "browser", "onclebob", "cli"]) {
    await visit(`/docs?deploy=${method}#publish`);
    await checkSection("publish", "#publish");
    await page.locator(method === "cli" ? "#install" : "#" + method).waitFor();
  }

  await visit(`/docs?domain=${existing.name}#publish`);
  const siteLink = page.locator("#publish .publish-address a");
  await siteLink.waitFor();
  assert.equal(await siteLink.getAttribute("href"), `https://${existing.name}`);

  // An explicit section wins over the saved method.
  await visit("/docs?deploy=cli&team=42#dns");
  await checkSection("dns", "#dns");
  await address.fill("demo");
  assert.equal(await suggestion("demo.xmit.co").count(), 0);
  await suggestion("demo.xmit.dev").click();
  await available.waitFor();
  assert.equal(await page.locator("#dns ul pre").count(), 0);
  await page.getByText("Free subdomains don’t need any DNS changes.").waitFor();
  await page.locator("#dns .docs-next").click();
  await checkSection("publish", "#publish");
  assert.equal(await page.locator("#publish .publish-address").count(), 0);
  assert.match(
    await page.locator("#upload").innerText(),
    /xmit demo\.xmit\.dev@42/,
  );
  assert.equal(await registrars.count(), 0);
  assert.deepEqual(lookups, []);
  assert.deepEqual(connections, []);

  // Changing tabs and traversing history must preserve every guide choice.
  await page.goto("/docs?configTab=redirects&configFormat=json5#config");
  await checkSection("config");
  const config = page.locator("#config pre");
  assert.match(await config.innerText(), /redirects: \[/);
  await tab("dns").click();
  await checkSection("dns", "#dns");
  await address.fill("example.org");
  await page.locator('input[name="team"][value="7"]').check();
  await tab("publish").click();
  await page.getByRole("button", { name: "xmit CLI", exact: true }).click();
  await page
    .locator("#install")
    .getByRole("button", { name: "go", exact: true })
    .click();
  await tab("config").click();
  await checkSection("config", "#config");
  assert.match(await config.innerText(), /redirects: \[/);
  await page.goBack();
  await checkSection("publish", "#publish");
  assert.match(await page.locator("#upload").innerText(), /xmit example\.org/);
  await page.goForward();
  await checkSection("config", "#config");
  assert.match(await config.innerText(), /redirects: \[/);
  await tab("publish").click();
  await page.locator('#install a[href="#upload"]').click();
  await checkSection("publish", "#upload");
  const dnsLink = page.locator('#upload a[href$="#dns"]');
  await dnsLink.click();
  await checkSection("dns", "#dns");
  assert.equal(await address.inputValue(), "example.org");
  assert.equal(await teamPicker.inputValue(), "7");
  const params = new URL(page.url()).searchParams;
  for (const [name, value] of Object.entries({
    domain: "example.org",
    team: "7",
    deploy: "cli",
    install: "go",
    configTab: "redirects",
    configFormat: "json5",
  }))
    assert.equal(params.get(name), value, name);

  async function checkDnsTeam(domain: string) {
    const ready = page.locator(".domain-verified");
    await ready.waitFor();
    assert.match(await ready.innerText(), /Ready to publish/);
    const team = dnsTeams.get(domain);
    assert.equal(await teamSelect.inputValue(), team);
    assert.equal(new URL(page.url()).searchParams.get("team"), team);
    assert.equal(await taken.count(), 0);
    assert.deepEqual(lookups.at(-1), { domain, team });
    assert(await create.isEnabled());
    assert.equal(await manual.count(), 0);
    assert.equal(await registrars.count(), 0);
    assert.equal(await connect.count(), 0);
    assert.equal(await page.locator(".domain-retry").count(), 0);
  }

  // A DNS match overrides the link's team only for the matching address.
  await open("foo.xmit.co", "7");
  await checkDnsTeam("foo.xmit.co");
  await address.clear();
  assert.equal(await teamSelect.inputValue(), "7");
  await page.keyboard.insertText("blog.example.fr");
  await checkDnsTeam("blog.example.fr");

  // Keep a deliberate selection, even if it requires a DNS change.
  await teamSelect.selectOption("7");
  await taken.filter({ hasText: "DNS points to team #42." }).waitFor();
  assert.equal(await teamSelect.inputValue(), "7");
  assert(await create.isDisabled());

  // Never select a team outside the account.
  await address.fill("other.example.com");
  await taken.filter({ hasText: "DNS points to team #99." }).waitFor();
  assert.equal(await teamSelect.inputValue(), "7");
  assert.equal(new URL(page.url()).searchParams.get("team"), "7");
  assert(await create.isDisabled());

  // Only an apex needs a separate TXT record. TLS also covers www.<name>.
  const records = page.locator("#dns ul pre");
  await visit("/docs?deploy=cli&domain=foo.xmit.co&team=7#dns");
  await records.first().waitFor();
  assert.deepEqual(await records.allTextContents(), [
    "foo CNAME 7.xmit.co.",
    "www.foo CNAME 7.xmit.co.",
  ]);
  for (const [domain, expected] of Object.entries({
    "example.co.uk": [
      "@ ALIAS 42.xmit.co.",
      "www CNAME 42.xmit.co.",
      '@ TXT "xmit=42"',
    ],
    "delegated.example.com": [
      "@ ALIAS 42.xmit.co.",
      "www CNAME 42.xmit.co.",
      '@ TXT "xmit=42"',
    ],
    "child.delegated.example.com": [
      "child CNAME 42.xmit.co.",
      "www.child CNAME 42.xmit.co.",
    ],
    "www.example.com": ["www CNAME 42.xmit.co."],
    "blog.example.co.uk": [
      "blog CNAME 42.xmit.co.",
      "www.blog CNAME 42.xmit.co.",
    ],
  })) {
    await visit(`/docs?deploy=browser&domain=${domain}&team=42#dns`);
    await records.first().waitFor();
    assert.deepEqual(await records.allTextContents(), expected, domain);
  }

  // The DNS host can be different from the registrar. Editors use the
  // delegated zone, and no credentials or provider redirect are required.
  const guide = page.locator(".manual-dns");
  const rows = guide.locator("tbody tr");
  const shownRecords = () =>
    rows.evaluateAll((rows) =>
      rows.map((row) =>
        [...row.querySelectorAll("td")].map(
          (cell) => cell.querySelector("code, em")?.textContent,
        ),
      ),
    );
  await open("name.example.com");
  await guide.waitFor();
  assert.equal(await connect.count(), 0);
  assert.equal(
    await guide.locator("a").first().getAttribute("href"),
    "https://www.name.com/account/domain/details/name.example.com/dns",
  );
  assert.deepEqual(await shownRecords(), [
    ["ANAME", "Leave blank", "42.xmit.co"],
    ["CNAME", "www", "42.xmit.co"],
    ["TXT", "Leave blank", "xmit=42"],
  ]);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await rows.last().getByRole("button", { name: "Copy value" }).click();
  await rows.last().getByText("Copied").waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    "xmit=42",
  );
  await teamSelect.selectOption("7");
  await rows.last().getByText("xmit=7", { exact: true }).waitFor();
  assert.deepEqual(connections, []);

  await open("blog.cheap.example.com");
  await guide.waitFor();
  assert.equal(
    await guide.locator("a").first().getAttribute("href"),
    "https://ap.www.namecheap.com/domains/domaincontrolpanel/cheap.example.com/advancedns",
  );
  assert.deepEqual(await shownRecords(), [
    ["CNAME", "blog", "42.xmit.co"],
    ["CNAME", "www.blog", "42.xmit.co"],
  ]);
  await manual.click();
  await page.locator("#dns .manual-dns").waitFor();
  const wildcardLookups = () => lookups.filter((q) => "wildcard" in q);
  assert.deepEqual(wildcardLookups(), []);
  const manualWildcard = page.waitForResponse((response) =>
    response.url().includes("wildcard=true"),
  );
  await page.locator("#dns details.publish-tip summary").click();
  await manualWildcard;
  assert.equal(
    await page.locator("#dns details.publish-tip pre").innerText(),
    "*.blog CNAME 42.xmit.co",
  );
  await visit("/docs?domain=cheap.example.com&team=42#dns");
  await guide.waitFor();
  assert.deepEqual(await shownRecords(), [
    ["ALIAS", "@", "42.xmit.co"],
    ["CNAME", "www", "42.xmit.co"],
    ["TXT", "@", "xmit=42"],
  ]);
  await open("gandi.example.com");
  await guide.waitFor();
  assert.equal(
    await guide.locator("a").first().getAttribute("href"),
    "https://admin.gandi.net/domain/table",
  );
  assert.deepEqual(await shownRecords(), [
    ["ALIAS", "@", "42.xmit.co."],
    ["CNAME", "www", "42.xmit.co."],
    ["TXT", "@", "xmit=42"],
  ]);
  await open("signed.example.com");
  await guide.getByText(/DNSSEC is enabled/).waitFor();
  assert.deepEqual(await shownRecords(), [["CNAME", "www", "42.xmit.co."]]);
  await guide.getByRole("button", { name: "www.signed.example.com" }).click();
  await guide.waitFor();
  assert.equal(await address.inputValue(), "www.signed.example.com");
  assert.equal(await guide.locator(".dns-caution").count(), 0);
  assert.deepEqual(await shownRecords(), [["CNAME", "www", "42.xmit.co."]]);
  assert.deepEqual(connections, []);

  // A stale provider response must not replace the new name's registrar links.
  const started = page.waitForRequest((req) =>
    req.url().includes("/domain-setup?"),
  );
  await open("slow.example.com");
  const pending = await started;
  const aborted = page.waitForEvent("requestfailed", (req) => req === pending);
  await address.fill("shop.example.com");
  await registrars.waitFor();
  slow.resolve();
  await aborted;
  assert.deepEqual(lookups.at(-1), { domain: "shop.example.com", team: "42" });
  assert(await create.isDisabled());
  assert.match(await setup.innerText(), /example\.com appears to be available/);
  await checkRegistrars("example.com");
  assert.equal(await connect.count(), 0);

  for (const domain of [
    "example.org", // Apex on a provider without Domain Connect.
    "example.net", // Cloudflare apex without a supported template.
    "manual.example.com",
    "unknown.example.com",
    "error.example.com",
  ]) {
    const loaded = page.waitForResponse(
      (response) =>
        response.url().includes("/domain-setup?") &&
        new URL(response.url()).searchParams.get("domain") === domain,
    );
    await open(domain);
    await loaded;
    await manual.waitFor();
    assert.equal(await connect.count(), 0);
    await checkRegistrars(
      domain === "unknown.example.com" || domain === "error.example.com"
        ? "example.com"
        : undefined,
    );
    if (domain === "example.net")
      assert.match(
        await setup.innerText(),
        /Automatic DNS setup with Cloudflare is unavailable for example\.net/,
      );
    if (domain === "example.org")
      assert.match(await setup.innerText(), /ALIAS/);
    assert(await create.isEnabled());
    const url = new URL((await manual.getAttribute("href")) ?? "", baseURL);
    assert.equal(url.pathname + url.hash, "/docs#dns");
    assert.equal(url.searchParams.get("domain"), domain);
    assert.equal(url.searchParams.get("deploy"), "zip");
    assert.equal(url.searchParams.get("team"), "42");
    assert.equal(await page.locator(".domain-available").count(), 0);
  }

  // Retry the failed lookup by keyboard. Only keyboard focus adds an outline.
  const retry = setup.getByRole("button", { name: "Check again" });
  assert.equal(
    await retry.evaluate((e) => getComputedStyle(e).outlineStyle),
    "none",
  );
  await manual.focus();
  await page.keyboard.press("Tab");
  assert(
    await retry.evaluate((e) => {
      const style = getComputedStyle(e);
      return (
        e.matches(":focus-visible") &&
        style.outlineStyle !== "none" &&
        parseFloat(style.outlineWidth) > 0
      );
    }),
  );
  await page.keyboard.press("Enter");
  await connect.waitFor();
  assert.deepEqual(lookups.at(-1), { domain: "error.example.com", team: "42" });

  await open("blog.example.com", "7");
  await connect.waitFor();
  assert.match(await connect.innerText(), /Cloudflare/);
  assert.deepEqual(lookups.at(-1), { domain: "blog.example.com", team: "7" });
  await connect.click();
  await setup.getByRole("alert").waitFor();
  assert(await manual.isVisible());

  // Switching languages should preserve the error and both recovery options.
  const picker = page.locator(".language-picker");
  const lookupCount = lookups.length;
  for (const language of locales.toReversed()) {
    locale.value = language;
    await picker.selectOption(language);
    await setup
      .getByText(
        t("Couldn’t open the DNS provider. Try again or set up DNS manually."),
        { exact: true },
      )
      .waitFor();
    assert.equal(
      await connect.innerText(),
      t("Configure DNS with {provider}", { provider: "Cloudflare" }),
    );
    assert.equal(await manual.innerText(), t("Set up DNS manually"));
  }
  assert.equal(lookups.length, lookupCount);

  const changedTeam = page.waitForResponse(
    (response) =>
      response.url().includes("/domain-setup?") &&
      new URL(response.url()).searchParams.get("team") === "42",
  );
  await teamSelect.selectOption("42");
  await changedTeam;
  await connect.waitFor();
  assert.deepEqual(lookups.at(-1), { domain: "blog.example.com", team: "42" });
  assert.equal(new URL(page.url()).searchParams.get("team"), "42");
  await connect.click();
  await page.waitForURL(providerURL);
  assert.deepEqual(connections, [
    { domain: "blog.example.com", team: "7", deploy: "zip" },
    { domain: "blog.example.com", team: "42", deploy: "zip" },
  ]);

  // Returning from consent alone must not grant ownership.
  await page.goto(
    "/admin/new?mode=custom&domain=blog.example.com&team=42&dns=return",
  );
  await setup.getByText(/waiting for the DNS records for team #42/).waitFor();
  assert.equal(await page.locator(".domain-verified").count(), 0);
  verified = true;
  await page.locator(".domain-verified").waitFor();
  assert.equal(await connect.count(), 0);
  assert(await create.isEnabled());

  verified = false;
  const apex =
    "/admin/new?mode=custom&domain=example.com&team=42&deploy=browser";
  await visit(apex);
  await connect.waitFor();
  assert.match(await connect.innerText(), /Cloudflare/);
  assert(await manual.isVisible());

  // Cancellation leaves the apex unverified, with both retry and manual setup.
  await visit(apex + "&dns=return&error=access_denied");
  await setup.getByText(/cancelled/i).waitFor();
  assert.equal(await page.locator(".domain-verified").count(), 0);
  assert(await manual.isVisible());
  assert.match(await connect.innerText(), /Cloudflare/);
  await connect.click();
  await page.waitForURL(providerURL);
  assert.deepEqual(connections.at(-1), {
    domain: "example.com",
    team: "42",
    deploy: "browser",
  });
  verified = true;
  await page.goto(apex + "&dns=return");
  await page.locator(".domain-verified").waitFor();
  assert.deepEqual(lookups.at(-1), { domain: "example.com", team: "42" });
  assert.equal(await connect.count(), 0);
  assert(await create.isEnabled());

  // Ordinary setup never requests a wildcard. Opening the disclosure opts in
  // only for names below the chosen host, even when the host is a subdomain.
  assert.deepEqual(wildcardLookups(), [
    { domain: "blog.cheap.example.com", team: "42", wildcard: "true" },
  ]);
  const wildcard = page.locator("#dns details.publish-tip");
  const wildcardConnect = wildcard.locator(".domain-wildcard-connect");
  for (const [domain, owner] of [
    ["example.com", "*"],
    ["blog.example.com", "*.blog"],
  ]) {
    const before = wildcardLookups().length;
    await visit(`/docs?deploy=browser&domain=${domain}&team=42#dns`);
    await records.first().waitFor();
    assert.equal(await wildcard.getAttribute("open"), null);
    assert.equal(wildcardLookups().length, before);
    const normal = await records.allTextContents();
    assert(normal.every((record) => !record.includes("*")));
    await wildcard.locator("summary").click();
    await wildcardConnect.waitFor();
    assert.equal(
      await wildcard.locator("pre").innerText(),
      `${owner} CNAME 42.xmit.co.`,
    );
    assert.deepEqual(await records.allTextContents(), normal);
    assert.deepEqual(wildcardLookups().slice(before), [
      { domain, team: "42", wildcard: "true" },
    ]);
    assert.equal(
      await wildcardConnect.innerText(),
      `Configure *.${domain} with Cloudflare`,
    );
  }

  await wildcardConnect.click();
  await page.waitForURL(providerURL);
  assert.deepEqual(connections.at(-1), {
    domain: "blog.example.com",
    team: "42",
    deploy: "browser",
    wildcard: true,
  });
  const beforeReturn = wildcardLookups().length;
  await page.goto(
    "/docs?dns=wildcard&domain=blog.example.com&team=42&deploy=browser#dns",
  );
  await wildcardConnect.waitFor();
  assert.deepEqual(wildcardLookups().slice(beforeReturn), [
    { domain: "blog.example.com", team: "42", wildcard: "true" },
  ]);
  // The ordinary records already verify. Wildcard ownership must be rechecked.
  assert.equal(await wildcard.locator(".domain-verified").count(), 0);
  wildcardVerified = true;
  await wildcard.locator(".domain-retry").click();
  await wildcard.locator(".domain-verified").waitFor();
  assert.equal(await wildcardConnect.count(), 0);
  assert.equal(wildcardLookups().length, beforeReturn + 2);
  assert.equal(connections.length, 4);
  assert.deepEqual(errors, []);
  console.log("Domain setup browser checks passed");
} finally {
  slow.resolve();
  await browser.close();
  await server.close();
}
