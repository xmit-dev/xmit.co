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
) {
  const [value, setValue] = useState<Resource<T>>();
  useEffect(() => {
    if (key === undefined) return;
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setValue({ key, data });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setValue({ key, error });
      },
    );
    return () => controller.abort();
  }, [key]);
  return value && value.key === key ? value : undefined;
}
