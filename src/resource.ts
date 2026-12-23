import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";

type Resource<T> = { key: string; data: T } | { key: string; error: Error };

export function resourceResult<T>(result: Resource<T> | undefined) {
  return {
    data: result && "data" in result ? result.data : undefined,
    error: result && "error" in result ? result.error : undefined,
  };
}

interface Subscription {
  path?: string;
  version?: string;
  refresh: (version?: string) => void;
}

const session = signal(0);
const resources = new Map<AbortSignal, Subscription>();
const streams: (() => void)[] = [];
let timer: number | undefined;

export function listen(url: string, receive: (data: string) => void) {
  if (typeof EventSource === "undefined") return () => {};
  let source: EventSource | undefined;
  let retry: number | undefined;
  function close() {
    clearTimeout(retry);
    source?.close();
    source = undefined;
  }
  function connect() {
    close();
    const events = new EventSource(url);
    source = events;
    events.onmessage = ({ data }) => {
      if (events === source) receive(data);
    };
    // EventSource retries interrupted streams itself, but HTTP errors
    // during a restart can leave it permanently closed.
    events.onerror = () => {
      if (events === source && events.readyState === EventSource.CLOSED)
        retry = window.setTimeout(connect, 5000);
    };
  }
  function restore(event: PageTransitionEvent) {
    if (event.persisted) connect();
  }
  connect();
  window.addEventListener("pagehide", close);
  window.addEventListener("pageshow", restore);
  return () => {
    close();
    window.removeEventListener("pagehide", close);
    window.removeEventListener("pageshow", restore);
  };
}

function disconnect() {
  clearTimeout(timer);
  for (const close of streams.splice(0)) close();
}

// Batch mounts and route changes. A stream gives us current versions on every
// connection, including after a network interruption or a change of paths.
function subscribe() {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    disconnect();
    const paths = new Set<string>();
    for (const { path } of resources.values()) if (path) paths.add(path);
    const all = [...paths];
    for (let start = 0; start < all.length; start += 64) {
      const batch = all.slice(start, start + 64);
      const params = new URLSearchParams();
      for (const path of batch) params.append("path", path);
      streams.push(
        listen(`/api/web/events?${params}`, (data) => {
          const changes: [number, string][] = JSON.parse(data);
          for (const [index, version] of changes) {
            for (const resource of resources.values()) {
              if (resource.path === batch[index]) resource.refresh(version);
            }
          }
        }),
      );
    }
  }, 30);
}

export function sessionChanged() {
  disconnect();
  session.value++;
}

// Associate each resource's GET with its lifetime via the signal already
// passed through the API helpers. Only versioned responses are watchable.
export async function fetchResource(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  const resource = options?.signal && resources.get(options.signal);
  if (resource && response.status < 500) {
    resource.version = response.headers.get("x-xmit-version") ?? undefined;
    const path = resource.version ? url : undefined;
    if (path !== resource.path) {
      resource.path = path;
      subscribe();
    }
  }
  return response;
}

export function useResource<T>(
  key: string | undefined,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const generation = session.value;
  const [value, setValue] = useState<Resource<T> & { generation: number }>();
  useEffect(() => {
    if (key === undefined) return;
    const controller = new AbortController();
    const { signal } = controller;
    let loading = false;
    let pending: string | undefined;
    let retry: number | undefined;
    let delay = 1000;
    const resource: Subscription = {
      async refresh(version) {
        if (loading) {
          pending = version;
          return;
        }
        if (version && version === resource.version) return;
        clearTimeout(retry);
        loading = true;
        try {
          const data = await load(signal);
          if (!signal.aborted) setValue({ key, generation, data });
          delay = 1000;
        } catch (error) {
          if (signal.aborted) return;
          const transient =
            error instanceof TypeError ||
            (error instanceof Error &&
              "status" in error &&
              Number(error.status) >= 500);
          if (transient) {
            retry = window.setTimeout(resource.refresh, delay);
            delay = Math.min(delay * 2, 60_000);
          }
          setValue((old) =>
            transient &&
            old?.key === key &&
            old.generation === generation &&
            "data" in old
              ? old
              : { key, generation, error: error as Error },
          );
        } finally {
          loading = false;
          if (pending && !signal.aborted) {
            const next = pending;
            pending = undefined;
            resource.refresh(next);
          }
        }
      },
    };
    resources.set(signal, resource);
    resource.refresh();
    return () => {
      controller.abort();
      clearTimeout(retry);
      resources.delete(signal);
      if (resource.path) subscribe();
    };
  }, [key, generation]);
  return value?.key === key && value?.generation === generation
    ? value
    : undefined;
}
