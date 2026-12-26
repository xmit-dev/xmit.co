import { LinkLabel } from "./linkLabel";
import { useEffect, useState } from "preact/hooks";
import { isOne, locale } from "./i18n";
import { t, rich } from "./locales/common";
import { t as publish } from "./locales/publish";
import { Link } from "preact-router/match";
import { publishGuide } from "./publish";
import { Footer } from "./footer";
import { Header } from "./header";
import { listen, resourceResult, useResource } from "./resource";
import { request } from "./siteFilesApi";
import type { FeaturedDomain } from "./models";

const domainCountUrl = "/api/web/domain-count";

function usePublicData<T>(url: string) {
  return resourceResult(
    useResource<T>(url, async (signal) => {
      const response = await request(url, { signal, credentials: "omit" });
      return response.json();
    }),
  ).data;
}

export function Home() {
  const data = usePublicData<{ count: number }>(domainCountUrl);
  const featured = usePublicData<FeaturedDomain[]>("/api/web/featured-domains");
  const [liveCount, setLiveCount] = useState<number>();
  useEffect(
    () =>
      listen(domainCountUrl + "/events", (data) => setLiveCount(Number(data))),
    [],
  );
  const count = liveCount ?? data?.count;

  return (
    <div class="with-header">
      <Header />
      <main class="launch-home">
        <div class="launch-hero">
          <div class="launch-intro">
            <h1>{t("Put it on the web.")}</h1>
            <p>{t("Static site hosting, free and simple.")}</p>
            <p>
              {rich(
                "Publish in {browser}, with the {desktop}, or from {terminal}. Bring your own domain or pick a free one.",
                {
                  browser: (
                    <Link
                      class="launch-secondary"
                      href={publishGuide("browser")}
                    >
                      {t("your browser")}
                    </Link>
                  ),
                  desktop: (
                    <Link
                      class="launch-secondary"
                      href={publishGuide("onclebob")}
                    >
                      {t("Oncle Bob desktop app")}
                    </Link>
                  ),
                  terminal: (
                    <Link class="launch-secondary" href={publishGuide("cli")}>
                      {t("your terminal")}
                    </Link>
                  ),
                },
              )}
            </p>
            <div class="launch-actions">
              <Link class="launch-primary" href="/admin/new">
                {publish("Publish a site")}
              </Link>
              {typeof count === "number" &&
                Number.isSafeInteger(count) &&
                count >= 0 && (
                  <span class="launch-domain-count">
                    {rich(
                      isOne(count)
                        ? "{count} domain on xmit"
                        : "{count} domains on xmit",
                      {
                        count: (
                          <strong>{count.toLocaleString(locale.value)}</strong>
                        ),
                      },
                    )}
                  </span>
                )}
            </div>
          </div>
        </div>

        <dl class="launch-benefits">
          <div>
            <dt>{t("Upload what changed")}</dt>
            <dd>
              {t(
                "The browser editor, Oncle Bob, and the xmit CLI skip files xmit already has.",
              )}
            </dd>
          </div>
          <div>
            <dt>{t("Preview before you publish")}</dt>
            <dd>
              {t(
                "Check an upload privately, then put it live when it’s ready.",
              )}
            </dd>
          </div>
          <div>
            <dt>{t("Built-in analytics")}</dt>
            <dd>
              {t(
                "See request counts and data transfer without a tracking script.",
              )}
            </dd>
          </div>
        </dl>

        <div class="launch-featured">
          {featured && featured.length > 0 && (
            <>
              <h2 id="featured-domains">{t("Featured domains")}</h2>
              <ul aria-labelledby="featured-domains">
                {featured.map(({ name, url, description }) => (
                  <li key={name}>
                    <a href={url} target="_blank" rel="noopener">
                      <LinkLabel after="↗">{name}</LinkLabel>
                    </a>
                    <p>{description}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          <a href="mailto:features@xmit.dev">{t("Get featured")}</a>
        </div>

        <p class="launch-docs">
          {t("Need redirects, custom headers, or an SPA fallback?")}{" "}
          <Link href="/docs#config">{t("Explore configuration")}</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
