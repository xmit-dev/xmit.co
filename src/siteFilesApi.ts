import { fetchResource } from "./resource";
import { t } from "./locales/files";
import { LocalizedError, serverError } from "./serverError";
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
  httpChallengeHost?: string;
}

export class FilesError extends LocalizedError {
  constructor(
    readonly status: number,
    readonly rawMessage?: string,
  ) {
    super(() => {
      if (rawMessage !== undefined) return serverError(rawMessage);
      return status === 404
        ? t("The file service or requested upload is unavailable.")
        : t("The file service returned HTTP {status}.", { status });
    });
  }
}

function endpoint(site: string, action = "", query?: Record<string, string>) {
  const suffix = query ? `?${new URLSearchParams(query)}` : "";
  return `/api/web/files/${encodeURIComponent(site)}${action}${suffix}`;
}

export async function request(url: string, options?: RequestInit) {
  const response = await fetchResource(url, options);
  if (response.ok) return response;

  const body = await response.json().catch(() => null);
  throw new FilesError(
    response.status,
    typeof body?.error === "string" ? body.error : undefined,
  );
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
  const url = endpoint(site, "/upload", {
    upload,
    operation,
    create: String(create),
  });
  let response: Response;
  try {
    const body = await incrementalUpload(site, files);
    response = await request(url, { method: "POST", body });
  } catch (error) {
    // Existing servers may still receive requests during a rollout. A part can
    // also disappear between the missing-hash check and saving the upload.
    if (
      !(error instanceof FilesError) ||
      !(
        error.status === 404 ||
        error.status === 405 ||
        error.status === 422 ||
        (error.status === 400 && error.rawMessage === "Expected a file field")
      )
    )
      throw error;
    const body = new FormData();
    for (const [path, contents] of files)
      body.append("file", contents, encodeURIComponent(path));
    response = await request(url, { method: "POST", body });
  }
  const result: { upload: string } = await response.json();
  return result.upload;
}

type UploadSource = Blob | (() => Promise<Blob>);

export type UploadProgress =
  | "checking"
  | "saving"
  | { phase: "checking" | "uploading"; checked: number; total: number };

export async function replaceSite(
  site: string,
  files: ReadonlyMap<string, UploadSource>,
  progress: (activity: UploadProgress) => void,
): Promise<string> {
  const url = endpoint(site, "/upload", {
    upload: "0",
    replace: "true",
    operation: crypto.randomUUID(),
  });
  // A referenced part can disappear before commit. Recheck instead of
  // falling back to sending the entire site, including duplicate contents.
  for (let attempt = 0; ; attempt++) {
    const body = await incrementalUpload(site, files, progress);
    progress("saving");
    try {
      const response = await request(url, { method: "POST", body });
      return (await response.json()).upload;
    } catch (error) {
      if (attempt || !(error instanceof FilesError) || error.status !== 422)
        throw error;
    }
  }
}

async function missingHashes(site: string, hashes: string[]) {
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
  return remaining;
}

async function incrementalUpload(
  site: string,
  files: ReadonlyMap<string, UploadSource>,
  progress?: (activity: UploadProgress) => void,
) {
  const { blake3 } = await import("@noble/hashes/blake3.js");
  const hashed = new Map<string, string>();
  const seen = new Set<string>();
  const pending = new Map<string, Blob>();
  const chunkSize = 1024 * 1024;
  const batchBytes = 32 * chunkSize;
  let bytes = 0;

  // Stage large imports as we read them. Retain only the path and hash of
  // each staged file, so an expanded site needn't fit in memory or one POST.
  async function stage() {
    const missing = await missingHashes(site, [...pending.keys()]);
    if (missing.size) {
      progress?.({
        phase: "uploading",
        checked: hashed.size,
        total: files.size,
      });
      const body = new FormData();
      for (const hash of missing) body.append("file", pending.get(hash)!, hash);
      await request(endpoint(site, "/parts"), { method: "POST", body });
    }
    pending.clear();
    bytes = 0;
  }

  progress?.("checking");
  for (const [path, source] of files) {
    const contents = typeof source === "function" ? await source() : source;
    const hash = blake3.create();
    for (let offset = 0; offset < contents.size; offset += chunkSize) {
      const chunk = contents.slice(offset, offset + chunkSize);
      hash.update(new Uint8Array(await chunk.arrayBuffer()));
    }
    const digest = bytesToHex(hash.digest());
    if (!seen.has(digest)) {
      if (
        pending.size &&
        (bytes + contents.size > batchBytes || pending.size >= 1000)
      ) {
        await stage();
        progress?.({
          phase: "checking",
          checked: hashed.size,
          total: files.size,
        });
      }
      pending.set(digest, contents);
      seen.add(digest);
      bytes += contents.size;
    }
    hashed.set(path, digest);
    // Keep an oversized individual file separate from the final manifest.
    if (bytes > batchBytes) await stage();
  }

  const remaining = await missingHashes(site, [...pending.keys()]);
  const body = new FormData();
  for (const [path, hash] of hashed) {
    const filename = encodeURIComponent(path);
    if (remaining.delete(hash))
      body.append("file", pending.get(hash)!, filename);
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
