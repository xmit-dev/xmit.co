import { getDirectory } from "./siteFilesApi";
import type { FileEntry } from "./siteFilesApi";

// Match the limits of the browser upload endpoint.
const MAX_FILES = 100;
const MIB = 1024 * 1024;
const MAX_DEPTH = 15;
const countError = `Choose at most ${MAX_FILES} files per upload.`;

export function filesSize(files: ReadonlyMap<string, File>) {
  let bytes = 0;
  for (const file of files.values()) bytes += file.size;
  return bytes;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MIB) return `${Number((bytes / 1024).toFixed(1))} KiB`;
  return `${Number((bytes / MIB).toFixed(1))} MiB`;
}

type UploadFile = { path: string; file: File };

export async function droppedFiles(
  transfer: DataTransfer,
): Promise<UploadFile[]> {
  // Capture entries and files synchronously while the drop data is readable.
  const items = Array.from(transfer.items)
    .filter((item) => item.kind === "file")
    .map(
      (
        item: DataTransferItem & { getAsEntry?: () => FileSystemEntry | null },
      ) => item.getAsEntry?.() ?? item.webkitGetAsEntry?.() ?? item.getAsFile(),
    );
  if (!items.length) {
    return Array.from(transfer.files, (file) => ({ path: file.name, file }));
  }

  const files: UploadFile[] = [];
  async function add(item: FileSystemEntry | File | null, parent = "") {
    if (!item) throw new Error("A dropped item could not be read.");
    const path = parent + item.name;
    if (path.split("/").length > MAX_DEPTH) {
      throw new Error(`${path} is nested more than ${MAX_DEPTH} levels deep.`);
    }
    if (item instanceof File || item.isFile) {
      if (files.length === MAX_FILES) throw new Error(countError);
      const file =
        item instanceof File
          ? item
          : await new Promise<File>((resolve, reject) =>
              (item as FileSystemFileEntry).file(resolve, reject),
            );
      files.push({ path, file });
    } else if (item.isDirectory) {
      const reader = (item as FileSystemDirectoryEntry).createReader();
      while (true) {
        const entries = await new Promise<FileSystemEntry[]>(
          (resolve, reject) => reader.readEntries(resolve, reject),
        );
        if (!entries.length) break;
        for (const entry of entries) await add(entry, `${path}/`);
      }
    }
  }

  for (const item of items) await add(item);
  return files;
}

export function stageFiles(
  directory: string,
  pending: ReadonlyMap<string, File>,
  added: readonly UploadFile[],
) {
  if (!added.length) throw new Error("No files found in the selection.");
  if (pending.size + added.length > MAX_FILES) throw new Error(countError);
  const files = new Map(pending);
  for (const { path, file } of added) {
    const destination = directory ? `${directory}/${path}` : path;
    if (file.size > 16 * MIB) throw new Error(`${destination} exceeds 16 MiB.`);
    if (files.has(destination))
      throw new Error(`${destination} is already queued.`);
    files.set(destination, file);
  }
  validateFilePaths(files, MAX_DEPTH);
  if (filesSize(files) > 32 * MIB)
    throw new Error("The upload exceeds 32 MiB.");
  return files;
}

export function validateFilePaths(
  files: ReadonlyMap<string, unknown>,
  maxDepth: number,
) {
  const encoder = new TextEncoder();
  for (const path of files.keys()) {
    const parts = path.split("/");
    if (parts.length > maxDepth) {
      throw new Error(`${path} is nested more than ${maxDepth} levels deep.`);
    }
    if (
      encoder.encode(path).length > 4096 ||
      parts.some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /\p{Cc}/u.test(part) ||
          encoder.encode(part).length > 255,
      )
    ) {
      throw new Error(`Invalid file path: ${path}`);
    }
    for (
      let slash = path.indexOf("/");
      slash !== -1;
      slash = path.indexOf("/", slash + 1)
    ) {
      const parent = path.slice(0, slash);
      if (files.has(parent))
        throw new Error(`${parent} is queued as both a file and a folder.`);
    }
  }
}

export async function countReplacements(
  site: string,
  upload: string,
  directory: string,
  entries: FileEntry[],
  paths: Iterable<string>,
) {
  const byName = (children: FileEntry[]) =>
    new Map(children.map((entry) => [entry.name, entry]));
  const folders = new Map([[directory, byName(entries)]]);
  let replacing = 0;
  for (const path of paths) {
    let parent = path.startsWith(`${directory}/`) ? directory : "";
    const parts = (parent ? path.slice(parent.length + 1) : path).split("/");
    if (!folders.has(parent)) {
      folders.set(parent, byName(await getDirectory(site, upload, parent)));
    }
    for (const [index, part] of parts.entries()) {
      const existing = folders.get(parent)?.get(part);
      if (!existing) break;
      const leaf = index === parts.length - 1;
      parent = parent ? `${parent}/${part}` : part;
      if (existing.directory === leaf) {
        throw new Error(
          existing.directory
            ? `A folder already exists at ${parent}.`
            : `A file blocks the folder ${parent}.`,
        );
      }
      if (leaf) {
        replacing++;
      } else if (!folders.has(parent)) {
        folders.set(parent, byName(await getDirectory(site, upload, parent)));
      }
    }
  }
  return replacing;
}
