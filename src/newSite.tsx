import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useEffect, useState } from "preact/hooks";
import { useAccount } from "./account";
import type { DomainCheckerState } from "./domainChecker";
import { request } from "./siteFilesApi";
import { enroll, signin } from "./webauthn";

// Preserve bookmarks made when the browser editor had its own setup page.
export function NewSite({ team, domain }: { team?: string; domain?: string }) {
  useEffect(() => {
    const params = new URLSearchParams();
    if (domain) params.set("domain", domain);
    if (team) params.set("team", team);
    params.set("deploy", "browser");
    route(`/docs?${params}`, true);
  }, [team, domain]);
  return null;
}

export function BrowserPublisher({
  team,
  domain,
}: {
  team?: string;
  domain: DomainCheckerState;
}) {
  const { account, busy, message, authorize } = useAccount();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setError(""), [team, domain.trimmedDomain]);

  if (!account) return <p role="status">Loading account…</p>;
  if ("error" in account) return <p role="alert">{account.error.message}</p>;
  if (!account.data)
    return (
      <>
        <button disabled={busy} onClick={() => authorize(enroll)}>
          🤗 Sign up
        </button>{" "}
        <button disabled={busy} onClick={() => authorize(signin)}>
          🚪 Sign in
        </button>
        {message && <p role="alert">{message}</p>}
      </>
    );
  if (!team)
    return (
      <p>
        <Link href="/admin">Create or join a team</Link> to publish your site.
      </p>
    );

  async function openEditor() {
    setSaving(true);
    setError("");
    try {
      const response = await request(`/api/web/account/teams/${team}/sites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domain.trimmedDomain }),
      });
      const site = await response.json();
      route(`/admin/site/${encodeURIComponent(site.id)}/files`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <p>
        Edit your files online, preview your changes, then launch when you’re
        ready.
      </p>
      <button
        type="button"
        disabled={
          saving ||
          !account.data.canWrite ||
          domain.checkingDomain ||
          !domain.trimmedDomain ||
          !domain.domainValidation.valid ||
          domain.domainStatus === "Taken"
        }
        onClick={openEditor}
      >
        {saving
          ? "Opening editor…"
          : domain.domainStatus === "AlreadyPresent"
            ? "Open site editor"
            : "Create site and open editor"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
