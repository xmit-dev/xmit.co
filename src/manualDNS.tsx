import { LinkLabel } from "./linkLabel";
import type { Setup } from "./domainSetup";
import { rich, t } from "./locales/domainSetup";
import { CopyText } from "./publishPrompt";

// Use the authoritative zone for both the dashboard and relative host names.
// Only known providers get links. DNS never supplies a URL.
export function manualDNS(
  setup: Setup | undefined,
  host: string,
  team?: string,
) {
  if (!setup || setup.canConnect || setup.registration !== "registered") return;
  const { provider, zone, dnssec } = setup;
  const name = encodeURIComponent(zone);
  const gandi = provider === "Gandi LiveDNS";
  const url =
    provider === "Name.com"
      ? `https://www.name.com/account/domain/details/${name}/dns`
      : provider === "Namecheap"
        ? `https://ap.www.namecheap.com/domains/domaincontrolpanel/${name}/advancedns`
        : gandi
          ? "https://admin.gandi.net/domain/table"
          : undefined;
  if (!url || !provider) return;

  const apex = host === zone;
  const relative = apex ? "" : host.slice(0, -zone.length - 1);
  const target = `${team ?? "<team-id>"}.xmit.co${gandi ? "." : ""}`;
  const root = provider === "Name.com" ? "" : "@";
  const records = [];
  if (gandi && apex && dnssec) {
    // LiveDNS cannot sign the addresses synthesized by an apex ALIAS.
    records.push(["CNAME", "www", target]);
  } else {
    if (apex) {
      records.push([provider === "Name.com" ? "ANAME" : "ALIAS", root, target]);
    } else {
      records.push(["CNAME", relative, target]);
    }
    if (!host.startsWith("www.")) {
      records.push(["CNAME", apex ? "www" : `www.${relative}`, target]);
    }
    if (apex) records.push(["TXT", root, `xmit=${team ?? "<team-id>"}`]);
  }
  return { provider, zone, url, gandi, apex, dnssec, records, target, team };
}

export function ManualDNS({
  setup,
  onChangeHost,
}: {
  setup: NonNullable<ReturnType<typeof manualDNS>>;
  onChangeHost: (host: string) => void;
}) {
  const { provider, zone, url, gandi, apex, dnssec, records, team } = setup;
  const www = `www.${zone}`;
  return (
    <div class="manual-dns">
      <p>
        <a href={url} target="_blank" rel="noreferrer">
          <LinkLabel after="↗">
            {t("Open DNS settings at {provider}", { provider })}
          </LinkLabel>
        </a>
      </p>
      <p>
        {gandi
          ? rich(
              "Select {zone} and open DNS Records. Keep the final dot on each target.",
              {
                zone: <code>{zone}</code>,
              },
            )
          : rich("Enter these records for {zone}.", {
              zone: <code>{zone}</code>,
            })}
      </p>
      {gandi && apex && (
        <p class="dns-caution">
          {rich(
            dnssec
              ? "DNSSEC is enabled. Change the site address to {www} and add just this CNAME."
              : "Gandi’s root ALIAS is incompatible with DNSSEC. If DNSSEC is enabled, use {www} as the site address and add only its CNAME.",
            {
              www: (
                <button
                  type="button"
                  class="domain-retry"
                  onClick={() => onChangeHost(www)}
                >
                  {www}
                </button>
              ),
            },
          )}
        </p>
      )}
      <table class="dns-records">
        <thead>
          <tr>
            <th scope="col">{t("Record type")}</th>
            <th scope="col">{t("Host name")}</th>
            <th scope="col">
              {provider === "Name.com" ? t("Answer") : t("Value")}
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map(([type, name, value]) => (
            <tr key={type + name}>
              <td>
                <code>{type}</code>
              </td>
              <td>
                {name ? <code>{name}</code> : <em>{t("Leave blank")}</em>}
              </td>
              <td>
                <code>{value}</code>{" "}
                {team && (
                  <CopyText key={value} text={value} label={t("Copy value")} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {apex && !(gandi && dnssec) && (
        <p>
          {t(
            "Check for conflicting A, AAAA or redirect records at the root. Keep your MX records and unrelated TXT records.",
          )}
        </p>
      )}
    </div>
  );
}
