import { useState } from "preact/hooks";
import { ConnectButton, useDomainSetup } from "./domainSetup";
import { rich, t } from "./locales/docs";
import { t as setup } from "./locales/domainSetup";
import type { DeployMethod } from "./publish";

interface Props {
  host: string;
  subdomain: string;
  target?: string;
  team?: string;
  canWrite: boolean;
  deploy: DeployMethod;
  returning: boolean;
  cancelled: boolean;
}

export function WildcardSetup({
  host,
  subdomain,
  team,
  target = `${team ?? "<team-id>"}.xmit.co.`,
  canWrite,
  deploy,
  returning,
  cancelled,
}: Props) {
  const [open, setOpen] = useState(returning);
  const { data, checkAgain } = useDomainSetup(
    open && canWrite && team ? host : "",
    team,
    returning && !cancelled,
    true,
  );
  const name = subdomain ? `*.${subdomain}` : "*";
  return (
    <details
      class="publish-tip"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        {t("Use a wildcard for multiple sites on the same team")}
      </summary>
      <p>
        {rich(
          "This wildcard sends unmatched subdomains to xmit and leaves {host} unchanged. It can replace an existing wildcard. Exact DNS records take precedence.",
          { host: <code>{host}</code> },
        )}
      </p>
      <pre>{`${name} CNAME ${target}`}</pre>
      <p>{t("Use DNS only, with proxying and CNAME flattening disabled.")}</p>
      {open && canWrite && team && (
        <>
          <div role="status">
            {data?.verified ? (
              <p class="domain-verified">
                ✓ {t("Wildcard DNS verified for team #{team}.", { team })}
              </p>
            ) : cancelled ? (
              <p>
                {setup(
                  "DNS setup was cancelled or failed. You can try again or set up DNS manually.",
                )}
              </p>
            ) : returning ? (
              <p class="domain-pending">
                {setup("We’re waiting for the DNS records for team #{team}.", {
                  team,
                })}
              </p>
            ) : !data ? (
              <p class="domain-pending">
                {setup("Checking registration and DNS…")}
              </p>
            ) : null}
          </div>
          {!data?.verified && (
            <div class="domain-actions">
              {data?.canConnect && data.provider && (
                <ConnectButton
                  host={host}
                  team={team}
                  deploy={deploy}
                  provider={data.provider}
                  wildcard
                />
              )}
              {returning && (
                <button type="button" class="domain-retry" onClick={checkAgain}>
                  {setup("Check again")}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </details>
  );
}
