import { LinkLabel } from "./linkLabel";
import { errorMessage, LocalizedError, useErrorMessage } from "./serverError";
import { locale } from "./i18n";
import { t, rich } from "./locales/admin";
import { t as common } from "./locales/common";
import { previewTarget } from "./preview.ts";
import type { ComponentChildren } from "preact";
import { Link } from "preact-router/match";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import { InstallSuggestion } from "./installSuggestion.tsx";
import { PasskeyActions, useAccount } from "./account.tsx";
export { useAccount } from "./account.tsx";
import { useResource } from "./siteFiles.tsx";
import { request } from "./siteFilesApi.ts";
import { signin } from "./webauthn.tsx";

interface Item {
  id: string;
  name: string;
}

export function Layout({ children }: { children: ComponentChildren }) {
  return (
    <div class="with-header">
      <Header />
      <main>{children}</main>
      <Footer />
    </div>
  );
}

function TeamMembersSummary({ team }: { team: string }) {
  const roster = useResource(team, async (signal): Promise<{members: Item[]}> =>
    (await request(`/api/web/account/teams/${encodeURIComponent(team)}/members`, { signal })).json());
  if (!roster) return <p role="status">{t("Loading members…")}</p>;
  if ("error" in roster) return <p role="alert">{errorMessage(roster.error)}</p>;
  const names = roster.data.members.map(
    (member) => member.name || t("User #{id}", { id: member.id }),
  );
  return (
    <p>
      <strong>{t("Members")}</strong>{" "}
      {new Intl.ListFormat(locale.value).format(names)}
    </p>
  );
}

