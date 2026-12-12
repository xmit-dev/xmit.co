import { previewTarget } from "./preview.ts";
import type { ComponentChildren } from "preact";
import { Link } from "preact-router/match";
import { useEffect, useState } from "preact/hooks";
import { Footer } from "./footer.tsx";
import { title } from "./header.tsx";
import { useResource } from "./siteFiles.tsx";
import { FilesError, request } from "./siteFilesApi.ts";
import { accountChanges, enroll, signin, signout } from "./webauthn.tsx";

interface Item {
  id: string;
  name: string;
}

interface Account {
  name: string;
  teams: Item[];
  canWrite: boolean;
  support: boolean;
}

export function Layout({ children }: { children: ComponentChildren }) {
  return (
    <div class="with-header">
      <header>
        <div class="header-left">
          <h1>
            <Link href="/">{title}</Link>
          </h1>
        </div>
        <nav>
          <Link href="/admin" activeClassName="header-active">
            🛠 admin
          </Link>
          <Link href="/analytics" activeClassName="header-active">Analytics</Link>
          <Link href="/support" activeClassName="header-active">Support</Link>
        </nav>
      </header>
      <main>{children}</main>
      <Footer />
    </div>
  );
}

export function useAccount() {
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => setRevision(n => n + 1);
    accountChanges.addEventListener("message", refresh);
    window.addEventListener("xmit-account-change", refresh);
    return () => {
      accountChanges.removeEventListener("message", refresh);
      window.removeEventListener("xmit-account-change", refresh);
    };
  }, []);
  const account = useResource(
    String(revision),
    async (signal): Promise<Account | null> => {
      try {
        return await (await request("/api/web/account", { signal })).json();
      } catch (error) {
        if (error instanceof FilesError && error.status === 401) return null;
        throw error;
      }
    },
  );
  async function authorize(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setRevision((value) => value + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }
  return { account, busy, message, authorize };
}

function Sites({ team }: { team: string }) {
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
    <ul>
      {data.data.map((site) => (
        <li key={site.id}>
          <Link href={`/admin/site/${site.id}/files`}>
            {site.name || `Site #${site.id}`}
          </Link>{" "}
          <Link href={`/admin/site/${site.id}`}>Site settings</Link>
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
  const [team, setTeam] = useState("");
  const [showKeys, setShowKeys] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  return (
    <Layout>
      <h1>
        <span class="icon">🛠</span>Admin
      </h1>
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
            <button
              disabled={busy}
              onClick={() => {
                setTeam("");
                setShowKeys(false);
                void authorize(signout);
              }}
            >
              Sign out
            </button>
            <button
              aria-expanded={showKeys}
              onClick={() => setShowKeys(!showKeys)}
            >
              API keys
            </button>
            <Link href="/admin/user">Account settings</Link>
            {account.data.support && <p><Link href="/helpdesk">Helpdesk</Link></p>}
            <h2>Teams</h2>
            {!account.data.teams.length && (
              <p>
                <em>Your account has no teams.</em>
              </p>
            )}
            <ul>
              {account.data.teams.map(({ id, name }) => (
                <li key={id}>
                  <button
                    aria-expanded={team === id}
                    onClick={() => setTeam(team === id ? "" : id)}
                  >
                    {name || `Team #${id}`}
                  </button>{" "}
                  <Link href={`/admin/team/${id}`}>Team settings</Link>
                  {team === id && <Sites team={id} />}
                </li>
              ))}
            </ul>
            {account.data.canWrite && <form class="files-actions" onSubmit={(event) => {
              event.preventDefault();
              void authorize(async () => {
                const result = await request("/api/web/account/teams", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: teamName }),
                });
                const created: Item = await result.json();
                setTeamName("");
                setTeam(created.id);
              });
            }}>
              <label>New team name{" "}<input value={teamName} required maxLength={512} onInput={(event) => setTeamName(event.currentTarget.value)} /></label>
              <button class="add" type="submit" disabled={busy}>Create team</button>
            </form>}
            {account.data.canWrite && <form class="files-actions" onSubmit={(event) => {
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
              <label>Invitation code{" "}<input value={inviteCode} required maxLength={26} onInput={(event) => setInviteCode(event.currentTarget.value)} /></label>
              <button class="add" type="submit" disabled={busy}>Join team</button>
            </form>}
          </section>
          {showKeys && <ApiKeys canWrite={account.data.canWrite} />}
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
