import { errorMessage, serverError, useErrorMessage } from "./serverError";
import { isFreeSubdomain } from "./domainChecker";
import { t, rich } from "./locales/admin";
import { locale } from "./i18n";
import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  Sites,
  ApiKeys,
  Layout,
  TeamLinks,
  useAccount,
} from "./nativeAdmin.tsx";
import { publishGuide } from "./publish";
import { useResource } from "./siteFiles.tsx";
import { FilesError, getSiteDomains, request } from "./siteFilesApi.ts";
import { SiteHistory } from "./siteHistory.tsx";
import { signin } from "./webauthn.tsx";

interface Settings {
  name: string;
  publishInstantly: boolean;
  passwordSet: boolean;
  canWrite: boolean;
}

interface SiteSettings extends Settings {
  team: string;
}

interface Roster {
  members: { id: string; name: string }[];
  invitations: string[];
}

interface Connection {
  id: string;
  client: string;
  scope: string;
  expires: number;
}

function Connections({
  endpoint,
  canWrite,
}: {
  endpoint: string;
  canWrite: boolean;
}) {
  const { state, reload } = useSettings<Connection[]>(endpoint);
  const { busy, error, run } = useAction();
  return (
    <section>
      <h2>{t("IndieAuth connections")}</h2>
      {!state ? (
        <p role="status">{t("Loading connections…")}</p>
      ) : "error" in state ? (
        <Unavailable error={state.error} retry={reload} />
      ) : !state.data.length ? (
        <p>{t("No active connections.")}</p>
      ) : (
        <ul>
          {state.data.map(({ id, client, scope, expires }) => (
            <li key={id}>
              {client} {" · "} {scope} {" · "}{" "}
              {t("Expires {date}", {
                date: new Date(expires * 1000).toLocaleDateString(locale.value),
              })}{" "}
              {canWrite && (
                <button
                  class="delete"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(t("Revoke this connection?"))) {
                      void run(async () => {
                        await send(
                          `${endpoint}/${encodeURIComponent(id)}`,
                          "DELETE",
                        );
                        reload();
                      });
                    }
                  }}
                >
                  {t("Revoke")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function send(url: string, method: string, data?: object) {
  return request(url, {
    method,
    ...(data && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  });
}

function DeleteSettings({
  endpoint,
  kind,
}: {
  endpoint: string;
  kind: "site" | "team";
}) {
  const { busy, error, run } = useAction();
  const label = kind === "site" ? t("Delete site") : t("Delete team");
  return (
    <section>
      <h2>{label}</h2>
      <button
        class="delete"
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              kind === "site"
                ? t("Delete this site permanently?")
                : t("Delete this team permanently?"),
            )
          ) {
            void run(async () => {
              await send(endpoint, "DELETE");
              route("/admin");
            });
          }
        }}
      >
        {label}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useErrorMessage();
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error };
}

function SiteHeading({
  endpoint,
  initial,
}: {
  endpoint: string;
  initial: SiteSettings;
}) {
  const [name, setName] = useState(initial.name);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useErrorMessage();
  const [busy, setBusy] = useState(false);
  const renameButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    setDraft((value) => (value === name ? initial.name : value));
    setName(initial.name);
  }, [initial.name]);

  function close() {
    setDraft(null);
    setError("");
    requestAnimationFrame(() => renameButton.current?.focus());
  }

  async function save() {
    if (draft === null || busy || !initial.canWrite) return;
    if (draft === name) return close();
    setBusy(true);
    setError("");
    try {
      const saved: SiteSettings = await (
        await send(endpoint, "PATCH", { name: draft })
      ).json();
      setName(saved.name);
      close();
    } catch (error) {
      setError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      class="site-heading"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h1>
        {draft === null ? (
          name || <em>{t("Unnamed site")}</em>
        ) : (
          <input
            aria-label={t("Site name")}
            autoFocus
            maxLength={512}
            value={draft}
            disabled={busy}
            onFocus={(event) => event.currentTarget.select()}
            onInput={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
          />
        )}
      </h1>
      {initial.canWrite &&
        (draft === null ? (
          <button
            key="rename"
            ref={renameButton}
            type="button"
            onClick={() => setDraft(name)}
          >
            ✎ {t("Rename")}
          </button>
        ) : (
          <span>
            <button type="submit" disabled={busy}>
              {t("Save name")}
            </button>
            <button type="button" disabled={busy} onClick={close}>
              {t("Cancel")}
            </button>
          </span>
        ))}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function SettingsForm({
  endpoint,
  kind,
  initial,
}: {
  endpoint: string;
  kind: "Site" | "Team";
  initial: Settings;
}) {
  const [current, setCurrent] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [publish, setPublish] = useState(initial.publishInstantly);
  const [password, setPassword] = useState("");
  const [saved, setSaved] = useState(false);
  const { run, busy, error } = useAction();
  const disabled = busy || !current.canWrite;
  const teamNameChanged = kind === "Team" && name !== current.name;

  // Follow the server independently for every field that is still unedited.
  useLayoutEffect(() => {
    setName((value) => (value === current.name ? initial.name : value));
    setPublish((value) =>
      value === current.publishInstantly ? initial.publishInstantly : value,
    );
    setCurrent(initial);
  }, [initial]);

  function save(
    patch: Partial<Pick<Settings, "name" | "publishInstantly">> & {
      password?: string;
    },
  ) {
    setSaved(false);
    void run(async () => {
      const updated: Settings = await (
        await send(endpoint, "PATCH", patch)
      ).json();
      setCurrent(updated);
      if ("name" in patch || !teamNameChanged) setName(updated.name);
      if ("publishInstantly" in patch || publish === current.publishInstantly)
        setPublish(updated.publishInstantly);
      if ("password" in patch) setPassword("");
      setSaved(true);
    });
  }

  return (
    <section class="files-actions">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save({
            ...(teamNameChanged && { name }),
            ...(publish !== current.publishInstantly && {
              publishInstantly: publish,
            }),
          });
        }}
      >
        {kind === "Team" && (
          <label>
            {t("Team name")}{" "}
            <input
              maxLength={512}
              value={name}
              disabled={disabled}
              onInput={(event) => setName(event.currentTarget.value)}
            />
          </label>
        )}
        <label>
          <input
            type="checkbox"
            checked={publish}
            disabled={disabled}
            onChange={(event) => setPublish(event.currentTarget.checked)}
          />
          {kind === "Team"
            ? t("Launch on upload for new sites")
            : t("Launch on upload")}
        </label>
        <button
          type="submit"
          disabled={
            disabled ||
            (!teamNameChanged && publish === current.publishInstantly)
          }
        >
          {t("Save settings")}
        </button>
      </form>
      <p>
        {current.passwordSet
          ? t("Password protection is enabled.")
          : t("Password protection is off.")}
      </p>
      {current.canWrite && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save({ password });
          }}
        >
          <label>
            {kind === "Team"
              ? t("Default site password")
              : t("New site password")}{" "}
            <input
              type="password"
              autoComplete="new-password"
              maxLength={1024}
              value={password}
              disabled={disabled}
              onInput={(event) => setPassword(event.currentTarget.value)}
            />
          </label>
          <button type="submit" disabled={disabled || !password}>
            {t("Set password")}
          </button>
          {current.passwordSet && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => save({ password: "" })}
            >
              {t("Remove password")}
            </button>
          )}
        </form>
      )}
      {saved && <p role="status">{t("Settings saved.")}</p>}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function DomainSettings({
  id,
  team,
  canWrite,
}: {
  id: string;
  team: string;
  canWrite: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const [name, setName] = useState("");
  const host = name.trim().toLowerCase();
  const { run, busy, error } = useAction();
  const endpoint = `/api/web/sites/${encodeURIComponent(id)}/domains`;
  const list = useResource(JSON.stringify([id, revision]), (signal) =>
    getSiteDomains(id, signal),
  );

  function map(event: SubmitEvent) {
    event.preventDefault();
    void run(async () => {
      await send(endpoint, "POST", { name });
      setName("");
      setRevision((revision) => revision + 1);
    });
  }

  function update(domain: string, unpause: boolean) {
    void run(async () => {
      const url = `${endpoint}/${encodeURIComponent(domain)}`;
      await send(unpause ? `${url}/unpause` : url, unpause ? "POST" : "DELETE");
      setRevision((revision) => revision + 1);
    });
  }

  return (
    <section class="files-actions">
      <h2>{t("Domains")}</h2>
      {list === undefined ? (
        <p role="status">{t("Loading domains…")}</p>
      ) : "error" in list ? (
        <p role="alert">
          {errorMessage(list.error)}{" "}
          <button onClick={() => setRevision(revision + 1)}>
            {t("Retry")}
          </button>
        </p>
      ) : list.data.length === 0 ? (
        <p>{t("No domains mapped.")}</p>
      ) : (
        <ul>
          {list.data.map((domain) => (
            <li key={domain.name}>
              <span role="status">
                {domain.name}
                {" · "}
                {domain.paused
                  ? t("Certificate issuance paused")
                  : domain.certificateRecorded
                    ? t("Certificate recorded")
                    : domain.httpChallengeFailure || domain.lastError
                      ? t("No certificate recorded")
                      : t("Waiting for certificate…")}
              </span>{" "}
              {canWrite && domain.paused && (
                <button
                  disabled={busy}
                  onClick={() => update(domain.name, true)}
                >
                  {t("Resume certificate issuance")}
                </button>
              )}
              {canWrite && (
                <button
                  class="delete"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        t("Remove {domain} from this site?", {
                          domain: domain.name,
                        }),
                      )
                    )
                      update(domain.name, false);
                  }}
                >
                  {t("Unmap")}
                </button>
              )}
              {domain.httpChallengeFailure ? (
                <p class="files-error" role="status">
                  {rich(
                    domain.httpChallengeFailure === "unsupportedRedirect"
                      ? "The certificate check for {host} hit a redirect it can’t follow. Exclude {path} from the redirect and route those requests to xmit over HTTP."
                      : "The public certificate check couldn’t reach xmit. Route {path} on {host} to xmit over HTTP.",
                    {
                      host: (
                        <code>{domain.httpChallengeHost ?? domain.name}</code>
                      ),
                      path: <code>/.well-known/acme-challenge/*</code>,
                    },
                  )}
                </p>
              ) : (
                domain.lastError && (
                  <p class="files-error">{serverError(domain.lastError)}</p>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && (
        <>
          {!isFreeSubdomain(host) && (
            <p>
              {rich(
                "For a subdomain, use {target} as the CNAME target. For a root domain, point an ALIAS or ANAME to the same target and add {record}.",
                {
                  target: <code>{team}.xmit.co.</code>,
                  record: <code>@ TXT "xmit={team}"</code>,
                },
              )}{" "}
              <Link href={publishGuide("zip", host, team, "dns")}>
                {t("DNS setup guide")}
              </Link>
            </p>
          )}
          <form onSubmit={map}>
            <label>
              {t("Hostname")}{" "}
              <input
                placeholder="example.com"
                required
                value={name}
                onInput={(event) => setName(event.currentTarget.value)}
                disabled={busy}
              />
            </label>
            <button class="add" type="submit" disabled={busy}>
              {t("Map domain")}
            </button>
          </form>
        </>
      )}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function TransferSite({
  endpoint,
  team,
  reload,
}: {
  endpoint: string;
  team: string;
  reload: () => void;
}) {
  const [selected, setSelected] = useState("");
  const { run, busy, error } = useAction();
  const { account } = useAccount();
  const choices =
    account && "data" in account && account.data
      ? account.data.teams.filter((entry) => entry.id !== team)
      : [];
  const destination = choices.find((entry) => entry.id === selected)?.id;
  if (!choices.length) return null;
  return (
    <section class="files-actions">
      <h2>{t("Transfer site")}</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            if (!destination) return;
            await send(`${endpoint}/transfer`, "POST", { team: destination });
            setSelected("");
            reload();
          });
        }}
      >
        <label>
          {t("Destination team")}{" "}
          <select
            required
            value={destination ?? ""}
            disabled={busy}
            onChange={(event) => setSelected(event.currentTarget.value)}
          >
            <option value="" disabled>
              {t("Select a team")}
            </option>
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.name || t("Team #{id}", { id: choice.id })}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy || !destination}>
          {t("Transfer")}
        </button>
      </form>
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function Unavailable({ error, retry }: { error: Error; retry: () => void }) {
  const { run, busy, error: signInError } = useAction();
  const needsSignIn = error instanceof FilesError && error.status === 401;
  return (
    <>
      <p role="alert">
        {needsSignIn ? t("Sign in to manage settings.") : errorMessage(error)}
      </p>
      <button
        disabled={busy}
        onClick={() => {
          if (!needsSignIn) retry();
          else
            void run(async () => {
              await signin();
              retry();
            });
        }}
      >
        {needsSignIn ? t("Sign in") : t("Retry")}
      </button>
      {signInError && <p role="alert">{signInError}</p>}
    </>
  );
}

function TeamMembers({
  endpoint,
  canWrite,
  reload,
}: {
  endpoint: string;
  canWrite: boolean;
  reload: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const { run, busy, error } = useAction();
  const roster = useResource(
    JSON.stringify([endpoint, revision]),
    async (signal): Promise<Roster> =>
      (await request(`${endpoint}/members`, { signal })).json(),
  );
  function change(
    path: string,
    method: "POST" | "DELETE",
    after = () => setRevision((value) => value + 1),
  ) {
    void run(async () => {
      await send(`${endpoint}${path}`, method);
      after();
    });
  }
  return (
    <section>
      <h2>{t("Members")}</h2>
      {!roster ? (
        <p role="status">{t("Loading members…")}</p>
      ) : "error" in roster ? (
        <p role="alert">{errorMessage(roster.error)}</p>
      ) : (
        <>
          <ul>
            {roster.data.members.map((member) => (
              <li key={member.id}>
                {member.name || t("User #{id}", { id: member.id })}{" "}
                {canWrite && (
                  <button
                    class="delete"
                    disabled={busy || roster.data.members.length < 2}
                    onClick={() => {
                      if (
                        window.confirm(
                          t("Remove {member} from the team?", {
                            member:
                              member.name || t("User #{id}", { id: member.id }),
                          }),
                        )
                      ) {
                        change(`/members/${member.id}`, "DELETE", reload);
                      }
                    }}
                  >
                    {t("Remove")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <h2>{t("Invitations")}</h2>
          {!roster.data.invitations.length ? (
            <p>{t("No pending invitations.")}</p>
          ) : (
            <ul>
              {roster.data.invitations.map((code) => (
                <li key={code}>
                  <code>{code}</code>{" "}
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(() => navigator.clipboard.writeText(code))
                    }
                  >
                    {t("Copy code")}
                  </button>{" "}
                  {canWrite && (
                    <button
                      class="delete"
                      disabled={busy}
                      onClick={() => change(`/invites/${code}`, "DELETE")}
                    >
                      {t("Revoke invite")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canWrite && (
            <button
              class="add"
              disabled={busy}
              onClick={() => change("/invites", "POST")}
            >
              {t("Create invite")}
            </button>
          )}
        </>
      )}
      {error && (
        <p class="files-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function useSettings<T>(endpoint: string) {
  const [revision, setRevision] = useState(0);
  const state = useResource(
    JSON.stringify([endpoint, revision]),
    async (signal): Promise<T> => (await request(endpoint, { signal })).json(),
  );
  return { state, reload: () => setRevision((revision) => revision + 1) };
}

export function NativeTeamSettings({ id }: { id: string }) {
  const endpoint = `/api/web/account/teams/${encodeURIComponent(id)}`;
  const { state, reload } = useSettings<Settings>(endpoint);
  return (
    <Layout>
      <p class="breadcrumb">
        <Link href="/admin">← {t("Admin")}</Link>
      </p>
      <h1>
        <span class="icon">🏭</span>
        {(state && "data" in state && state.data.name) ||
          t("Team #{id}", { id })}
      </h1>
      {!state ? (
        <p role="status">{t("Loading team…")}</p>
      ) : "error" in state ? (
        <Unavailable error={state.error} retry={reload} />
      ) : (
        <>
          <section>
            <h2>
              <span class="icon">🌐</span>
              {t("Sites")}
            </h2>
            <Sites team={id} />
            {state.data.canWrite && (
              <Link href={`/admin/new?team=${id}`}>➕ {t("New site")}</Link>
            )}
          </section>
          <SettingsForm
            key={id}
            endpoint={endpoint}
            kind="Team"
            initial={state.data}
          />
          <TeamMembers
            key={`members-${id}`}
            endpoint={endpoint}
            canWrite={state.data.canWrite}
            reload={reload}
          />
          <ApiKeys
            key={`keys-${id}`}
            team={{ id, name: state.data.name }}
            canWrite={state.data.canWrite}
          />
          {state.data.canWrite && (
            <DeleteSettings endpoint={endpoint} kind="team" />
          )}
        </>
      )}
    </Layout>
  );
}

function SiteTeam({ id }: { id: string }) {
  const team = encodeURIComponent(id);
  const { state } = useSettings<Settings>(`/api/web/account/teams/${team}`);
  const name = state && "data" in state ? state.data.name.trim() : "";

  return <TeamLinks id={id} name={name} site />;
}

export function NativeSiteSettings({ id }: { id: string }) {
  const endpoint = `/api/web/sites/${encodeURIComponent(id)}`;
  const { state, reload } = useSettings<SiteSettings>(endpoint);
  return (
    <Layout>
      <p class="breadcrumb">
        <Link href="/admin">← {t("Admin")}</Link>
      </p>
      {!state ? (
        <p role="status">{t("Loading site…")}</p>
      ) : "error" in state ? (
        <Unavailable error={state.error} retry={reload} />
      ) : (
        <>
          <div class="site-settings-header">
            <div>
              <SiteHeading
                key={`heading-${id}`}
                endpoint={endpoint}
                initial={state.data}
              />
              <SiteTeam id={state.data.team} />
            </div>
            <div class="site-publish-actions">
              <Link class="site-edit-files" href={`/admin/site/${id}/files`}>
                <span aria-hidden="true">📁</span> {t("Browse and edit files")}
              </Link>
              {state.data.canWrite && (
                <Link
                  href={`/admin/site/${id}/publish?team=${state.data.team}`}
                >
                  {t("Upload a ZIP")}
                </Link>
              )}
            </div>
          </div>
          <SiteHistory
            key={id}
            id={id}
            siteName={state.data.name}
            canWrite={state.data.canWrite}
          />
          <SettingsForm
            key={id}
            endpoint={endpoint}
            kind="Site"
            initial={state.data}
          />
          <DomainSettings
            key={`domains-${id}`}
            id={id}
            team={state.data.team}
            canWrite={state.data.canWrite}
          />
          <Connections
            endpoint={`${endpoint}/indieauth/tokens`}
            canWrite={state.data.canWrite}
          />
          {state.data.canWrite && (
            <>
              <TransferSite
                key={`transfer-${id}`}
                endpoint={endpoint}
                team={state.data.team}
                reload={reload}
              />
              <DeleteSettings endpoint={endpoint} kind="site" />
            </>
          )}
        </>
      )}
    </Layout>
  );
}
