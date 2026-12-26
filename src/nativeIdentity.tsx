import { LinkLabel } from "./linkLabel";
import { errorMessage, useErrorMessage } from "./serverError";
import { t, rich } from "./locales/admin";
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
  const [message, setMessage] = useErrorMessage();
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
      setMessage(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout>
      <div class="breadcrumb">
        <Link href="/admin">
          <LinkLabel before="←">{t("Admin")}</LinkLabel>
        </Link>
      </div>
      <h1>
        <span class="icon">👤</span>
        {t("Account settings")}
      </h1>
      {!profile ? (
        <p role="status">{t("Loading account…")}</p>
      ) : "error" in profile ? (
        <p role="alert">{errorMessage(profile.error)}</p>
      ) : profile.data === null ? (
        <button disabled={busy} onClick={() => void update(signin)}>
          {t("Sign in")}
        </button>
      ) : (
        <>
          <section>
            <h2>{t("Contact")}</h2>
            <form
              key={revision}
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                // defaultValue follows live data until an input is edited.
                // Leave untouched contact fields out of the update as well.
                for (const field of ["name", "email", "phone"] as const) {
                  if (data.get(field) === profile.data![field])
                    data.delete(field);
                }
                if (data.keys().next().done) return;
                void update(() =>
                  request(
                    "/api/web/account/profile",
                    json("PATCH", Object.fromEntries(data)),
                  ),
                );
              }}
            >
              <label>
                {t("Name")}{" "}
                <input
                  name="name"
                  defaultValue={profile.data.name}
                  maxLength={512}
                  disabled={busy || !profile.data.canWrite}
                />
              </label>
              <label>
                {t("Email")}{" "}
                <input
                  type="email"
                  name="email"
                  defaultValue={profile.data.email}
                  maxLength={512}
                  disabled={busy || !profile.data.canWrite}
                />
              </label>
              <label>
                {t("Phone")}{" "}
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
                  {t("Save contact")}
                </button>
              )}
            </form>
          </section>
          <section>
            <h2>{t("Passkeys")}</h2>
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
                        {t("Passkey name")}{" "}
                        <input
                          name="name"
                          defaultValue={passkey.name}
                          placeholder={t("Unnamed passkey")}
                          maxLength={128}
                          disabled={busy || !canWrite}
                        />
                      </label>
                      {canWrite && (
                        <>
                          <button type="submit" disabled={busy}>
                            {t("Rename")}
                          </button>
                          <button
                            type="button"
                            class="delete"
                            disabled={
                              busy || profile.data!.passkeys.length <= 1
                            }
                            onClick={() => {
                              if (window.confirm(t("Remove this passkey?"))) {
                                void update(() =>
                                  request(endpoint, { method: "DELETE" }),
                                );
                              }
                            }}
                          >
                            {t("Remove")}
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
                {t("Add passkey")}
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
  const [approved, setApproved] = useState<string>();
  const [scope, setScope] = useState<{ id: string; team: string }>();
  const user = account && "data" in account ? account.data : null;
  const team = scope?.id === id ? scope.team : "";
  const valid = !team || user?.teams.some((item) => item.id === team);
  const endpoint = `/api/web/key-requests/${encodeURIComponent(id)}`;
  const details = useResource(
    user ? endpoint : undefined,
    async (signal): Promise<KeyRequest> =>
      (await request(endpoint, { signal })).json(),
  );

  return (
    <Layout>
      <h1>{t("API key request")}</h1>
      {!account ? (
        <p role="status">{t("Loading account…")}</p>
      ) : "error" in account ? (
        <p role="alert">{errorMessage(account.error)}</p>
      ) : account.data === null ? (
        <div class="files-actions">
          <button disabled={busy} onClick={() => void authorize(signin)}>
            {t("Sign in")}
          </button>
          <button disabled={busy} onClick={() => void authorize(enroll)}>
            {t("Sign up")}
          </button>
        </div>
      ) : !details ? (
        <p role="status">{t("Loading request…")}</p>
      ) : "error" in details ? (
        <p role="alert">
          {details.error instanceof FilesError && details.error.status === 404
            ? t("This key request expired or is unavailable.")
            : errorMessage(details.error)}
        </p>
      ) : approved === id || details.data.approved ? (
        <p role="status">
          {t("Key approved. You can close this tab and return to your app.")}
        </p>
      ) : (
        <section>
          {details.data.name && (
            <p>
              {rich("Application {name}", {
                name: <strong>{details.data.name}</strong>,
              })}
            </p>
          )}
          <form
            class="files-actions"
            onSubmit={(event) => {
              event.preventDefault();
              if (!valid) return;
              void authorize(async () => {
                await request(endpoint, json("POST", { team: team || null }));
                setApproved(id);
              });
            }}
          >
            <label>
              {t("Issue key for")}{" "}
              <select
                name="team"
                value={team}
                onChange={(event) =>
                  setScope({ id, team: event.currentTarget.value })
                }
                disabled={busy || !account.data.canWrite}
              >
                {!valid && (
                  <option value={team} disabled>
                    {t("Select a team")}
                  </option>
                )}
                <option value="">{t("Personal account")}</option>
                {account.data.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name || t("Team #{id}", { id: team.id })}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={busy || !account.data.canWrite || !valid}
            >
              {t("Approve key")}
            </button>
          </form>
        </section>
      )}
      {message && <p role="alert">{message}</p>}
    </Layout>
  );
}
