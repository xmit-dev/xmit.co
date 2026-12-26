import { LinkLabel } from "./linkLabel";
import { useEffect, useRef, useState } from "preact/hooks";
import { Link } from "preact-router/match";
import { getDomain } from "tldts";
import { t } from "./locales/domainSetup";
import { t as publish } from "./locales/publish";
import { ManualDNS, manualDNS } from "./manualDNS";
import { publishGuide, type DeployMethod } from "./publish";
import { request } from "./siteFilesApi";

export interface Setup {
  domain: string;
  zone: string;
  registration: "registered" | "unregistered" | "unknown";
  provider: string | null;
  canConnect: boolean;
  verified: boolean;
  dnsTeam?: string;
  dnssec?: boolean;
}

export function useDomainSetup(
  host: string,
  team: string | undefined,
  returning: boolean,
  wildcard = false,
) {
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{ key: string; data: Setup }>();
  const key = host && JSON.stringify([host, team, revision, wildcard]);
  const data = key && result?.key === key ? result.data : undefined;
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ domain: host });
    if (team) params.set("team", team);
    if (wildcard) params.set("wildcard", "true");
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
  ["NameSilo", "https://www.namesilo.com/domain/search-domains?query="],
  [
    "IONOS",
    "https://www.ionos.com/domainshop/search?startSearch=true&skipContractSelection=true&domains=",
  ],
  ["Cloudflare", "https://domains.cloudflare.com/?domain="],
  ["GoDaddy", "https://www.godaddy.com/domainsearch/find?domainToCheck="],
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
            <LinkLabel after="↗">{name}</LinkLabel>
          </a>
        </li>
      ))}
    </ul>
  );
}

interface ConnectProps {
  host: string;
  team: string;
  deploy: DeployMethod;
  provider: string;
  wildcard?: boolean;
  disabled?: boolean;
}

export function ConnectButton(props: ConnectProps) {
  // Changing the selected scope or team must cancel any pending redirect.
  return (
    <ConnectAction
      key={JSON.stringify([props.host, props.team, props.wildcard])}
      {...props}
    />
  );
}

function ConnectAction({
  host,
  team,
  deploy,
  provider,
  wildcard,
  disabled,
}: ConnectProps) {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);
  async function connect() {
    if (disabled || opening) return;
    setOpening(true);
    setFailed(false);
    const controller = (pending.current = new AbortController());
    try {
      const response = await request("/api/web/domain-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          domain: host,
          team,
          deploy,
          wildcard: wildcard || undefined,
        }),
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

  return (
    <>
      <button
        type="button"
        class={
          wildcard
            ? "domain-wildcard-connect launch-outlined"
            : "domain-connect launch-outlined"
        }
        disabled={disabled || opening}
        onClick={connect}
      >
        {opening
          ? t("Opening {provider}…", { provider })
          : wildcard
            ? t("Configure *.{host} with {provider}", { host, provider })
            : t("Configure DNS with {provider}", { provider })}
      </button>
      {failed && (
        <p role="alert" class="files-error">
          {t(
            "Couldn’t open the DNS provider. Try again or set up DNS manually.",
          )}
        </p>
      )}
    </>
  );
}

interface Props {
  host: string;
  onChangeHost: (host: string) => void;
  team?: string;
  canWrite: boolean;
  deploy: DeployMethod;
  returning: boolean;
  cancelled: boolean;
  lookup: ReturnType<typeof useDomainSetup>;
}

export function DomainSetup({
  host,
  onChangeHost,
  team,
  canWrite,
  deploy,
  returning,
  cancelled,
  lookup,
}: Props) {
  const { data, checkAgain } = lookup;
  if (!data)
    return (
      <p role="status" class="domain-pending">
        {t("Checking registration and DNS…")}
      </p>
    );
  const {
    domain,
    zone,
    registration,
    provider,
    canConnect,
    verified,
    dnsTeam,
  } = data;
  if (verified && team)
    return (
      <p class="domain-verified" role="status">
        ✓ {publish("Ready to publish")}
      </p>
    );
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
        "Automatic DNS setup with {provider} is unavailable for {host}.",
        { provider, host },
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
  const manual = team && !dnsTeam && manualDNS(data, host, team);
  return (
    <div class="domain-setup">
      <div role="status">
        {dnsTeam ? (
          <p class={team ? "domain-taken" : undefined}>
            {t("DNS points to team #{team}.", { team: dnsTeam })}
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
            {(registered || returning) &&
              (!manual || returning || cancelled) && <p>{guidance()}</p>}
          </>
        )}
      </div>
      {manual && <ManualDNS setup={manual} onChangeHost={onChangeHost} />}
      {!registered && (
        <>
          <strong>
            {available ? t("Choose a registrar") : t("Check with a registrar")}
          </strong>
          <Registrars domain={domain} />
        </>
      )}
      <div class="domain-actions">
        {canWrite && team && canConnect && provider && (
          <ConnectButton
            host={host}
            team={team}
            deploy={deploy}
            provider={provider}
          />
        )}
        {!available && (
          <Link
            class="domain-manual"
            href={publishGuide(deploy, host, team, "dns")}
          >
            {t("Set up DNS manually")}
          </Link>
        )}
        <button type="button" class="domain-retry" onClick={checkAgain}>
          {t("Check again")}
        </button>
      </div>
      {registered && !dnsTeam && !canConnect && (
        <details>
          <summary>{t("Looking for another domain?")}</summary>
          <Registrars domain="" />
        </details>
      )}
    </div>
  );
}
