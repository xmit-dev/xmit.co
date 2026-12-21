import { useEffect, useState } from "preact/hooks";

type Resource<T> = { key: string; data: T } | { key: string; error: Error };

export function resourceResult<T>(result: Resource<T> | undefined) {
  return {
    data: result && "data" in result ? result.data : undefined,
    error: result && "error" in result ? result.error : undefined,
  };
}

export function useResource<T>(
  key: string | undefined,
  load: (signal: AbortSignal) => Promise<T>,
  pollWhile?: (data: T) => boolean,
) {
  const [value, setValue] = useState<Resource<T>>();
  useEffect(() => {
    if (key === undefined) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let delay = 5000;
    function poll() {
      if (document.hidden) {
        document.addEventListener("visibilitychange", poll, {
          once: true,
          signal: controller.signal,
        });
      } else refresh();
    }
    const refresh = () => {
      load(controller.signal).then(
        (data) => {
          if (controller.signal.aborted) return;
          setValue({ key, data });
          if (pollWhile?.(data)) {
            timer = window.setTimeout(poll, delay);
            delay = Math.min(delay * 2, 60_000);
          }
        },
        (error: Error) => {
          if (!controller.signal.aborted) setValue({ key, error });
        },
      );
    };
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key]);
  return value && value.key === key ? value : undefined;
}
