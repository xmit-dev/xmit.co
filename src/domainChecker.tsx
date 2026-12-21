import { useEffect, useRef, useState } from "preact/hooks";
import { useAccount } from "./account";
import { t as setup } from "./locales/domainSetup";
import { t } from "./locales/publish";
import { resourceResult, useResource } from "./resource";
import { request } from "./siteFilesApi";

// Validate full domain
export function validateDomain(domain: string): {
  valid: boolean;
  error?: string;
} {
  if (!domain) return { valid: true };
  if (
    !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(
      domain,
    )
  ) {
    return { valid: false, error: t("Invalid domain format") };
  }
  if (domain.length > 253) {
    return { valid: false, error: t("Domain too long (max 253 characters)") };
  }
  const domainParts = domain.split(".");
  if (domainParts.some((part) => part.length > 63)) {
    return {
      valid: false,
      error: t("Domain label too long (max 63 characters per part)"),
    };
  }
  if (domainParts.length < 2) {
    return {
      valid: false,
      error: t("Domain must have at least two parts (e.g., example.com)"),
    };
  }
  return { valid: true };
}

const freeDomainSuffixes = location.hostname.endsWith(".localhost")
  ? [`.${location.hostname}`, ".xmit.dev", ".madethis.site"]
  : [".xmit.dev", ".madethis.site"];

export function isFreeSubdomain(host: string) {
  return freeDomainSuffixes.some((s) => host.endsWith(s));
}

interface AccountDomain {
  name: string;
  team: string;
  site: string;
}

type DomainStatus = "Taken" | "Available" | "AlreadyPresent";

function useStatus(host: string, account: string | undefined, delay: number) {
  const [revision, retry] = useState(0);
  const key = host && JSON.stringify([host, account, revision]);
  const [result, setResult] = useState<{
    key: string;
    status: DomainStatus | null;
  }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let status: DomainStatus | null = null;
      try {
        const response = await request(
          `/api/web/status?domain=${encodeURIComponent(host)}`,
          { signal: controller.signal },
        );
        const value = await response.text();
        if (
          value === "Available" ||
          value === "AlreadyPresent" ||
          value === "Taken"
        )
          status = value;
      } catch {
        // A failed check is never proof that an address is available.
      }
      if (!controller.signal.aborted) setResult({ key, status });
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, delay]);
  return {
    status: key && key === result?.key ? result.status : undefined,
    checking: !!key && result?.key !== key,
    checkAgain: () => retry((n) => n + 1),
  };
}

export function useDomainChecker(initialDomain = "") {
  const { data: user } = resourceResult(useAccount().account);
  const account = user ? JSON.stringify([user.name, user.teams]) : undefined;
  const [revision, refresh] = useState(0);
  const domainList = useResource(
    account && JSON.stringify([account, revision]),
    async (signal): Promise<AccountDomain[]> =>
      (await request("/api/web/account/domains", { signal })).json(),
  );
  const { data: domains, error } = resourceResult(domainList);
  const [input, setInput] = useState(initialDomain);
  const name = input.trim().toLowerCase();
  // A short name is a search. Never silently pick a suffix on submission.
  const label = name.includes(".") ? "" : name;
  const trimmedDomain = label ? "" : name;
  const domainValidation = validateDomain(
    label ? label + freeDomainSuffixes[0] : trimmedDomain,
  );
  const host = domainValidation.valid ? trimmedDomain : "";
  const { status, checking, checkAgain } = useStatus(host, account, 100);
  const existing = status === "AlreadyPresent";
  const match = existing ? domains?.find((d) => d.name === host) : undefined;
  const needsAccount = !!user && existing;
  const checkingDomain = checking || (needsAccount && !domainList);
  const failed =
    status === null || (needsAccount && (!!error || (!!domains && !match)));
  const free = isFreeSubdomain(host);
  return {
    account,
    domains,
    input,
    setInput,
    label,
    trimmedDomain,
    host,
    free,
    domainValidation,
    domainStatus: status,
    checkingDomain,
    failed,
    match,
    checkAgain: () => {
      checkAgain();
      if (needsAccount) refresh((n) => n + 1);
    },
  };
}

