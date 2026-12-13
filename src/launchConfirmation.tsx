import { previewURL } from "./preview";
import { resourceResult, useResource } from "./resource";
import { getSiteDomains } from "./siteFilesApi";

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
  const ready = resourceResult(result).data?.filter(
    (domain) => domain.certificateRecorded && !domain.paused,
  );
  const domain = ready?.find(({ name }) => name === siteName) ?? ready?.[0];

  return (
    <p role="status">
      Site launched.
      {result && (
        <>
          {" "}
          <a
            href={domain ? `https://${domain.name}/` : previewURL(id, upload)}
            target="_blank"
            rel="noopener"
          >
            {domain ? `Open ${domain.name} ↗` : "Open upload preview ↗"}
          </a>
        </>
      )}
    </p>
  );
}
