import { bytesToHex } from "@noble/hashes/utils.js";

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
  httpChallengeFailure?: "unreachable" | "unsupportedRedirect";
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
  const url = endpoint(site, "/upload", { upload, operation, create: String(create) });
  let response: Response;
  try {
    const body = await incrementalUpload(site, files);
    response = await request(url, { method: "POST", body });
  } catch (error) {
    // Existing servers may still receive requests during a rollout. A part can
    // also disappear between the missing-hash check and saving the upload.
    if (!(error instanceof FilesError) || !(
      error.status === 404 || error.status === 405 || error.status === 422 ||
      (error.status === 400 && error.message === "Expected a file field")
    )) throw error;
    const body = new FormData();
    for (const [path, contents] of files)
      body.append("file", contents, encodeURIComponent(path));
    response = await request(url, { method: "POST", body });
  }
  const result: { upload: string } = await response.json();
  return result.upload;
}

export async function replaceSite(
  site: string,
  files: ReadonlyMap<string, Blob>,
  progress: (message: string) => void,
): Promise<string> {
  const url = endpoint(site, "/upload", {
    upload: "0",
    replace: "true",
    operation: crypto.randomUUID(),
  });
  // A referenced part can disappear before commit. Recheck instead of
  // falling back to sending the entire site, including duplicate contents.
  for (let attempt = 0; ; attempt++) {
    progress("Checking for changes…");
    const body = await incrementalUpload(site, files);
    progress("Saving draft…");
    try {
      const response = await request(url, { method: "POST", body });
      return (await response.json()).upload;
    } catch (error) {
      if (attempt || !(error instanceof FilesError) || error.status !== 422)
        throw error;
    }
  }
}

async function incrementalUpload(site: string, files: ReadonlyMap<string, Blob>) {
  const { blake3 } = await import("@noble/hashes/blake3.js");
  const hashed: { path: string; hash: string; contents: Blob }[] = [];
  const chunkSize = 1024 * 1024;
  for (const [path, contents] of files) {
    const hash = blake3.create();
    for (let offset = 0; offset < contents.size; offset += chunkSize) {
      const bytes = await contents.slice(offset, offset + chunkSize).arrayBuffer();
      hash.update(new Uint8Array(bytes));
    }
    hashed.push({ path, hash: bytesToHex(hash.digest()), contents });
  }
  const hashes = [...new Set(hashed.map((file) => file.hash))];
  const remaining = new Set<string>();
  const batch = 100;
  for (let i = 0; i < hashes.length; i += batch) {
    const missing: string[] = await (
      await request(endpoint(site, "/missing"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(hashes.slice(i, i + batch)),
      })
    ).json();
    for (const hash of missing) remaining.add(hash);
  }
  const body = new FormData();
  for (const { path, hash, contents } of hashed) {
    const filename = encodeURIComponent(path);
    if (remaining.delete(hash)) body.append("file", contents, filename);
    else body.append("hash", new Blob([hash]), filename);
  }
  return body;
}

export async function launchUpload(site: string, upload: string) {
  await request(endpoint(site, `/launch/${encodeURIComponent(upload)}`), {
    method: "POST",
  });
}

export async function deleteUpload(site: string, upload: string) {
  await request(endpoint(site, `/upload/${encodeURIComponent(upload)}`), {
    method: "DELETE",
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
