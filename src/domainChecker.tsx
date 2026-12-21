import { t } from "./locales/publish";
import { t as setup } from "./locales/domainSetup";
import { useState, useEffect } from "preact/hooks";
import { logError } from "./app.tsx";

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

export const freeDomainSuffixes = location.hostname.endsWith(".localhost")
  ? [`.${location.hostname}`, ".xmit.dev", ".madethis.site"]
  : [".xmit.dev", ".madethis.site"];

function presetLabel(domain: string) {
  const suffix = freeDomainSuffixes.find((s) =>
    domain.toLowerCase().endsWith(s),
  );
  return suffix ? domain.slice(0, -suffix.length) : domain;
}

// Validate preset subdomain (should be exactly 1 part)
export function validatePresetSubdomain(subdomain: string): {
  valid: boolean;
  error?: string;
} {
  if (!subdomain) return { valid: true };
  const subdomainOnly = presetLabel(subdomain);
  if (!subdomainOnly) return { valid: true };
  if (subdomainOnly.includes(".")) {
    return {
      valid: false,
      error: t("Subdomain must be a single part (e.g., mysite)"),
    };
  }
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i.test(subdomainOnly)) {
    return { valid: false, error: t("Invalid subdomain format") };
  }
  if (subdomainOnly.length > 63) {
    return { valid: false, error: t("Subdomain too long (max 63 characters)") };
  }
  return { valid: true };
}

export type DomainStatus = "Taken" | "Available" | "AlreadyPresent" | null;

export interface DomainCheckerState {
  domainMode: "preset" | "custom";
  setDomainMode: (mode: "preset" | "custom") => void;
  domain: string;
  setDomain: (domain: string) => void;
  presetDomain: string;
  setPresetDomain: (domain: string) => void;
  suffix: string;
  setSuffix: (suffix: string) => void;
  effectiveDomain: string;
  trimmedDomain: string;
  domainValidation: { valid: boolean; error?: string };
  showDomainError: boolean;
  domainStatus: DomainStatus;
  checkingDomain: boolean;
}

export function useDomainChecker(
  initialDomain = "",
  signedIn = false,
  draft?: URLSearchParams,
): DomainCheckerState {
  const initial = draft ? initialDomain : initialDomain.trim().toLowerCase();
  const freeSuffix = freeDomainSuffixes.find((s) =>
    initial.toLowerCase().endsWith(s),
  );
  const custom = draft?.get("mode") === "custom" || (!!initial && !freeSuffix);
  const free = custom ? draft?.get("free") ?? "" : initial;
  const initialSuffix = freeDomainSuffixes.find(
    (s) => free.toLowerCase().endsWith(s) || draft?.get("suffix") === s,
  );
  const [domainMode, setDomainMode] = useState<"preset" | "custom">(
    custom ? "custom" : "preset",
  );
  const [domain, setDomain] = useState(
    custom ? initial : draft?.get("custom") ?? "",
  );
  const [label, setLabel] = useState(presetLabel(free));
  const [suffix, setSuffix] = useState(initialSuffix ?? freeDomainSuffixes[0]);
  const presetDomain = label ? label + suffix : "";
  function setPresetDomain(value: string) {
    const selected = freeDomainSuffixes.find((s) =>
      value.toLowerCase().endsWith(s),
    );
    if (selected) setSuffix(selected);
    setLabel(presetLabel(value));
  }
  const [checked, setChecked] = useState<{
    key: string;
    status: DomainStatus;
  }>();

  const effectiveDomain = domainMode === "preset" ? presetDomain : domain;
  const trimmedDomain = effectiveDomain.trim().toLowerCase();

  const domainValidation =
    domainMode === "custom"
      ? validateDomain(trimmedDomain)
      : validatePresetSubdomain(presetDomain);
  const showDomainError =
    domainMode === "custom"
      ? !!trimmedDomain && !domainValidation.valid
      : !!presetDomain && !domainValidation.valid;

  const statusKey =
    trimmedDomain && domainValidation.valid
      ? JSON.stringify([trimmedDomain, signedIn])
      : "";
  const checkingDomain = !!statusKey && checked?.key !== statusKey;
  const domainStatus =
    statusKey && checked?.key === statusKey ? checked.status : null;
  useEffect(() => {
    if (!statusKey) return;
    const controller = new AbortController();
    async function check() {
      let status: DomainStatus = null;
      try {
        const response = await fetch(
          `/api/web/status?domain=${encodeURIComponent(trimmedDomain)}`,
          { signal: controller.signal },
        );
        if (response.ok) {
          const result = await response.text();
          if (
            result === "Available" ||
            result === "AlreadyPresent" ||
            result === "Taken"
          )
            status = result;
        }
      } catch (error) {
        if (!controller.signal.aborted)
          logError(error instanceof Error ? error : String(error));
      }
      if (!controller.signal.aborted) setChecked({ key: statusKey, status });
    }
    void check();
    return () => controller.abort();
  }, [statusKey]);

  return {
    domainMode,
    setDomainMode,
    domain,
    setDomain,
    presetDomain,
    setPresetDomain,
    suffix,
    setSuffix,
    effectiveDomain,
    trimmedDomain,
    domainValidation,
    showDomainError,
    domainStatus,
    checkingDomain,
  };
}

