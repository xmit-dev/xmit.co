import { Link } from "preact-router/match";
import { Footer } from "./footer";
import { Header } from "./header";

export function Home() {
  return (
    <div class="with-header">
      <Header />
      <main class="launch-home">
        <div class="launch-hero">
          <div class="launch-intro">
            <h1>From folder to live site.</h1>
            <p>
              Free static hosting for your projects. Publish in{" "}
              <Link
                class="launch-secondary"
                href="/docs?deploy=browser#publish"
              >
                your browser
              </Link>
              , with the{" "}
              <Link
                class="launch-secondary"
                href="/docs?deploy=onclebob#publish"
              >
                Oncle Bob desktop app
              </Link>
              , or from{" "}
              <Link class="launch-secondary" href="/docs?deploy=cli#publish">
                your terminal
              </Link>
              . Start with a free subdomain or bring your own.
            </p>
            <div class="launch-actions">
              <Link class="launch-primary" href="/admin/new">
                Publish a site
              </Link>
            </div>
          </div>
        </div>

        <dl class="launch-benefits">
          <div>
            <dt>Upload what changed</dt>
            <dd>The browser editor, Oncle Bob, and the xmit CLI skip files xmit already has.</dd>
          </div>
          <div>
            <dt>Preview before you publish</dt>
            <dd>
              Check an upload privately, then put it live when it’s ready.
            </dd>
          </div>
          <div>
            <dt>Built-in analytics</dt>
            <dd>
              See how people find your site without adding a tracking script.
            </dd>
          </div>
        </dl>

        <p class="launch-docs">
          Need redirects, custom headers, or an SPA fallback?{" "}
          <Link href="/docs#config">Explore configuration</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