export function Sites({ team }: { team: string }) {
  const data = useResource(
    team,
    async (signal): Promise<Item[]> =>
      (
        await request(
          `/api/web/account/teams/${encodeURIComponent(team)}/sites`,
          { signal },
        )
      ).json(),
  );
  if (!data) return <p role="status">{t("Loading sites…")}</p>;
  if ("error" in data) return <p role="alert">{errorMessage(data.error)}</p>;
  if (!data.data.length)
    return (
      <p>
        <em>{t("This team has no sites.")}</em>
      </p>
    );
  return (
    <ul class="emoji-list">
      {data.data.map((site) => (
        <li key={site.id} data-emoji="🌐">
          <Link href={`/admin/site/${site.id}`}>
            {site.name || t("Site #{id}", { id: site.id })}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function teamApiKeysUrl(id: string) {
  return `/admin/team/${encodeURIComponent(id)}#api-keys`;
}

export function TeamLinks({ id, name, site }: Item & { site?: boolean }) {
  const label = name || t("Team #{id}", { id });
  return (
    <p class="team-links">
      <Link
        href={`/admin/team/${encodeURIComponent(id)}`}
        aria-label={t("Team dashboard for {team}", { team: label })}
      >
        <LinkLabel before="🏭">
          {site ? (name ? t("Team: {name}", { name }) : label) : t("Team dashboard")}
        </LinkLabel>
      </Link>
      <Link href={teamApiKeysUrl(id)} aria-label={t("Team API keys for {team}", { team: label })}>
        <LinkLabel before="🔑">{t("Team API keys")}</LinkLabel>
      </Link>
    </p>
  );
}

export function ApiKeys({ team, canWrite }: { team?: Item; canWrite: boolean }) {
  const endpoint = team
    ? `/api/web/account/teams/${encodeURIComponent(team.id)}/keys`
    : "/api/web/account/keys";
  const section = useRef<HTMLElement>(null);
  const [version, setVersion] = useState(0);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useErrorMessage();
  const keys = useResource(
    JSON.stringify([endpoint, version]),
    async (signal): Promise<Item[]> =>
      (await request(endpoint, { signal })).json(),
  );

  useLayoutEffect(() => {
    const target = section.current;
    if (!target?.parentElement || location.hash !== `#${target.id}`) return;
    target.focus({ preventScroll: true });
    // Sites and members can finish loading above the target in either order.
    const observer = new ResizeObserver(() => {
      if (document.activeElement === target) target.scrollIntoView();
      else observer.disconnect();
    });
    observer.observe(target.parentElement);
    return () => observer.disconnect();
  }, []);

  async function update(method: "POST" | "DELETE", id?: string) {
    if (busy || !canWrite) return;
    setBusy(true);
    setMessage("");
    setSecret("");
    try {
      const url = id ? `${endpoint}/${encodeURIComponent(id)}` : endpoint;
      const result = await request(
        url,
        method === "DELETE"
          ? { method }
          : {
              method,
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name }),
            },
      );
      if (method === "POST") {
        const value: { secret: string } = await result.json();
        setSecret(value.secret);
        setName("");
      }
      setVersion((value) => value + 1);
    } catch (error) {
      setMessage(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="api-keys"
      ref={section}
      tabIndex={-1}
      aria-labelledby="api-keys-title"
    >
      <h2 id="api-keys-title">
        {team ? t("Team API keys") : t("Personal API keys")}
      </h2>
      {team && (
        <p>
          {rich("These keys can deploy to every site owned by {team}. Use them for CI/CD and shared deployments.", {
            team: <strong>{team.name || t("Team #{id}", { id: team.id })}</strong>,
          })}
        </p>
      )}
      {!keys ? (
        <p role="status">{t("Loading keys…")}</p>
      ) : "error" in keys ? (
        <p role="alert">{errorMessage(keys.error)}</p>
      ) : (
        <ul>
          {keys.data.map((key) => (
            <li key={key.id}>
              {key.name || t("Unnamed key")}{" "}
              <button
                class="delete"
                disabled={busy || !canWrite}
                onClick={() => {
                  const prompt = key.name
                    ? t("Revoke {key}?", { key: key.name })
                    : t("Revoke this key?");
                  if (window.confirm(prompt)) void update("DELETE", key.id);
                }}
              >
                {t("Revoke")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {canWrite && <form
        onSubmit={(event) => {
          event.preventDefault();
          void update("POST");
        }}
      >
        <label>
          {t("Key name")}{" "}
          <input
            required
            value={name}
            maxLength={128}
            onInput={(event) => setName(event.currentTarget.value)}
          />
        </label>
        <button class="add" type="submit" disabled={busy}>
          {t("Create key")}
        </button>
      </form>}
      {secret && (
        <p role="status">
          {t("Copy your API key now.")} <code>{secret}</code>
        </p>
      )}
      {message && (
        <p class="files-error" role="alert">
          {message}
        </p>
      )}
    </section>
  );
}

export function NativeAdmin() {
  const { account, busy, message, authorize } = useAccount();
  const [teamName, setTeamName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  return (
    <Layout>
      <h1>
        <span class="icon">🛠</span>{t("Admin")}
      </h1>
      <InstallSuggestion />
      {account === undefined ? (
        <p role="status">{t("Loading account…")}</p>
      ) : "error" in account ? (
        <p role="alert">{errorMessage(account.error)}</p>
      ) : account.data === null ? (
        <section class="files-actions">
          <PasskeyActions />
        </section>
      ) : (
        <>
          <section>
            <h2><span class="icon">👤</span>{account.data.name || t("Your account")}</h2>
            <p><Link href="/admin/user">{t("Profile, personal API keys and passkeys")}</Link></p>
            {account.data.support && (
              <p><Link href="/admin/featured-domains">{common("Featured domains")}</Link></p>
            )}
          </section>
          <section>
            <h2><span class="icon">🏭</span>{t("Teams")}</h2>
            {account.data.teams.map(({ id, name }) => (
              <div key={id} class="team-summary">
                <h3><Link href={`/admin/team/${id}`}>{name || t("Team #{id}", { id })}</Link></h3>
                <TeamLinks id={id} name={name} />
                <TeamMembersSummary team={id} />
                <strong>{t("Sites")}</strong>
                <Sites team={id} />
                {account.data?.canWrite && (
                  <Link href={`/admin/new?team=${id}`}>
                    <LinkLabel before="➕">{t("New site")}</LinkLabel>
                  </Link>
                )}
              </div>
            ))}
            {!account.data.teams.length && <p>{t("Create or join a team to publish your first site.")}</p>}
            {account.data.canWrite && (
              <div class="team-actions">
                <form onSubmit={(event) => {
                  event.preventDefault();
                  void authorize(async () => {
                    await request("/api/web/account/teams", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ name: teamName }),
                    });
                    setTeamName("");
                  });
                }}>
                  <label for="new-team-name">{t("New team name")}</label>
                  <input
                    id="new-team-name"
                    value={teamName}
                    required
                    maxLength={512}
                    onInput={(event) => setTeamName(event.currentTarget.value)}
                  />
                  <button type="submit" disabled={busy}>{t("Create team")}</button>
                </form>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  void authorize(async () => {
                    await request("/api/web/account/invitations", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ code: inviteCode }),
                    });
                    setInviteCode("");
                  });
                }}>
                  <label for="team-invitation-code">{t("Invitation code")}</label>
                  <input
                    id="team-invitation-code"
                    value={inviteCode}
                    required
                    maxLength={26}
                    spellcheck={false}
                    autoCapitalize="none"
                    onInput={(event) => setInviteCode(event.currentTarget.value)}
                  />
                  <button type="submit" disabled={busy}>{t("Join team")}</button>
                </form>
              </div>
            )}
          </section>
        </>
      )}
      {message && (
        <p class="files-error" role="alert">
          {message}
        </p>
      )}
    </Layout>
  );
}

export function NativePreview({ url }: { url: string }) {
  const target = previewTarget(url);
  const { account, busy, message, authorize } = useAccount();
  const [problem, setProblem] = useErrorMessage();
  const signedIn = account && "data" in account && account.data !== null;
  useEffect(() => {
    if (!signedIn || !target) return;
    const abort = new AbortController();
    request(`/api/web/files/${target.site}/preview/${target.upload}`, {
      signal: abort.signal,
    })
      .then((response) => response.json())
      .then(({ bundle }) => {
        if (abort.signal.aborted) return;
        if (typeof bundle !== "string" || !/^[a-f0-9]{64}$/.test(bundle))
          throw new LocalizedError(() => t("Invalid preview bundle"));
        target.target.search = `?:${bundle}:${target.target.search.slice(1)}`;
        window.location.replace(target.target.toString());
      })
      .catch((error: Error) => {
        if (!abort.signal.aborted) setProblem(error);
      });
    return () => abort.abort();
  }, [url, signedIn]);
  return (
    <Layout>
      <h1>{t("Upload preview")}</h1>
      {!target ? (
        <p role="alert">{t("Invalid preview URL.")}</p>
      ) : problem ? (
        <p role="alert">{problem}</p>
      ) : account && "error" in account ? (
        <p role="alert">{errorMessage(account.error)}</p>
      ) : account && "data" in account && account.data === null ? (
        <button disabled={busy} onClick={() => authorize(signin)}>
          {t("Sign in")}
        </button>
      ) : (
        <p role="status">{t("Opening preview…")}</p>
      )}
      {message && (
        <p class="files-error" role="alert">
          {message}
        </p>
      )}
    </Layout>
  );
}
