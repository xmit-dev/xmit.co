import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode, encode } from "cbor2";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { locale, locales } from "../src/i18n";
import { t as common } from "../src/locales/common";
import { t as admin } from "../src/locales/admin";
import { t as analytics } from "../src/locales/analytics";
import { t as docs } from "../src/locales/docs";
import { t as publish } from "../src/locales/publish";
import { t as files } from "../src/locales/files";

// Pick a screen-specific string, beyond the shared header and footer.
const screens = {
  "/": () => common("Put it on the web."),
  "/signin/:url": () => admin("Invalid preview URL."),
  "/docs": () => docs("Optional configuration"),
  "/terms": () => common("Terms of service"),
  "/admin": () => admin("Profile, personal API keys and passkeys"),
  "/admin/featured-domains": () => admin("Short description"),
  "/admin/new": () => publish("Create site"),
  "/admin/user": () => admin("Personal API keys"),
  "/admin/team/:id": () => admin("Team API keys"),
  "/admin/site/:id": () => admin("Browse and edit files"),
  "/admin/site/:id/publish": () => publish("Drop your site ZIP here"),
  "/admin/site/:id/files": () => files("Find / replace"),
  "/analytics": () => analytics("Mobile"),
  "/support": () => admin("Awaiting your reply"),
  "/support/:id": () => admin("Reply"),
  "/helpdesk": () => admin("Awaiting customer"),
  "/helpdesk/:id": () => admin("Delete conversation"),
  "/provide-key/:id": () => admin("Approve key"),
  "/indieauth": () => admin("Allow access"),
};
const app = readFileSync(new URL("../src/app.tsx", import.meta.url), "utf8");
const paths = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual(
  paths.sort(),
  Object.keys(screens).sort(),
  "Cover every registered route",
);

const testURLs: Record<string, string> = {
  "/helpdesk/:id": "/helpdesk/3",
  "/indieauth":
    "/indieauth?client_id=https://app.example/&redirect_uri=https://app.example/return&scope=profile",
  "/analytics": "/analytics?view=table&groupBy=type",
};
const checks = Object.entries(screens).map(([pattern, text]) => ({
  path:
    testURLs[pattern] ?? pattern.replace(":id", "1").replace(":url", "invalid"),
  english: text(),
  text,
}));

const team = { id: "1", name: "Team A", canWrite: true };
const site = { id: "1", name: "demo.example", canWrite: true, team: "1" };
const featured = {
  name: site.name,
  url: "https://demo.example/gallery/?art=1#paintings",
  description: "A collection of paintings",
};
const ticket = {
  id: "1",
  team: "1",
  title: "Test",
  updated: 1700000000,
  messageCount: 0,
  status: 0,
};
// Support agents can read tickets from teams they don't belong to.
const deskTicket = {
  ...ticket,
  id: "3",
  team: "4",
  teamName: "Team B",
  messageCount: 2,
};
const reply = {
  id: "1",
  author: "5",
  authorName: "Alex",
  support: false,
  at: ticket.updated,
  content: "Hello",
};
const api: Record<string, unknown> = {
  "/domain-count": { count: 12345 },
  "/featured-domains": [featured],
  "/admin/featured-domains": {
    version: "original",
    domains: [{ ...featured, visible: true }],
  },
  "/account": { name: "Sam", teams: [team], canWrite: true, support: true },
  "/account/profile": { name: "Sam", canWrite: true, passkeys: [] },
  "/account/domains": [],
  "/account/keys": [],
  "/account/teams/1": team,
  "/account/teams/1/keys": [],
  "/account/teams/1/members": { members: [], invitations: [] },
  "/account/teams/1/sites": [site],
  "/sites/1": site,
  "/sites/1/domains": [],
  "/sites/1/indieauth/tokens": [],
  "/files/1": { name: site.name, latest: "3", canLaunch: true },
  "/files/1/directory": [{ name: "index.html", directory: false }],
  "/files/1/history/launches": { entries: [] },
  "/key-requests/1": { name: "Test", approved: false },
  "/tickets/counts": { customer: 0, staff: 0 },
  "/teams/1/tickets": {
    tickets: [ticket, { ...ticket, id: "2", status: 2, messageCount: 1 }],
  },
  "/helpdesk": { tickets: [deskTicket] },
  "/tickets/1": { ...ticket, teamName: team.name, messageCount: 1 },
  "/tickets/1/messages": [reply],
  "/tickets/3": deskTicket,
  "/tickets/3/messages": [
    reply,
    { ...reply, id: "2", author: "6", authorName: undefined, support: true },
  ],
  "/analytics/sites": [{ id: 1, name: site.name }],
  "/account/analytics/views": new Map(),
  // CBOR group keys, buckets (timestamp, group indices, count) and string table.
  "/analytics": new Map<number, unknown>([
    [1, ["type"]],
    [
      2,
      [
        new Map<number, unknown>([
          [1, 1700000000],
          [2, [0]],
          [3, 12345],
        ]),
      ],
    ],
    [3, ["mobile"]],
  ]),
  "/indieauth/resolve": new Map<number, unknown>([
    [1, 1],
    [2, site.name],
    [3, "https://demo.example/"],
    [4, true],
    [5, true],
  ]),
};

