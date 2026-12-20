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

// Strip a common wrapper only when it puts the site's homepage at the root.
function siteRoot(entries: ReadonlyMap<string, FileEntry>) {
  if (entries.has("index.html")) return "";
  const paths = [...entries.keys()];
  const first = paths[0];
  for (let i = first.indexOf("/"); i !== -1; i = first.indexOf("/", i + 1)) {
    const prefix = first.slice(0, i + 1);
    if (
      entries.has(prefix + "index.html") &&
      paths.every((path) => path.startsWith(prefix))
    )
      return prefix;
  }
  return "";
}

export async function readSiteZip(archive: File) {
  if (archive.size > 100_000_000)
    throw new Error("Choose a ZIP of 100 MB or less.");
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
      if (entry.encrypted) throw new Error("Choose a ZIP without a password.");
      if (entry.symlink)
        throw new Error(`Replace the symbolic link at ${path} with a file.`);
      if (/(^|\/)(\.env(\.[^/]*)?|\.git)(\/|$)/i.test(path))
        throw new Error(
          `Remove ${path} from the ZIP. Include only public site files.`,
        );
      if (entries.has(path))
        throw new Error(`The ZIP contains two files at ${path}.`);
      // Bound the file list and expanded data before inflating any entry.
      pathBytes += encoder.encode(path).length + 32;
      if (pathBytes > 16 * 1024 * 1024)
        throw new Error("The site file list is too large.");
      expanded += entry.uncompressedSize;
      if (expanded > 256 * 1024 * 1024)
        throw new Error("This site exceeds 256 MiB when unzipped.");
      entries.set(path, entry);
    }
    if (!entries.size) throw new Error("No site files found in this ZIP.");
    validateFilePaths(entries, 32);
    const root = siteRoot(entries);
    const files = new Map<string, Blob>();
    for (const [path, entry] of entries) {
      files.set(path.slice(root.length), await entry.getData(new BlobWriter()));
    }
    return files;
  } catch (error) {
    if (error instanceof Error) {
      if (
        [ERR_BAD_FORMAT, ERR_EOCDR_NOT_FOUND, ERR_INVALID_CRC32].includes(
          error.message,
        )
      )
        throw new Error(
          "The ZIP is invalid or damaged. Try downloading it again.",
        );
      if (error.message === ERR_UNSAFE_FILENAME)
        throw new Error(
          "Use relative paths inside the ZIP with no parent folders (..).",
        );
    }
    throw error;
  } finally {
    await reader.close();
  }
}
