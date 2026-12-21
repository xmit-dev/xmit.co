import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { locale, locales } from "../src/i18n";
import { t } from "../src/locales/domainSetup";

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
          return route.fulfill({ json: [existing] });
        case "GET /api/web/tickets/counts":
          return route.fulfill({ json: { customer: 0, staff: 0 } });
        case "GET /api/web/status":
          return route.fulfill({
            body:
              domain === "taken.example.com"
                ? "Taken"
                : domain === existing.name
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
          const root = domain.endsWith(".example.com")
            ? "example.com"
            : domain.endsWith(".example.co.uk")
              ? "example.co.uk"
              : domain;
          const zone = domain.endsWith("delegated.example.com")
            ? "delegated.example.com"
            : root;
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
              provider,
              canConnect: !!provider && domain !== "example.net",
              verified:
                url.searchParams.get("wildcard") === "true"
                  ? wildcardVerified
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
    visit(`/admin/new?mode=custom&domain=${domain}&team=${team}`);
  const setup = page.locator(".domain-setup");
  const create = page.getByRole("button", { name: "Create site" });
  const manual = page.locator(".domain-manual");
  const connect = page.locator(".domain-connect");
  const registrars = page.locator(".domain-registrars");
  const teamSelect = page.locator(".new-site-team select");

  await page.goto("/admin/new?domain=demo.xmit.dev&team=42");
  await page.locator(".domain-available").waitFor();
  await create.waitFor();
  assert(await create.isEnabled());
  assert.equal(await setup.count(), 0);

  await open("taken.example.com");
  await page.locator(".domain-taken").waitFor();
  assert.match(await page.locator(".domain-taken").innerText(), /on xmit/);
  await create.waitFor();
  assert(await create.isDisabled());
  assert.equal(await setup.count(), 0);

  await open(existing.name);
  await page.getByRole("button", { name: "Choose how to publish" }).waitFor();
  await page.locator(".new-site-team select:disabled").waitFor();
  assert.equal(await teamSelect.inputValue(), existing.team);
  assert.equal(await setup.count(), 0);
  assert.deepEqual(lookups, []);

  // Only an apex needs a separate TXT record. TLS also covers www.<name>.
  const records = page.locator("#dns ul pre");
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

  // A stale provider response must not replace the new name's registrar links.
  const started = page.waitForRequest((req) =>
    req.url().includes("/domain-setup?"),
  );
  await open("slow.example.com");
  const pending = await started;
  const aborted = page.waitForEvent("requestfailed", (req) => req === pending);
  await page.getByLabel("Custom domain name").fill("shop.example.com");
  await registrars.waitFor();
  slow.resolve();
  await aborted;
  assert.deepEqual(lookups.at(-1), { domain: "shop.example.com", team: "42" });
  assert(await create.isDisabled());
  assert.match(await setup.innerText(), /example\.com appears to be available/);
  const links = await registrars
    .locator("a")
    .evaluateAll((anchors) => anchors.map((a) => a.href));
  assert(links.length >= 2);
  for (const href of links) {
    const url = new URL(href);
    assert.equal(url.protocol, "https:");
    assert([...url.searchParams.values()].includes("example.com"), href);
  }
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
  const wildcardLookups = () => lookups.filter((q) => "wildcard" in q);
  assert.deepEqual(wildcardLookups(), []);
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
  assert.deepEqual(errors, []);
  console.log("Domain setup browser checks passed");
} finally {
  slow.resolve();
  await browser.close();
  await server.close();
}
