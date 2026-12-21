import { LocalizedError } from "./serverError";
import { t } from "./locales/files";
import {
  BlobReader,
  BlobWriter,
  ERR_BAD_FORMAT,
  ERR_EOCDR_NOT_FOUND,
  ERR_INVALID_CRC32,
  ERR_UNSAFE_FILENAME,
  type FileEntry,
  ZipReader,
} from "@zip.js/zip.js/lib/zip-core-native.js";
import { validateFilePaths } from "./siteFileUploads";

// Finder includes the folder itself when compressing a site folder.
function siteRoot(paths: Iterable<string>) {
  let root = "";
  for (const path of paths) {
    if (!root) {
      const slash = path.indexOf("/");
      if (slash === -1) return "";
      root = path.slice(0, slash + 1);
    } else if (!path.startsWith(root)) return "";
  }
  return root;
}

async function extract(entry: FileEntry) {
  try {
    return await entry.getData(new BlobWriter());
  } catch (error) {
    if (error instanceof Error && error.message === ERR_INVALID_CRC32)
      throw new LocalizedError(() =>
        t("{file} is damaged. Try downloading the ZIP again.", {
          file: entry.filename,
        }),
      );
    throw error;
  }
}

export async function readSiteZip(archive: File) {
  if (archive.size > 100_000_000)
    throw new LocalizedError(() => t("Choose a ZIP of 100 MB or less."));
  const reader = new ZipReader(new BlobReader(archive), {
    useWebWorkers: false,
    checkCrc32: true,
    checkOverlappingEntry: true,
    normalizeFilename: (name) =>
      name.replaceAll("\\", "/").replace(/^(\.\/)+/, ""),
  });
  const entries = new Map<string, FileEntry>();
  const encoder = new TextEncoder();
  let pathBytes = 0;
  let expanded = 0;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      const path = entry.filename;
      if (entry.directory || /(^|\/)(__MACOSX|\.DS_Store)(\/|$)/.test(path))
        continue;
      if (entry.encrypted)
        throw new LocalizedError(() => t("Choose a ZIP without a password."));
      if (entry.symlink)
        throw new LocalizedError(() =>
          t("Replace the symbolic link at {path} with a file.", { path }),
        );
      if (/(^|\/)(\.env(\.[^/]*)?|\.git)(\/|$)/i.test(path))
        throw new LocalizedError(() =>
          t("Remove {path} from the ZIP. Include only public site files.", {
            path,
          }),
        );
      if (entries.has(path))
        throw new LocalizedError(() =>
          t("The ZIP contains two files at {path}.", { path }),
        );
      // A file needs to fit in one multipart request. The site can span many.
      pathBytes += encoder.encode(path).length + 32;
      if (pathBytes > 16 * 1024 * 1024)
        throw new LocalizedError(() => t("The site file list is too large."));
      if (entry.uncompressedSize >= 256 * 1024 * 1024)
        throw new LocalizedError(() =>
          t("{path} is too large for a single file upload.", { path }),
        );
      expanded += entry.uncompressedSize;
      entries.set(path, entry);
    }
    if (!entries.size)
      throw new LocalizedError(() => t("No site files found in this ZIP."));
    validateFilePaths(entries, 32);
    const root = siteRoot(entries.keys());
    const files = new Map<string, () => Promise<Blob>>();
    for (const [path, entry] of entries) {
      files.set(path.slice(root.length), () => extract(entry));
    }
    return { files, expanded };
  } catch (error) {
    if (error instanceof Error) {
      if ([ERR_BAD_FORMAT, ERR_EOCDR_NOT_FOUND].includes(error.message))
        throw new LocalizedError(() =>
          t("The ZIP is invalid or damaged. Try downloading it again."),
        );
      if (error.message === ERR_UNSAFE_FILENAME)
        throw new LocalizedError(() =>
          t("Use relative paths inside the ZIP with no parent folders (..)."),
        );
    }
    throw error;
  } finally {
    await reader.close();
  }
}
