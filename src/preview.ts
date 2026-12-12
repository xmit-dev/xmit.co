export function previewURL(site: number | string, upload: number | string) {
  return `${window.location.protocol}//${site}-${upload}.preview.${window.location.host}/`;
}

export function previewTarget(raw: string) {
  try {
    const target = new URL(raw);
    const match = /^(0|[1-9]\d*)-([1-9]\d*)\.preview\.(.+)$/.exec(
      target.hostname,
    );
    if (
      target.protocol !== window.location.protocol ||
      (target.protocol !== "https:" &&
        !(
          target.protocol === "http:" &&
          window.location.hostname.endsWith(".localhost")
        )) ||
      target.username ||
      target.password ||
      target.port !== window.location.port ||
      !match ||
      match[3] !== window.location.hostname
    ) {
      return undefined;
    }
    return { target, site: match[1], upload: match[2] };
  } catch {
    return undefined;
  }
}