export function DomainChecker({
  state,
  radioName = "domainMode",
  suggestions,
}: {
  state: DomainCheckerState;
  radioName?: string;
  suggestions?: readonly string[];
}) {
  const {
    domainMode,
    setDomainMode,
    domain,
    setDomain,
    presetDomain,
    setPresetDomain,
    suffix,
    setSuffix,
    trimmedDomain,
    domainValidation,
    showDomainError,
    domainStatus,
    checkingDomain,
  } = state;

  function typeAddress(value: string) {
    const name = value.toLowerCase();
    if (domainMode === "custom") {
      setDomain(value);
    } else if (freeDomainSuffixes.some((s) => name.endsWith(s))) {
      setPresetDomain(value);
    } else if (suggestions?.includes(name)) {
      setDomain(value);
      setDomainMode("custom");
    } else {
      setPresetDomain(value ? value + suffix : "");
    }
  }

  return (
    <>
      <p>
        {t("You can deploy to any domain you own, or use a free subdomain.")}
      </p>
      <p class="domain-options">
        <label class="domain-choice">
          <input
            type="radio"
            name={radioName}
            value="preset"
            checked={domainMode === "preset"}
            onChange={() => setDomainMode("preset")}
          />{" "}
          {t("Free subdomain")}
        </label>
        <label class="domain-choice">
          <input
            type="radio"
            name={radioName}
            value="custom"
            checked={domainMode === "custom"}
            onChange={() => setDomainMode("custom")}
          />{" "}
          {t("Custom domain")}
        </label>
      </p>
      <p class="domain-inputs">
        <input
          type="text"
          aria-label={
            domainMode === "preset" ? t("Subdomain") : t("Custom domain name")
          }
          class={domainMode === "preset" ? "subdomain" : undefined}
          placeholder={domainMode === "preset" ? t("mysite") : "example.com"}
          value={domainMode === "preset" ? presetLabel(presetDomain) : domain}
          list={suggestions?.length ? `${radioName}-domains` : undefined}
          spellcheck={false}
          autoCapitalize="none"
          onInput={(e) => typeAddress(e.currentTarget.value)}
        />
        {domainMode === "preset" && (
          <select
            aria-label={t("Free domain suffix")}
            value={suffix}
            onChange={(e) => setSuffix(e.currentTarget.value)}
          >
            {freeDomainSuffixes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </p>
      {!!suggestions?.length && (
        <datalist id={`${radioName}-domains`}>
          {suggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
      {showDomainError && (
        <p class="files-error">⚠ {domainValidation.error}</p>
      )}
      {checkingDomain && trimmedDomain && (
        <p class="domain-pending">🔍 {t("Checking domain status…")}</p>
      )}
      {!checkingDomain &&
        domainStatus === "Available" &&
        domainMode === "preset" && (
          <p class="domain-available">✓ {t("Available")}</p>
        )}
      {!checkingDomain && domainStatus === "Taken" && (
        <p class="domain-taken">
          ⚠{" "}
          {domainMode === "custom"
            ? setup("Already in use on xmit")
            : t("Taken")}
        </p>
      )}
      {!checkingDomain && domainStatus === "AlreadyPresent" && (
        <p class="domain-present">ℹ {t("Already in your account")}</p>
      )}
    </>
  );
}