const executablePath = process.env.CHROMIUM_PATH || Bun.which("chromium");
assert(executablePath, "Install Chromium or set CHROMIUM_PATH");
// Never load the development server's production API proxy.
const server = await createServer({
  configFile: false,
  cacheDir: "node_modules/.vite-routes",
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
const browser = await chromium.launch({ executablePath });
try {
  await server.listen();
  const baseURL = server.resolvedUrls!.local[0];
  const page = await browser.newPage({
    baseURL,
    locale: "fr-CA",
    timezoneId: "America/Los_Angeles",
  });
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      /^\/api\/web/,
      "",
    );
    if (path === "/domain-count/events") return route.fulfill({ status: 204 });
    if (path === "/files/1/file")
      return route.fulfill({ body: "<title>Test</title>" });
    const data = api[path];
    if (data === undefined) {
      errors.push("Missing API fixture for " + path);
      return route.abort();
    }
    return route.fulfill(
      data instanceof Map
        ? { body: Buffer.from(encode(data)), contentType: "application/cbor" }
        : { json: data },
    );
  });
  const picker = page.locator(".language-picker");
  const main = page.locator("main");

  async function checkHeader(expected: string[]) {
    const title = page.locator("header h1 a");
    assert.equal(await title.textContent(), "xmit");
    assert.equal(await title.getAttribute("href"), "/");
    const menu = page.getByRole("navigation", {
      name: common("Main navigation"),
    });
    // The account request determines which actions are shown.
    await menu.getByRole("button").first().waitFor();
    const items = await menu.locator("a, button").allTextContents();
    // Strip leading icons. The fixtures have no ticket-count badges.
    const labels = items.map((item) => item.replace(/^[^\p{L}]+/u, ""));
    assert.deepEqual(labels, expected);
    for (const label of labels) assert.match(label, /^\p{Lu}/u);
  }

  await page.goto("/support/1");
  assert.equal(await picker.inputValue(), "fr");
  assert.deepEqual(
    await picker
      .locator("option")
      .evaluateAll((options) => options.map((o) => o.lang)),
    locales,
  );
  const draft = main.locator("textarea");
  await draft.fill("Unsent text");
  await picker.selectOption("de");
  await main.getByText("Antwort", { exact: true }).waitFor();
  assert.equal(await draft.inputValue(), "Unsent text");

  for (const language of locales) {
    locale.value = language;
    await picker.selectOption(language);
    // A real navigation checks persistence. Subsequent visits exercise the SPA router.
    await page.goto("/");
    await checkHeader([
      common("Docs"),
      admin("Support"),
      admin("Helpdesk"),
      admin("Admin"),
      analytics("Analytics"),
      common("Sign out"),
    ]);
    for (const { path, english, text } of checks) {
      try {
        if (path !== "/")
          await page.evaluate((path) => {
            history.pushState(null, "", path);
            dispatchEvent(new PopStateEvent("popstate"));
          }, path);
        await main.getByText(text()).first().waitFor();
        if (path === "/") {
          const list = main.getByRole("list", {
            name: common("Featured domains"),
          });
          await list.getByText(featured.description).waitFor();
          assert.equal(
            await list
              .getByRole("link", { name: featured.name })
              .getAttribute("href"),
            featured.url,
          );
          assert.equal(
            await main
              .getByRole("link", { name: common("Get featured") })
              .getAttribute("href"),
            "mailto:features@xmit.dev",
          );
        }
        if (path === "/docs") {
          const guides = main.getByRole("link", {
            name: docs("Read the guides"),
          });
          assert.equal(
            await guides.getAttribute("href"),
            "https://xmit.dev/#guides",
          );
          const tabs = main.getByRole("tab");
          assert.deepEqual(await tabs.allTextContents(), [
            docs("Setup DNS"),
            docs("Publish"),
            docs("Optional configuration"),
          ]);
          await page.setViewportSize({ width: 320, height: 800 });
          assert(
            (await guides.boundingBox())!.y <
              (await tabs.first().boundingBox())!.y,
            "The guides link must appear above the tabs",
          );
          assert(
            await tabs.evaluateAll((items) =>
              items.every(
                (tab) => tab.getBoundingClientRect().right <= innerWidth,
              ),
            ),
            "All docs tabs must fit on a narrow screen",
          );
          await page.setViewportSize({ width: 1280, height: 720 });
        }
        if (path === testURLs["/analytics"]) {
          assert.equal(
            await main.locator("td.count").innerText(),
            (12345).toLocaleString(language),
          );
          await page.setViewportSize({ width: 320, height: 800 });
          assert(
            await main
              .locator("th")
              .evaluateAll((cells) =>
                cells.every((cell) => cell.scrollWidth <= cell.clientWidth + 1),
              ),
            "Localized table headings must fit without truncation",
          );
          await page.setViewportSize({ width: 1280, height: 720 });
        }
        if (path === "/support") {
          await main
            .getByRole("heading", { name: admin("Closed conversations") })
            .waitFor();
          const counts = await main.locator(".ticket-info").allInnerTexts();
          const zero =
            language === "fr" ? "{count} message" : "{count} messages";
          assert(counts[0].endsWith(admin(zero, { count: 0 })));
          assert(counts[1].endsWith(admin("{count} message", { count: 1 })));
        }
        if (path === "/support/1") {
          assert.equal(
            await main.locator(".message-header strong").textContent(),
            `${admin("Team member")} #5`,
          );
          assert(
            !(await main.locator(".ticket-meta").innerText()).includes(
              team.name,
            ),
          );
        }
        if (path === "/helpdesk") {
          assert(
            (await main.locator(".ticket-info").innerText()).includes(
              deskTicket.teamName,
            ),
          );
        }
        if (path === testURLs["/helpdesk/:id"]) {
          const label = admin("Team #{id}: {name}", {
            id: deskTicket.team,
            name: deskTicket.teamName,
          });
          assert(
            (await main.locator(".ticket-meta").textContent())!.includes(label),
          );
          await main.getByText(reply.authorName, { exact: true }).waitFor();
          assert.deepEqual(
            await main.locator(".message-header strong").allTextContents(),
            [`${admin("Team member")} #5 · Alex`, `${admin("Support")} #6`],
          );
        }
        if (path === "/admin") {
          await main
            .getByRole("link", { name: common("Featured domains") })
            .waitFor();
          assert.deepEqual(
            await main.locator(".team-summary .link-label").allTextContents(),
            [
              admin("Team dashboard"),
              admin("Team API keys"),
              admin("New site"),
            ],
            "The underlined labels should contain only the link text",
          );
          const actions = main.locator(".team-actions button");
          for (const width of [320, 1280]) {
            await page.setViewportSize({ width, height: 720 });
            assert.deepEqual(
              await actions.evaluateAll((buttons) =>
                buttons.map((button) => {
                  const label = document.createRange();
                  label.selectNodeContents(button);
                  return label.getClientRects().length;
                }),
              ),
              [1, 1],
              `Both team button labels should fit on one line at ${width}px`,
            );
          }
        }
        if (path === "/admin/new") {
          await main
            .getByRole("textbox", {
              name: publish("Site address"),
              exact: true,
            })
            .fill("my..site");
          await main.getByText(publish("Invalid domain format")).waitFor();
        }
        if (path === "/admin/site/1") {
          const target = main.getByText("1.xmit.co.", { exact: true });
          await target.waitFor();
          assert(!(await main.innerText()).includes("1.xmit.co.."));
          const guide = main.getByRole("link", {
            name: admin("DNS setup guide"),
          });
          assert.equal(
            await guide.getAttribute("href"),
            "/docs?deploy=zip&team=1#dns",
          );
          const hostname = main.getByLabel(admin("Hostname"));
          await hostname.fill(" Blog.Example.com ");
          assert.equal(
            await guide.getAttribute("href"),
            "/docs?deploy=zip&domain=blog.example.com&team=1#dns",
          );
          await hostname.fill("demo.xmit.dev");
          assert.equal(await guide.count(), 0);
        }
        if (path === "/admin/site/1/publish") {
          const details = main.locator(".publish-zip details");
          await details.locator("summary").click();
          const instructions = await details.innerText();
          for (const label of [
            publish("Launch site"),
            files("Publishing history"),
            files("Uploads"),
            files("Launch"),
          ])
            assert(instructions.includes(label), label);
          await main
            .getByRole("button", { name: "xmit CLI", exact: true })
            .click();
          await main
            .locator('a[href="/docs?deploy=cli&team=1#publish"]')
            .waitFor();
        }
        if (language !== "en")
          assert(
            !(await main.innerText()).includes(english),
            "Untranslated screen text: " + english,
          );
        if (path === "/admin/site/1/files") {
          await main.locator(".config-shortcut").click();
          assert.equal(
            await main
              .getByLabel(files("SPA fallback"))
              .getAttribute("placeholder"),
            "index.html",
          );
          assert.equal(
            await main
              .getByLabel(files("Custom 404 page"))
              .getAttribute("placeholder"),
            "404.html",
          );
        }
        const inconsistentLinks = await page
          .locator("a[href]")
          .evaluateAll((links) =>
            links
              .filter((link) => {
                const style = getComputedStyle(link);
                const inHeader = link.matches("header a");
                const label = link.querySelector(":scope > .link-label");
                const icon = link.querySelector(
                  ':scope > [aria-hidden="true"]',
                );
                const publishSite = link.matches(
                  'a.launch-primary[href^="/admin/new"]',
                );
                const color = inHeader
                  ? "rgb(255, 255, 255)"
                  : "rgb(255, 255, 0)";
                const decoration =
                  inHeader || publishSite || icon ? "none" : "underline";
                return (
                  style.color !== color ||
                  style.textDecorationLine !== decoration ||
                  (label &&
                    getComputedStyle(label).textDecorationLine !==
                      "underline") ||
                  (icon &&
                    getComputedStyle(icon).textDecorationLine !== "none") ||
                  // Ticket subjects, counts and dates are nested inside links.
                  [...link.querySelectorAll("*")].some(
                    (child) =>
                      child.textContent?.trim() &&
                      getComputedStyle(child).color !== style.color,
                  )
                );
              })
              .map((link) => link.getAttribute("href")),
          );
        assert.deepEqual(
          inconsistentLinks,
          [],
          "Unexpected link color or underline",
        );
        assert.equal(await picker.inputValue(), language);
        assert.equal(
          await picker.getAttribute("aria-label"),
          common("Language"),
        );
        const meta = await page.evaluate(() => {
          const content = (selector: string) =>
            document.querySelector<HTMLMetaElement>(selector)?.content;
          return {
            lang: document.documentElement.lang,
            title: document.title,
            description: content('meta[name="description"]'),
            ogLanguage: content('meta[property="og:locale"]')?.split("_")[0],
            ogTitle: content('meta[property="og:title"]'),
            ogDescription: content('meta[property="og:description"]'),
            ogImage: content('meta[property="og:image:alt"]'),
            twitterImage: content('meta[name="twitter:image:alt"]'),
          };
        });
        const title = common("xmit — launch fast");
        const description = common(
          "xmit.co hosts your static websites. Launch fast.",
        );
        const alt = common(
          "xmit’s smiling satellite with yellow eyes and two solar panels among the stars.",
        );
        assert.deepEqual(meta, {
          lang: language,
          title,
          description,
          ogLanguage: language,
          ogTitle: title,
          ogDescription: description,
          ogImage: alt,
          twitterImage: alt,
        });
        assert.deepEqual(errors, []);
      } catch (error) {
        throw new Error(`${language} ${path}: ${errors.join(", ")}`, {
          cause: error,
        });
      }
    }
    console.log(`${language}: ${paths.length} routes passed`);
  }
  // Save the ordered list, including full URLs and plain text descriptions.
  await page.goto("/admin/featured-domains");
  await main.getByRole("button", { name: admin("Add domain") }).click();
  const added = { url: "https://new.example/path", description: "New site" };
  await main.getByLabel(admin("Site URL")).last().fill(added.url);
  await main
    .getByLabel(admin("Short description"))
    .last()
    .fill(added.description);
  await main
    .getByRole("button", {
      name: files("Move {item} down", { item: site.name }),
    })
    .click();
  assert.equal(
    await main.getByLabel(admin("Site URL")).first().inputValue(),
    added.url,
  );
  await main
    .getByRole("button", { name: files("Remove {item}", { item: site.name }) })
    .click();
  const saved = page.waitForRequest(
    (req) =>
      req.method() === "PUT" && req.url().endsWith("/admin/featured-domains"),
  );
  await main.getByRole("button", { name: admin("Save settings") }).click();
  assert.deepEqual((await saved).postDataJSON(), {
    version: "original",
    domains: [added],
  });
  await main.getByText(admin("Settings saved.")).waitFor();

  const account = api["/account"];
  api["/account"] = { ...team, teams: [team], support: false };
  await page.goto("/admin");
  await main
    .getByText(admin("Profile, personal API keys and passkeys"))
    .waitFor();
  assert.equal(
    await main.locator('a[href="/admin/featured-domains"]').count(),
    0,
  );
  await page.goto("/admin/featured-domains");
  await main
    .getByText(admin("Only support team members can manage featured domains."))
    .waitFor();
  assert.equal(await main.locator("form").count(), 0);
  api["/account"] = account;

  // A custom date covers the whole UTC day, even west of UTC on a DST change.
  const query = page.waitForRequest("**/api/web/analytics");
  await page.goto(
    "/analytics?view=table&metric=bytes&range=custom&start=2024-03-10&end=2024-03-10",
  );
  const request = decode((await query).postDataBuffer()!, {
    preferMap: true,
  }) as Map<number, Date>;
  assert.equal(request.get(2)?.toISOString(), "2024-03-10T00:00:00.000Z");
  assert.equal(request.get(3)?.toISOString(), "2024-03-11T00:00:00.000Z");
  for (const language of locales) {
    await picker.selectOption(language);
    const bytes = await page.evaluate(
      (lang) =>
        new Intl.NumberFormat(lang, {
          style: "unit",
          unit: "kilobyte",
          unitDisplay: "narrow",
          maximumFractionDigits: 1,
        }).format(12.345),
      language,
    );
    await main.getByText(bytes, { exact: true }).waitFor();
  }

  // Retry the mapping even when the certificate check failed on its www alias.
  const mapping = {
    name: "blog.example",
    paused: false,
    certificateRecorded: false,
  };
  api["/sites/1/domains"] = [
    {
      ...mapping,
      httpChallengeFailure: "unsupportedRedirect",
      httpChallengeHost: "www.blog.example",
    },
  ];
  const retry = main.getByRole("button", {
    name: admin("Retry certificate check"),
  });
  api["/sites/1"] = { ...site, canWrite: false };
  await page.goto("/admin/site/1");
  await main.getByText("www.blog.example", { exact: true }).waitFor();
  assert.equal(await retry.count(), 0);

  api["/sites/1"] = site;
  await page.goto("/admin/site/1");
  let attempts = 0;
  await page.route("**/api/web/sites/1/domains/blog.example/retry", (route) => {
    assert.equal(route.request().method(), "POST");
    if (++attempts === 1)
      return route.fulfill({
        status: 503,
        json: { error: "Queue unavailable" },
      });
    api["/sites/1/domains"] = [mapping];
    return route.fulfill({ status: 204 });
  });
  await retry.click();
  await main
    .getByRole("alert")
    .filter({ hasText: "Queue unavailable" })
    .waitFor();
  await retry.click();
  await main
    .getByText(`blog.example · ${admin("Waiting for certificate…")}`)
    .waitFor();
  assert.equal(await retry.count(), 0);
  assert.equal(await main.getByRole("alert").count(), 0);
  api["/sites/1/domains"] = [];

  // The initial snapshot covers writes between loading and subscribing.
  // An unchanged account version must not remount the admin form.
  let accountLoads = 0;
  let siteLoads = 0;
  await page.route("**/api/web/account", (route) => {
    accountLoads++;
    return route.fulfill({
      headers: { "x-xmit-version": "account" },
      json: api["/account"],
    });
  });
  const renamed = "Other tab";
  await page.route("**/api/web/account/teams/1/sites", (route) => {
    const initial = ++siteLoads === 1;
    return route.fulfill({
      headers: { "x-xmit-version": initial ? "before" : "after" },
      json: [initial ? site : { ...site, name: renamed }],
    });
  });
  const rename = Promise.withResolvers<void>();
  const issued = Promise.withResolvers<void>();
  await page.route("**/api/web/events?*", async (route) => {
    const paths = new URL(route.request().url()).searchParams.getAll("path");
    const sites = paths.indexOf("/api/web/account/teams/1/sites");
    const domains = paths.indexOf("/api/web/sites/1/domains");
    const account = paths.indexOf("/api/web/account");
    if (sites < 0 && domains < 0) return route.fulfill({ status: 204 });
    assert(account >= 0);
    const changes = [[account, "account"]];
    if (sites >= 0) {
      await rename.promise;
      changes.push([sites, "after"]);
    } else {
      await issued.promise;
      changes.push([domains, "recorded"]);
    }
    const event = `data: ${JSON.stringify(changes)}\n\n`;
    // A duplicate arriving during a slow request must not start another read.
    return route.fulfill({
      contentType: "text/event-stream",
      body: "retry: 60000\n" + event + event,
    });
  });
  await page.goto("/admin");
  await main.getByText(site.name, { exact: true }).waitFor();
  const teamName = main.locator("#new-team-name");
  await teamName.fill("In progress");
  rename.resolve();
  await main.getByText(renamed, { exact: true }).waitFor();
  assert.equal(await teamName.inputValue(), "In progress");
  assert.equal(accountLoads, 1);
  assert.equal(siteLoads, 2);

  // Keep the pending certificate visible while fetching the changed version.
  await page.clock.install();
  const domains = "**/api/web/sites/1/domains";
  const certificate = Promise.withResolvers<void>();
  let checksForCertificate = 0;
  await page.route(domains, async (route) => {
    const recorded = ++checksForCertificate > 1;
    if (recorded) await certificate.promise;
    return route.fulfill({
      headers: { "x-xmit-version": recorded ? "recorded" : "pending" },
      json: [
        {
          name: site.name,
          paused: false,
          certificateRecorded: recorded,
        },
        {
          name: "alias.example",
          paused: false,
          certificateRecorded: recorded,
          httpChallengeFailure: recorded ? undefined : "unreachable",
          httpChallengeHost: recorded ? undefined : "www.alias.example",
        },
        {
          name: "paused.example",
          paused: true,
          certificateRecorded: false,
          httpChallengeFailure: "unsupportedRedirect",
        },
      ],
    });
  });
  await page.goto("/admin/site/1");
  const pending = main.getByText(
    `${site.name} · ${admin("Waiting for certificate…")}`,
  );
  await pending.waitFor();
  await main
    .getByText(`alias.example · ${admin("No certificate recorded")}`)
    .waitFor();
  const advice = main.locator(".files-error");
  await advice.getByText("www.alias.example", { exact: true }).waitFor();
  await advice.getByText("paused.example", { exact: true }).waitFor();
  assert.equal(await retry.count(), 1);
  await main
    .getByRole("button", { name: admin("Resume certificate issuance") })
    .waitFor();
  await page.clock.fastForward(10_000);
  assert.equal(checksForCertificate, 1);
  const refresh = page.waitForRequest(domains);
  issued.resolve();
  await refresh;
  await page.clock.fastForward(120_000);
  assert(await pending.isVisible());
  assert.equal(checksForCertificate, 2);
  certificate.resolve();
  await main
    .getByText(`${site.name} · ${admin("Certificate recorded")}`)
    .waitFor();
  assert.equal(await advice.getByText("www.alias.example").count(), 0);
  assert.equal(await retry.count(), 0);
  await page.clock.fastForward(120_000);
  assert.equal(checksForCertificate, 2);

  // Guests see sign-up and sign-in actions instead of the staff menu.
  api["/featured-domains"] = [];
  await page.route("**/api/web/account", (route) =>
    route.fulfill({ status: 401 }),
  );
  await page.goto("/");
  await main.getByRole("link", { name: common("Get featured") }).waitFor();
  assert.equal(await main.getByText(common("Featured domains")).count(), 0);
  for (const language of locales) {
    locale.value = language;
    await picker.selectOption(language);
    await checkHeader([
      common("Docs"),
      admin("Admin"),
      admin("Sign up"),
      admin("Sign in"),
    ]);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
