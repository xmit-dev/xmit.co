import { Link } from "preact-router/match";
import { useState } from "preact/hooks";
import { Footer } from "./footer";
import { Header } from "./header";
import { starterPage } from "./siteStarter";

function StarterPreview() {
  const [showSource, setShowSource] = useState(false);

  return (
    <div class="starter-preview">
      <div class="starter-toolbar">
        <code>index.html</code>
        <div role="group" aria-label="Starter site view">
          <button
            type="button"
            aria-pressed={!showSource}
            onClick={() => setShowSource(false)}
          >
            Preview
          </button>
          <button
            type="button"
            aria-pressed={showSource}
            onClick={() => setShowSource(true)}
          >
            HTML
          </button>
        </div>
      </div>
      {showSource ? (
        <pre
          class="starter-source"
          tabIndex={0}
          aria-label="Source for index.html"
        >
          <code>{starterPage}</code>
        </pre>
      ) : (
        <iframe
          class="starter-frame"
          title="Starter site preview"
          sandbox=""
          srcDoc={starterPage}
        />
      )}
    </div>
  );
}

export function Home() {
  return (
    <div class="with-header">
      <Header />
      <main class="launch-home">
        <div class="launch-hero">
          <div class="launch-intro">
            <h1>From folder to live site.</h1>
            <p>
              Free static hosting for your projects. Publish in your browser,
              with the{" "}
              <Link
                class="launch-secondary"
                href="/docs?deploy=onclebob#publish"
              >
                Oncle Bob desktop app
              </Link>
              , or from your terminal. Start with a free subdomain or bring your
              own.
            </p>
            <div class="launch-actions">
              <Link class="launch-primary" href="/admin/new">
                Publish a site
              </Link>
              <Link class="launch-secondary" href="/docs?deploy=cli">
                CLI quickstart
              </Link>
            </div>
          </div>
          <StarterPreview />
        </div>

        <dl class="launch-benefits">
          <div>
            <dt>Upload what changed</dt>
            <dd>The xmit CLI skips files it already has.</dd>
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
