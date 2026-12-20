import { Link } from "preact-router/match";
import { useState } from "preact/hooks";
import { ApiKeys, Layout, useAccount } from "./nativeAdmin.tsx";
import { useResource } from "./siteFiles.tsx";
import { FilesError, request } from "./siteFilesApi.ts";
import { enroll, signin } from "./webauthn.tsx";

interface Passkey {
  id: string;
  name: string;
}

interface Profile {
  name: string;
  phone: string;
  email: string;
  passkeys: Passkey[];
  canWrite: boolean;
}

function json(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function NativeProfile() {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const profile = useResource(
    String(revision),
    async (signal): Promise<Profile | null> => {
      try {
        return await (
          await request("/api/web/account/profile", { signal })
        ).json();
      } catch (error) {
        if (error instanceof FilesError && error.status === 401) return null;
        throw error;
      }
    },
  );

  async function update(action: () => Promise<unknown>) {
    if (busy) return;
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

  return (
    <Layout>
      <div class="breadcrumb">
        <Link href="/admin">← Admin</Link>
      </div>
      <h1>
        <span class="icon">👤</span>Account settings
      </h1>
      {!profile ? (
        <p role="status">Loading account…</p>
      ) : "error" in profile ? (
        <p role="alert">{profile.error.message}</p>
      ) : profile.data === null ? (
        <button disabled={busy} onClick={() => void update(signin)}>
          Sign in
        </button>
      ) : (
        <>
          <section>
            <h2>Contact</h2>
            <form
              key={revision}
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void update(() =>
                  request(
                    "/api/web/account/profile",
                    json("PATCH", Object.fromEntries(data)),
                  ),
                );
              }}
            >
              <label>
                Name{" "}
                <input
                  name="name"
                  defaultValue={profile.data.name}
                  maxLength={512}
                  disabled={busy || !profile.data.canWrite}
                />
              </label>
              <label>
                Email{" "}
                <input
                  type="email"
                  name="email"
                  defaultValue={profile.data.email}
                  maxLength={512}
                  disabled={busy || !profile.data.canWrite}
                />
              </label>
              <label>
                Phone{" "}
                <input
                  type="tel"
                  name="phone"
                  defaultValue={profile.data.phone}
                  maxLength={128}
                  disabled={busy || !profile.data.canWrite}
                />
              </label>
              {profile.data.canWrite && (
                <button type="submit" disabled={busy}>
                  Save contact
                </button>
              )}
            </form>
          </section>
          <section>
            <h2>Passkeys</h2>
            <ul>
              {profile.data.passkeys.map((passkey) => {
                const endpoint = `/api/web/account/passkeys/${encodeURIComponent(passkey.id)}`;
                const canWrite = profile.data!.canWrite;
                return (
                  <li key={passkey.id}>
                    <form
                      class="files-actions"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const name = new FormData(event.currentTarget).get(
                          "name",
                        );
                        void update(() =>
                          request(endpoint, json("PATCH", { name })),
                        );
                      }}
                    >
                      <label>
                        Passkey name{" "}
                        <input
                          name="name"
                          defaultValue={passkey.name}
                          placeholder="Unnamed passkey"
                          maxLength={128}
                          disabled={busy || !canWrite}
                        />
                      </label>
                      {canWrite && (
                        <>
                          <button type="submit" disabled={busy}>
                            Rename
                          </button>
                          <button
                            type="button"
                            class="delete"
                            disabled={
                              busy || profile.data!.passkeys.length <= 1
                            }
                            onClick={() => {
                              if (window.confirm("Remove this passkey?")) {
                                void update(() =>
                                  request(endpoint, { method: "DELETE" }),
                                );
                              }
                            }}
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </form>
                  </li>
                );
              })}
            </ul>
            {profile.data.canWrite && (
              <button
                class="add"
                disabled={busy}
                onClick={() => void update(enroll)}
              >
                Add passkey
              </button>
            )}
          </section>
          <ApiKeys canWrite={profile.data.canWrite} />
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </Layout>
  );
}

interface KeyRequest {
  name: string;
  approved: boolean;
}

export function NativeProvideKey({ id }: { id: string }) {
  const { account, busy, message, authorize } = useAccount();
  const [approved, setApproved] = useState(false);
  const signedIn = account && "data" in account && account.data !== null;
  const endpoint = `/api/web/key-requests/${encodeURIComponent(id)}`;
  const details = useResource(
    signedIn ? endpoint : undefined,
    async (signal): Promise<KeyRequest> =>
      (await request(endpoint, { signal })).json(),
  );

  return (
    <Layout>
      <h1>API key request</h1>
      {!account ? (
        <p role="status">Loading account…</p>
      ) : "error" in account ? (
        <p role="alert">{account.error.message}</p>
      ) : account.data === null ? (
        <div class="files-actions">
          <button disabled={busy} onClick={() => void authorize(signin)}>
            Sign in
          </button>
          <button disabled={busy} onClick={() => void authorize(enroll)}>
            Sign up
          </button>
        </div>
      ) : !details ? (
        <p role="status">Loading request…</p>
      ) : "error" in details ? (
        <p role="alert">
          {details.error instanceof FilesError && details.error.status === 404
            ? "This key request expired or is unavailable."
            : details.error.message}
        </p>
      ) : approved || details.data.approved ? (
        <p role="status">
          Key approved. You can close this tab and return to your app.
        </p>
      ) : (
        <section>
          {details.data.name && (
            <p>
              Application <strong>{details.data.name}</strong>
            </p>
          )}
          <form
            class="files-actions"
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("team");
              const team = typeof value === "string" && value ? value : null;
              void authorize(async () => {
                await request(endpoint, json("POST", { team }));
                setApproved(true);
              });
            }}
          >
            <label>
              Issue key for{" "}
              <select name="team" disabled={busy || !account.data.canWrite}>
                <option value="">Personal account</option>
                {account.data.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name || `Team #${team.id}`}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={busy || !account.data.canWrite}>
              Approve key
            </button>
          </form>
        </section>
      )}
      {message && <p role="alert">{message}</p>}
    </Layout>
  );
}
