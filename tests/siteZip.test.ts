import { expect, test } from "bun:test";
import {
  BlobWriter,
  Uint8ArrayReader,
  ZipWriter,
} from "@zip.js/zip.js/lib/zip-core-native.js";
import { readSiteZip } from "../src/siteZip";
import { replaceSite } from "../src/siteFilesApi";

async function archive(paths: string[]) {
  const zip = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  for (const path of paths) {
    if (path.endsWith("/")) await zip.add(path, undefined, { directory: true });
    else
      await zip.add(path, new Uint8ArrayReader(new Uint8Array([0, 128, 255])));
  }
  return new File([await zip.close()], "site.zip");
}

test("unwraps the site folder, ignores macOS metadata and preserves binary assets", async () => {
  const zip = await archive([
    ".DS_Store",
    "__MACOSX/._site",
    "site/assets/café.png",
    "site/index.html",
    "site/about/index.html",
  ]);
  const { files } = await readSiteZip(zip);
  expect([...files.keys()]).toEqual([
    "assets/café.png",
    "index.html",
    "about/index.html",
  ]);
  expect(await (await files.get("assets/café.png")!()).bytes()).toEqual(
    new Uint8Array([0, 128, 255]),
  );
});

test("unwraps a single Finder folder even without index.html", async () => {
  const zip = await archive([
    "My Site/",
    "__MACOSX/._My Site",
    "My Site/.DS_Store",
    "My Site/home.htm",
    "__MACOSX/My Site/._home.htm",
    "My Site/assets/logo.svg",
  ]);
  const { files, expanded } = await readSiteZip(zip);
  expect([...files.keys()]).toEqual(["home.htm", "assets/logo.svg"]);
  expect(expanded).toBe(6);
});

test("strips only one folder and keeps nested pages in place", async () => {
  const zip = await archive(["site/docs/index.html", "site/docs/page.html"]);
  const { files } = await readSiteZip(zip);
  expect([...files.keys()]).toEqual(["docs/index.html", "docs/page.html"]);
});

test("keeps paths when there are root files or sibling folders", async () => {
  for (const paths of [
    ["site/index.html", "robots.txt"],
    ["site/index.html", "site-images/logo.svg"],
    ["home.htm"],
  ]) {
    const { files } = await readSiteZip(await archive(paths));
    expect([...files.keys()]).toEqual(paths);
  }
});

test("keeps the root homepage and accepts more than 100 files", async () => {
  const paths = [
    "index.html",
    ...Array.from({ length: 101 }, (_, i) => `${i}/index.html`),
  ];
  expect([...(await readSiteZip(await archive(paths))).files.keys()]).toEqual(
    paths,
  );
});

test("rejects empty, corrupt, unsafe or ambiguous archives", async () => {
  await expect(readSiteZip(await archive([]))).rejects.toThrow("No site files");
  await expect(readSiteZip(new File(["broken"], "bad.zip"))).rejects.toThrow();
  for (const paths of [
    ["a", "a/b"],
    ["a", "./a"],
    ["site/.env"],
    ["site/../index.html"],
  ]) {
    const zip = await archive(paths);
    await expect(readSiteZip(zip)).rejects.toThrow();
  }
});

test("checks hashes in batches and sends only one copy of each missing file", async () => {
  const files = new Map<string, Blob>();
  for (let i = 0; i < 105; i++) files.set(`${i}.txt`, new Blob([String(i)]));
  files.set("copy.txt", files.get("0.txt")!);
  const batches: number[] = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith("/missing")) {
        const hashes = JSON.parse(String(init!.body));
        batches.push(hashes.length);
        return Response.json(hashes.slice(0, 1));
      }
      const query = new URL(String(url), "https://xmit.localhost").searchParams;
      expect(query.get("replace")).toBe("true");
      expect(query.get("upload")).toBe("0");
      const body = init!.body as FormData;
      expect(body.getAll("file").map((file) => (file as File).name)).toEqual([
        "0.txt",
        "100.txt",
      ]);
      expect(body.getAll("hash")).toHaveLength(104);
      return Response.json({ upload: "2" });
    };
    expect(await replaceSite("42", files, () => {})).toBe("2");
    expect(batches).toEqual([100, 5]);
  } finally {
    globalThis.fetch = original;
  }
});

test("stages large sets once and saves one complete draft across batches", async () => {
  const files = new Map<string, () => Promise<Blob>>();
  for (let i = 0; i <= 1000; i++)
    files.set(`${i}.txt`, async () => new Blob([String(i)]));
  files.set("copy.txt", files.get("0.txt")!);
  const writes: string[] = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      const path = new URL(String(url), "https://xmit.localhost").pathname;
      if (path.endsWith("/missing"))
        return Response.json(JSON.parse(String(init!.body)));
      const body = init!.body as FormData;
      writes.push(path);
      if (path.endsWith("/parts")) {
        expect(body.getAll("file")).toHaveLength(1000);
        expect(body.has("hash")).toBe(false);
        return new Response(null, { status: 204 });
      }
      expect(body.getAll("file").map((file) => (file as File).name)).toEqual([
        "1000.txt",
      ]);
      const refs = body.getAll("hash") as File[];
      expect(refs).toHaveLength(1001);
      expect(refs.at(-1)!.name).toBe("copy.txt");
      expect(await refs.at(-1)!.text()).toBe(await refs[0].text());
      return Response.json({ upload: "3" });
    };
    expect(await replaceSite("42", files, () => {})).toBe("3");
    expect(writes).toEqual([
      "/api/web/files/42/parts",
      "/api/web/files/42/upload",
    ]);
  } finally {
    globalThis.fetch = original;
  }
});
