import { LinkLabel } from "./linkLabel";
import { t } from "./locales/publish";
import { previewURL } from "./preview";
import { resourceResult, useResource } from "./resource";
import { getSiteDomains, type SiteDomain } from "./siteFilesApi";

export function liveDomain(domains?: SiteDomain[], siteName?: string) {
  const ready = domains?.filter(
    (domain) => domain.certificateRecorded && !domain.paused,
  );
  return ready?.find(({ name }) => name === siteName) ?? ready?.[0];
}

export function LaunchConfirmation({
  id,
  siteName,
  upload,
}: {
  id: string;
  siteName: string;
  upload: string;
}) {
  const result = useResource(`${id}:${upload}`, (signal) =>
    getSiteDomains(id, signal),
  );
  const domain = liveDomain(resourceResult(result).data, siteName);

  return (
    <p role="status">
      {t("Site launched.")}
      {result && (
        <>
          {" "}
          <a
            href={domain ? `https://${domain.name}/` : previewURL(id, upload)}
            target="_blank"
            rel="noopener"
          >
            <LinkLabel after="↗">
              {domain
                ? t("Open {host}", { host: domain.name })
                : t("Open upload preview")}
            </LinkLabel>
          </a>
        </>
      )}
    </p>
  );
}
