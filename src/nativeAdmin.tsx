import { previewTarget } from "./preview.ts";
import type { ComponentChildren } from "preact";
import { Link } from "preact-router/match";
import { useEffect, useState } from "preact/hooks";
import { Footer } from "./footer.tsx";
import { Header } from "./header.tsx";
import { InstallSuggestion } from "./installSuggestion.tsx";
import { useAccount } from "./account.tsx";
export { useAccount } from "./account.tsx";
import { useResource } from "./siteFiles.tsx";
import { request } from "./siteFilesApi.ts";
import { enroll, signin } from "./webauthn.tsx";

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
  if (!roster) return <p role="status">Loading members…</p>;
  if ("error" in roster) return <p role="alert">{roster.error.message}</p>;
  return <p><strong>Members</strong>{" "}{roster.data.members.map(m => m.name || `User #${m.id}`).join(", ")}</p>;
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
  if (!data) return <p role="status">Loading sites…</p>;
  if ("error" in data) return <p role="alert">{data.error.message}</p>;
  if (!data.data.length)
    return (
      <p>
        <em>This team has no sites.</em>
      </p>
    );
  return (
    <ul class="emoji-list">
      {data.data.map((site) => (
        <li key={site.id} data-emoji="🌐">
          <Link href={`/admin/site/${site.id}`}>{site.name || `Site #${site.id}`}</Link>
        </li>
      ))}
    </ul>
  );
}

export function ApiKeys({ endpoint = "/api/web/account/keys", canWrite = true }: { endpoint?: string; canWrite?: boolean }) {
  const [version, setVersion] = useState(0);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const keys = useResource(
    JSON.stringify([endpoint, version]),
    async (signal): Promise<Item[]> =>
      (await request(endpoint, { signal })).json(),
  );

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
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>API keys</h2>
      {!keys ? (
        <p role="status">Loading keys…</p>
      ) : "error" in keys ? (
        <p role="alert">{keys.error.message}</p>
      ) : (
        <ul>
          {keys.data.map((key) => (
            <li key={key.id}>
              {key.name || "Unnamed key"}{" "}
              <button
                class="delete"
                disabled={busy || !canWrite}
                onClick={() => {
                  if (window.confirm(`Revoke ${key.name || "this key"}?`))
                    void update("DELETE", key.id);
                }}
              >
                Revoke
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
          Key name{" "}
          <input
            required
            value={name}
            maxLength={128}
            onInput={(event) => setName(event.currentTarget.value)}
          />
        </label>
        <button class="add" type="submit" disabled={busy}>
          Create key
        </button>
      </form>}
      {secret && (
        <p role="status">
          Copy your API key now. <code>{secret}</code>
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
        <span class="icon">🛠</span>Admin
      </h1>
      <InstallSuggestion />
      {account === undefined ? (
        <p role="status">Loading account…</p>
      ) : "error" in account ? (
        <p role="alert">{account.error.message}</p>
      ) : account.data === null ? (
        <section class="files-actions">
          <button disabled={busy} onClick={() => authorize(signin)}>
            Sign in
          </button>
          <button disabled={busy} onClick={() => authorize(enroll)}>
            Sign up
          </button>
        </section>
      ) : (
        <>
          <section>
            <h2><span class="icon">👤</span>{account.data.name || "Your account"}</h2>
            <p><Link href="/admin/user">Manage profile, API keys and web passkeys</Link></p>
          </section>
          <section>
            <h2><span class="icon">🏭</span>Teams</h2>
            {account.data.teams.map(({ id, name }) => (
              <div key={id} class="team-summary">
                <h3><Link href={`/admin/team/${id}`}>{name || `Team #${id}`}</Link></h3>
                <TeamMembersSummary team={id} />
                <strong>Sites</strong>
                <Sites team={id} />
                {account.data?.canWrite && <Link href={`/admin/new?team=${id}`}>➕ New site</Link>}
              </div>
            ))}
            {!account.data.teams.length && <p>Create or join a team to publish your first site.</p>}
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
                  <label for="new-team-name">New team name</label>
                  <input
                    id="new-team-name"
                    value={teamName}
                    required
                    maxLength={512}
                    onInput={(event) => setTeamName(event.currentTarget.value)}
                  />
                  <button type="submit" disabled={busy}>Create team</button>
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
                  <label for="team-invitation-code">Invitation code</label>
                  <input
                    id="team-invitation-code"
                    value={inviteCode}
                    required
                    maxLength={26}
                    spellcheck={false}
                    autoCapitalize="none"
                    onInput={(event) => setInviteCode(event.currentTarget.value)}
                  />
                  <button type="submit" disabled={busy}>Join team</button>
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
  const [problem, setProblem] = useState("");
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
          throw new Error("Invalid preview bundle");
        target.target.search = `?:${bundle}:${target.target.search.slice(1)}`;
        window.location.replace(target.target.toString());
      })
      .catch((error: Error) => {
        if (!abort.signal.aborted) setProblem(error.message);
      });
    return () => abort.abort();
  }, [url, signedIn]);
  return (
    <Layout>
      <h1>Upload preview</h1>
      {!target ? (
        <p role="alert">Invalid preview URL.</p>
      ) : problem ? (
        <p role="alert">{problem}</p>
      ) : account && "error" in account ? (
        <p role="alert">{account.error.message}</p>
      ) : account && "data" in account && account.data === null ? (
        <button disabled={busy} onClick={() => authorize(signin)}>
          Sign in
        </button>
      ) : (
        <p role="status">Opening preview…</p>
      )}
      {message && (
        <p class="files-error" role="alert">
          {message}
        </p>
      )}
    </Layout>
  );
}
