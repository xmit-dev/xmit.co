export interface FileSite {
  name: string;
  latest: string;
  canLaunch?: boolean;
}

export interface FileEntry {
  name: string;
  directory: boolean;
}

export interface SiteDomain {
  name: string;
  certificateRecorded: boolean;
  paused: boolean;
  failures: number;
  lastError: string;
}

export class FilesError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function endpoint(site: string, action = "", query?: Record<string, string>) {
  const suffix = query ? `?${new URLSearchParams(query)}` : "";
  return `/api/web/files/${encodeURIComponent(site)}${action}${suffix}`;
}

export async function request(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  if (response.ok) return response;

  const body = await response.json().catch(() => null);
  const message =
    typeof body?.error === "string"
      ? body.error
      : response.status === 404
        ? "The file service or requested upload is unavailable."
        : `The file service returned HTTP ${response.status}.`;
  throw new FilesError(response.status, message);
}

export async function getFileSite(
  site: string,
  signal?: AbortSignal,
): Promise<FileSite> {
  return (await request(endpoint(site), { signal })).json();
}

export async function getDirectory(
  site: string,
  upload: string,
  path: string,
  signal?: AbortSignal,
): Promise<FileEntry[]> {
  return (
    await request(endpoint(site, "/directory", { upload, path }), { signal })
  ).json();
}

export function downloadFile(site: string, upload: string, path: string) {
  return endpoint(site, "/file", { upload, path });
}

export async function readText(
  site: string,
  upload: string,
  path: string,
  signal: AbortSignal,
) {
  const url = endpoint(site, "/file", { upload, path, text: "true" });
  const response = await request(url, { signal }).catch((error: unknown) => {
    if (error instanceof FilesError && error.status === 413) return null;
    throw error;
  });
  if (!response) return null;
  const bytes = await response.arrayBuffer();
  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    return /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text) ? null : text;
  } catch {
    return null;
  }
}

export async function saveFiles(
  site: string,
  upload: string,
  operation: string,
  files: ReadonlyMap<string, Blob>,
  create: boolean,
): Promise<string> {
  const body = new FormData();
  for (const [path, contents] of files)
    body.append("file", contents, encodeURIComponent(path));
  const result: { upload: string } = await (
    await request(
      endpoint(site, "/upload", { upload, operation, create: String(create) }),
      {
        method: "POST",
        body,
      },
    )
  ).json();
  return result.upload;
}

export async function launchUpload(site: string, upload: string) {
  await request(endpoint(site, `/launch/${encodeURIComponent(upload)}`), {
    method: "POST",
  });
}

export async function getSiteDomains(
  site: string,
  signal: AbortSignal,
): Promise<SiteDomain[]> {
  return (
    await request(`/api/web/sites/${encodeURIComponent(site)}/domains`, {
      signal,
    })
  ).json();
}
