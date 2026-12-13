import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useState } from "preact/hooks";
import { useAccount } from "./account";
import { DomainChecker, useDomainChecker } from "./domainChecker";
import { Footer } from "./footer";
import { Header } from "./header";
import { resourceResult } from "./siteFiles";
import { request } from "./siteFilesApi";
import { enroll, signin } from "./webauthn";

export function NewSite({ team, domain }: { team?: string; domain?: string }) {
  const { account, authorize, busy, message } = useAccount();
  const { data: user, error: accountError } = resourceResult(account);
  const address = useDomainChecker(domain, !!user);
  const [requestedTeam, setRequestedTeam] = useState(team);
  const [teamName, setTeamName] = useState("");
  const [addingTeam, setAddingTeam] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const teams = user?.teams ?? [];
  const selected = teams.find(({ id }) => id === requestedTeam) ?? teams[0];
  const showTeamForm = addingTeam || !teams.length;

  async function createTeam(event: SubmitEvent) {
    event.preventDefault();
    if (!teamName.trim() || busy || opening || !user?.canWrite) return;
    await authorize(async () => {
      const created: { id: string } = await (
        await request("/api/web/account/teams", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: teamName.trim() }),
        })
      ).json();
      setRequestedTeam(created.id);
      setTeamName("");
      setAddingTeam(false);
    });
  }

  const canOpen =
    !!selected &&
    !!user?.canWrite &&
    !busy &&
    !opening &&
    !showTeamForm &&
    !!address.trimmedDomain &&
    address.domainValidation.valid &&
    !address.checkingDomain &&
    address.domainStatus !== "Taken";

  async function openEditor(event: SubmitEvent) {
    event.preventDefault();
    if (!canOpen || !selected) return;
    setOpening(true);
    setError("");
    try {
      const site: { id: string } = await (
        await request(
          `/api/web/account/teams/${encodeURIComponent(selected.id)}/sites`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ domain: address.trimmedDomain }),
          },
        )
      ).json();
      route(`/admin/site/${encodeURIComponent(site.id)}/files`);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setOpening(false);
    }
  }

  const dnsQuery = new URLSearchParams({
    domain: address.trimmedDomain,
    deploy: "browser",
  });
  if (selected) dnsQuery.set("team", selected.id);

  return (
    <div class="with-header">
      <Header />
      <main class="new-site">
        <h1>Publish a site</h1>
        <p>
          Choose an address, then open the editor to drop in a folder or start
          with a sample page.
        </p>

        <section aria-labelledby="site-address">
          <h2 id="site-address">Site address</h2>
          <form onSubmit={openEditor}>
            <DomainChecker state={address} />
            {address.domainMode === "custom" && (
              <p>
                <Link href={`/docs?${dnsQuery}#dns`}>
                  Set up DNS for your domain
                </Link>
              </p>
            )}

            {teams.length > 1 ? (
              <label class="new-site-team">
                Team
                <select
                  value={selected?.id}
                  disabled={opening}
                  onChange={(event) =>
                    setRequestedTeam(event.currentTarget.value)
                  }
                >
                  {teams.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name || `Team #${id}`}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              selected && (
                <p class="new-site-team">
                  Team <strong>{selected.name || `#${selected.id}`}</strong>
                </p>
              )
            )}

            {selected && user?.canWrite && !showTeamForm && (
              <button class="launch-primary" type="submit" disabled={!canOpen}>
                {opening
                  ? "Opening editor…"
                  : address.domainStatus === "AlreadyPresent"
                    ? "Open editor"
                    : "Create site"}
              </button>
            )}
            {error && (
              <p role="alert" class="files-error">
                {error}
              </p>
            )}
          </form>

          {!account ? (
            <p role="status">Loading account…</p>
          ) : accountError ? (
            <p role="alert">{accountError.message}</p>
          ) : !user ? (
            <div class="new-site-account">
              <p>Sign in with a passkey to create your site.</p>
              <div class="new-site-account-actions">
                <button
                  class="launch-primary"
                  type="button"
                  disabled={busy}
                  onClick={() => void authorize(enroll)}
                >
                  Sign up
                </button>
                <button
                  class="launch-outlined"
                  type="button"
                  disabled={busy}
                  onClick={() => void authorize(signin)}
                >
                  Sign in
                </button>
              </div>
            </div>
          ) : !user.canWrite ? (
            <p>Site creation is currently unavailable.</p>
          ) : showTeamForm ? (
            <form class="new-site-account" onSubmit={createTeam}>
              {!teams.length && <p>Create a team to manage your sites.</p>}
              <label class="new-site-team">
                Team name
                <input
                  autoFocus={addingTeam}
                  required
                  maxLength={512}
                  value={teamName}
                  onInput={(event) => setTeamName(event.currentTarget.value)}
                />
              </label>
              <div class="launch-actions">
                <button
                  class="launch-primary"
                  type="submit"
                  disabled={busy || !teamName.trim()}
                >
                  Create team
                </button>
                {teams.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setAddingTeam(false);
                      setTeamName("");
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div class="new-site-account">
              <button
                type="button"
                disabled={busy || opening}
                onClick={() => setAddingTeam(true)}
              >
                New team
              </button>
            </div>
          )}
          {message && (
            <p role="alert" class="files-error">
              {message}
            </p>
          )}
        </section>

        <p class="launch-docs">
          Already have a build workflow?{" "}
          <Link href="/docs?deploy=cli">Publish with the CLI</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
