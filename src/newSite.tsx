import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useEffect, useState } from "preact/hooks";
import { Layout, useAccount } from "./nativeAdmin";
import { DomainChecker, freeDomainSuffixes, useDomainChecker } from "./domainChecker";
import { request } from "./siteFilesApi";
import { enroll, signin } from "./webauthn";

export function NewSite({ team, domain }: { team?: string; domain?: string }) {
  const { account, busy, message, authorize } = useAccount();
  const user = account && "data" in account && account.data;
  const [selected, setSelected] = useState(team || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const chosen = user && (user.teams.find(t => t.id === selected) || user.teams[0]);
  const checker = useDomainChecker();
  useEffect(() => {
    if (!domain) return;
    if (freeDomainSuffixes.some(s => domain.endsWith(s))) checker.setPresetDomain(domain);
    else { checker.setDomainMode("custom"); checker.setDomain(domain); }
  }, [domain]);
  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!chosen || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await request(`/api/web/account/teams/${chosen.id}/sites`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: checker.trimmedDomain }),
      });
      const site = await response.json();
      route(`/admin/site/${encodeURIComponent(site.id)}/files`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setSaving(false); }
  }
  return <Layout>
    <p class="breadcrumb"><Link href="/admin">← Admin</Link></p>
    <h1><span class="icon">🌐</span>New site</h1>
    {!account ? <p role="status">Loading account…</p> : "error" in account ? <p role="alert">{account.error.message}</p> :
      !user ? <p><button disabled={busy} onClick={() => authorize(enroll)}>🤗 Sign up</button>{" "}
        <button disabled={busy} onClick={() => authorize(signin)}>🚪 Sign in</button></p> :
      !chosen ? <p><Link href="/admin">Create or join a team</Link> to publish your site.</p> :
      <section><form onSubmit={create}>
        <label>Publishing team{" "}<select value={chosen.id} onChange={e => setSelected(e.currentTarget.value)}>
          {user.teams.map(t => <option key={t.id} value={t.id}>{t.name || `Team #${t.id}`}</option>)}
        </select></label>
        <DomainChecker state={checker} />
        {checker.domainMode === "custom" && <p>Set a TXT record on your domain with <code>xmit={chosen.id}</code> to verify ownership.</p>}
        <button class="add" disabled={saving || !user.canWrite || !checker.trimmedDomain || !checker.domainValidation.valid || checker.domainStatus === "Taken"}>
          {saving ? "Opening editor…" : checker.domainStatus === "AlreadyPresent" ? "Open site editor" : "Create site and open editor"}
        </button>
      </form></section>}
    {(error || message) && <p role="alert">{error || message}</p>}
  </Layout>;
}