type Address = ReturnType<typeof useDomainChecker>;

function Suggestion({
  name,
  state,
  choose,
}: {
  name: string;
  state: Address;
  choose: (name: string) => void;
}) {
  const known = state.domains?.some((d) => d.name === name);
  const { status } = useStatus(known ? "" : name, state.account, 250);
  const tag = known ? "AlreadyPresent" : status;
  return (
    <button
      type="button"
      aria-label={name}
      aria-describedby={`status-${name}`}
      disabled={tag === "Taken"}
      onClick={() => choose(name)}
    >
      <code>{name}</code>
      <span
        id={`status-${name}`}
        class={tag === "Available" ? "suggestion-free" : undefined}
      >
        {isFreeSubdomain(name) && <span>{t("Free subdomain")} · </span>}
        {tag === "AlreadyPresent"
          ? t("Already in your account")
          : tag === "Available"
            ? t("Available")
            : tag === "Taken"
              ? t("Taken")
              : tag === null
                ? ""
                : "…"}
      </span>
    </button>
  );
}

export function DomainChecker({ state }: { state: Address }) {
  const {
    input,
    setInput,
    label,
    host,
    domainValidation,
    domains,
    domainStatus,
    free,
  } = state;
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const choices = new Set<string>();
  if (label && domainValidation.valid) {
    for (const suffix of freeDomainSuffixes) choices.add(label + suffix);
  }
  const query = input.trim().toLowerCase();
  if (query && domains && !state.match) {
    for (const { name } of domains) {
      if (choices.size >= 6) break;
      if (name !== query && name.startsWith(query)) choices.add(name);
    }
  }
  function choose(name: string) {
    setInput(name);
    field.current?.focus();
  }

  return (
    <>
      <p class="domain-hint" id="address-hint">
        {t("Type a name for a free address or enter a domain you own.")}
      </p>
      <div class="domain-inputs">
        <input
          ref={field}
          type="text"
          aria-label={t("Site address")}
          aria-describedby="address-hint"
          placeholder={t("mysite or example.com")}
          value={input}
          spellcheck={false}
          autoComplete="off"
          autoCapitalize="none"
          onInput={(event) => setInput(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && list.current) {
              event.preventDefault();
              list.current
                .querySelector<HTMLButtonElement>("button:enabled")
                ?.focus();
            }
          }}
        />
        {choices.size > 0 && (
          <div
            class="domain-suggestions"
            ref={list}
            role="group"
            aria-label={t("Suggested addresses")}
            onKeyDown={(event) => {
              if (event.key === "Escape") field.current?.focus();
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button:enabled",
                ),
              );
              const index = buttons.findIndex((e) => e === event.target);
              (
                buttons[index + (event.key === "ArrowUp" ? -1 : 1)] ??
                field.current
              )?.focus();
            }}
          >
            {Array.from(choices, (name) => (
              <Suggestion
                key={name}
                name={name}
                state={state}
                choose={choose}
              />
            ))}
          </div>
        )}
      </div>
      <div role="status" class="domain-status">
        {!domainValidation.valid ? (
          <p class="files-error">{domainValidation.error}</p>
        ) : state.checkingDomain ? (
          <p class="domain-pending">{t("Checking domain status…")}</p>
        ) : state.failed ? (
          <p>
            {t("Couldn’t check this address.")}{" "}
            <button
              type="button"
              class="domain-retry"
              onClick={state.checkAgain}
            >
              {setup("Check again")}
            </button>
          </p>
        ) : domainStatus === "AlreadyPresent" ? (
          <p class="domain-present">
            {free && <>{t("Free subdomain")} · </>}
            {t("Already in your account")}
          </p>
        ) : domainStatus === "Taken" ? (
          <p class="domain-taken">
            {free && <>{t("Free subdomain")} · </>}
            {setup("Already in use on xmit")}
          </p>
        ) : host && free && domainStatus === "Available" ? (
          <p class="domain-available">
            ✓ {t("Free subdomain")} · {t("Ready to publish")}
          </p>
        ) : null}
      </div>
    </>
  );
}
