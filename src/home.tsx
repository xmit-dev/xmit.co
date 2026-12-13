import { route } from "preact-router";
import { useAccount } from "./nativeAdmin";
import { resourceResult } from "./siteFiles";
import { logError } from "./app";
import { DomainChecker, useDomainChecker } from "./domainChecker.tsx";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import { enroll, signin } from "./webauthn.tsx";

export function Home() {
  const account = resourceResult(useAccount().account);
  const hasCredentials = navigator.credentials !== undefined;
  const domainState = useDomainChecker("", !!account.data);

  let message = undefined;
  if (!hasCredentials) {
    message = (
      <p class="red">
        Your browser appears not to support webauthn. Unfortunately, you'll have
        to use another one to authenticate.
      </p>
    );
  }

  // Show credential manager recommendation for non-Windows, non-Mac Firefox
  let credentialManagerMessage = undefined;
  const isFirefox = navigator.userAgent.includes("Firefox");
  const isWindows = navigator.userAgent.includes("Windows");
  const isMac = navigator.userAgent.includes("Mac");

  if (isFirefox && !isWindows && !isMac) {
    credentialManagerMessage = (
      <p>
        Under{" "}
        {(navigator.userAgent.includes("Android") && "Android") || "Linux"}{" "}
        Firefox, we recommend credentials managers like the free{" "}
        <a href="https://bitwarden.com/download/" target="_blank">
          bitwarden
        </a>{" "}
        if authentication is difficult.
      </p>
    );
  }

  return (
    <div class="with-header">
      <Header />
      <main>
        <h1>
          <span class="icon">👋</span>Welcome to xmit!
        </h1>
        <section>
          <h2>
            <span class="icon">🚀</span>Fast, free static hosting
          </h2>
          <p>
            <span class="icon">⚡</span>Update your static website in seconds.
            Never send a file twice!
          </p>
          <p>
            <span class="icon">🔐</span>Authenticate with WebAuthn passkeys. No
            passwords to remember or leak.
          </p>
          <p>
            <span class="icon">📊</span>Built-in analytics. No cookies, no
            tracking scripts, no third parties.
          </p>
          <p>
            <span class="icon">🧰</span>The essentials are here.
            <br />
            Custom 404, custom headers, redirects, Single Page Apps, forms by
            E-mail, IndieAuth.
            <br />
            HTTPS and HSTS, h2 and HTTP/3, transparent compression, ETags,
            accept-ranges, etc.
          </p>
          <p>
            <span class="icon">📖</span>
            <a href="https://xmit.dev/posts/origin/" target="_blank">
              Read the origin story
            </a>
            .
          </p>
          {message}
        </section>
        <section>
          <h2>
            <span class="icon">💬</span>Chat with us
          </h2>
          <p>Questions? Need help? We're here for you.</p>
          {!!account.data ? (
            <p>
              <button type="button" onClick={() => route("/support")}>
                💬 Support
              </button>
            </p>
          ) : account.data !== undefined || !!account.error ? (
            <p>
              <button
                type="button"
                onClick={() =>
                  enroll()
                    .then(() => route("/support"))
                    .catch(logError)
                }
              >
                🤗 Sign up
              </button>{" "}
              <button
                type="button"
                onClick={() =>
                  signin()
                    .then(() => route("/support"))
                    .catch(logError)
                }
              >
                🚪 Sign in
              </button>
            </p>
          ) : (
            <p>
              <span class="spinner">⟳</span>
            </p>
          )}
        </section>
        {credentialManagerMessage && (
          <section>{credentialManagerMessage}</section>
        )}
        <section>
          <h2>
            <span class="icon">🔍</span>Choose a domain
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (domainState.checkingDomain || !domainState.domainValidation.valid || !domainState.trimmedDomain) {
                return;
              }
              if (
                domainState.domainStatus !== "Taken" &&
                !!account.data
              ) {
                route(
                  `/docs?domain=${encodeURIComponent(domainState.trimmedDomain)}`,
                );
              }
            }}
          >
            <DomainChecker state={domainState} />
            {!domainState.checkingDomain && domainState.domainValidation.valid &&
              domainState.domainStatus !== "Taken" &&
              domainState.trimmedDomain &&
              (!!account.data ? (
                <p>
                  <button type="submit">🚀 Launch</button>
                </p>
              ) : account.data !== undefined || !!account.error ? (
                <p>
                  <button
                    type="button"
                    onClick={() =>
                      enroll()
                        .then(() =>
                          route(
                            `/docs?domain=${encodeURIComponent(domainState.trimmedDomain)}`,
                          ),
                        )
                        .catch(logError)
                    }
                  >
                    🤗 Sign up
                  </button>{" "}
                  <button
                    type="button"
                    onClick={() =>
                      signin()
                        .then(() =>
                          route(
                            `/docs?domain=${encodeURIComponent(domainState.trimmedDomain)}`,
                          ),
                        )
                        .catch(logError)
                    }
                  >
                    🚪 Sign in
                  </button>
                </p>
              ) : (
                <p>
                  <span class="spinner">⟳</span>
                </p>
              ))}
          </form>
        </section>
      </main>
      <Footer />
    </div>
  );
}
