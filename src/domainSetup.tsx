import { useEffect, useRef, useState } from "preact/hooks";
import { Link } from "preact-router/match";
import { getDomain } from "tldts";
import { t } from "./locales/domainSetup";
import { publishGuide, type DeployMethod } from "./publish";
import { request } from "./siteFilesApi";

interface Setup {
  domain: string;
  zone: string;
  registration: "registered" | "unregistered" | "unknown";
  provider: string | null;
  canConnect: boolean;
  verified: boolean;
}

export function useDomainSetup(
  host: string,
  team: string | undefined,
  returning: boolean,
) {
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{ key: string; data: Setup }>();
  const key = host && JSON.stringify([host, team, revision]);
  const data = key && result?.key === key ? result.data : undefined;
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ domain: host });
    if (team) params.set("team", team);
    let timer: number;
    let attempts = 0;
    async function check() {
      let data: Setup;
      try {
        data = await (
          await request(`/api/web/domain-setup?${params}`, {
            signal: controller.signal,
          })
        ).json();
      } catch {
        if (controller.signal.aborted) return;
        const domain = getDomain(host) ?? host;
        data = {
          domain,
          zone: domain,
          registration: "unknown",
          provider: null,
          canConnect: false,
          verified: false,
        };
      }
      if (controller.signal.aborted) return;
      setResult({ key, data });
      // A provider redirect only asks us to recheck DNS. It never grants access.
      if (returning && team && !data.verified && ++attempts < 5) {
        timer = window.setTimeout(check, attempts * 3000);
      }
    }
    timer = window.setTimeout(check, 350);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, returning]);
  return { data, checkAgain: () => refresh((n) => n + 1) };
}

const registrars = [
  ["Cloudflare", "https://domains.cloudflare.com/?domain="],
  ["GoDaddy", "https://www.godaddy.com/domainsearch/find?domainToCheck="],
  [
    "Namecheap",
    "https://www.namecheap.com/domains/registration/results/?domain=",
  ],
  ["Porkbun", "https://porkbun.com/checkout/search?q="],
];

function Registrars({ domain }: { domain: string }) {
  return (
    <ul class="domain-registrars">
      {registrars.map(([name, url]) => (
        <li key={name}>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              domain ? url + encodeURIComponent(domain) : new URL(url).origin
            }
          >
            {name} ↗
          </a>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  host: string;
  team?: string;
  canWrite: boolean;
  deploy: DeployMethod;
  returning: boolean;
  cancelled: boolean;
  lookup: ReturnType<typeof useDomainSetup>;
}

export function DomainSetup({
  host,
  team,
  canWrite,
  deploy,
  returning,
  cancelled,
  lookup,
}: Props) {
  const { data, checkAgain } = lookup;
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  async function connect() {
    if (!data?.canConnect || !team || !canWrite || opening) return;
    setOpening(true);
    setFailed(false);
    const controller = (pending.current = new AbortController());
    try {
      const response = await request("/api/web/domain-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ domain: host, team, deploy }),
      });
      const { url } = await response.json();
      if (controller.signal.aborted) return;
      const destination = new URL(url);
      if (destination.protocol !== "https:") throw new Error();
      location.assign(destination.href);
    } catch {
      if (!controller.signal.aborted) {
        setOpening(false);
        setFailed(true);
      }
    }
  }

  if (!data)
    return (
      <p role="status" class="domain-pending">
        {t("Checking registration and DNS…")}
      </p>
    );
  const { domain, zone, registration, provider, canConnect, verified } = data;
  function guidance() {
    if (cancelled)
      return t(
        "DNS setup was cancelled or failed. You can try again or set up DNS manually.",
      );
    if (returning && team)
      return t("We’re waiting for the DNS records for team #{team}.", { team });
    if (canConnect && provider)
      return canWrite && team
        ? t(
            "Check the records at your DNS provider before approving the changes.",
          )
        : t("Sign in and select a team to configure DNS with {provider}.", {
            provider,
          });
    if (provider)
      return t(
        "{provider} supports Domain Connect. Automatic setup for xmit isn’t enabled here yet.",
        { provider },
      );
    if (host === zone)
      return t(
        "Set up the root domain manually with an ALIAS or a flattened CNAME.",
      );
    return t(
      "Automatic setup isn’t available for this domain. You can still configure DNS manually.",
    );
  }
  const registered = registration === "registered";
  const available = registration === "unregistered";
  return (
    <div class="domain-setup">
      <div role="status">
        {verified && team ? (
          <p class="domain-verified">
            ✓ {t("Ownership verified for team #{team}.", { team })}
          </p>
        ) : available ? (
          <p>
            {t(
              "{domain} appears to be available. Confirm availability and pricing with a registrar.",
              { domain },
            )}
          </p>
        ) : (
          <>
            <p>
              {registered
                ? t("{domain} is registered.", { domain })
                : t("We couldn’t confirm whether {domain} is registered.", {
                    domain,
                  })}
            </p>
            {(registered || returning) && <p>{guidance()}</p>}
          </>
        )}
      </div>
      {!registered && (
        <>
          <strong>
            {available ? t("Choose a registrar") : t("Check with a registrar")}
          </strong>
          <Registrars domain={domain} />
        </>
      )}
      {failed && (
        <p role="alert" class="files-error">
          {t(
            "Couldn’t open the DNS provider. Try again or set up DNS manually.",
          )}
        </p>
      )}
      <div class="domain-actions">
        {canWrite && team && !verified && canConnect && provider && (
          <button
            type="button"
            class="domain-connect launch-outlined"
            disabled={opening}
            onClick={connect}
          >
            {opening
              ? t("Opening {provider}…", { provider })
              : t("Configure DNS with {provider}", { provider })}
          </button>
        )}
        {!available && (
          <Link
            class="domain-manual"
            href={publishGuide("browser", host, team, "dns")}
          >
            {t("Set up DNS manually")}
          </Link>
        )}
        {!verified && (
          <button
            type="button"
            class="domain-retry"
            disabled={opening}
            onClick={() => {
              setFailed(false);
              checkAgain();
            }}
          >
            {t("Check again")}
          </button>
        )}
      </div>
      {registered && !verified && !canConnect && (
        <details>
          <summary>{t("Looking for another domain?")}</summary>
          <Registrars domain="" />
        </details>
      )}
    </div>
  );
}
