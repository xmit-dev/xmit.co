import { errorMessage, useErrorMessage } from "./serverError";
import { t } from "./locales/publish";
import { rich } from "./locales/admin";
import { route } from "preact-router";
import { DomainSetup, useDomainSetup } from "./domainSetup";
import { useLayoutEffect, useState } from "preact/hooks";
import { PasskeyActions, useAccount } from "./account";
import {
  DomainChecker,
  freeDomainSuffixes,
  useDomainChecker,
} from "./domainChecker";
import { Footer } from "./footer";
import { Header } from "./header";
import { getDeployMethod } from "./publish";
import { resourceResult, useResource } from "./resource";
import { request } from "./siteFilesApi";

interface AccountDomain {
  name: string;
  team: string;
  site: string;
}

export function NewSite({ url }: { url: string }) {
  return (
    <SiteForm key={url} initial={new URL(url, location.origin).searchParams} />
  );
}

function SiteForm({ initial }: { initial: URLSearchParams }) {
  const { account, authorize, busy, message } = useAccount();
  const { data: user, error: accountError } = resourceResult(account);
  const address = useDomainChecker(
    initial.get("domain") ?? "",
    !!user,
    initial,
  );
  const [requestedTeam, setRequestedTeam] = useState(initial.get("team"));
  const [teamName, setTeamName] = useState(initial.get("newTeam") ?? "");
  const [addingTeam, setAddingTeam] = useState(initial.has("newTeam"));
  const [opening, setOpening] = useState(false);
  const [error, setError] = useErrorMessage();
  const teams = user?.teams ?? [];
  const domainList = useResource(
    user ? JSON.stringify([user.name, teams]) : undefined,
    async (signal): Promise<AccountDomain[]> =>
      (await request("/api/web/account/domains", { signal })).json(),
  );
  const { data: domains } = resourceResult(domainList);
  const existing = address.domainStatus === "AlreadyPresent";
  const match = existing
    ? domains?.find((d) => d.name === address.trimmedDomain)
    : undefined;
  const selected =
    teams.find(({ id }) => id === (match?.team ?? requestedTeam)) ?? teams[0];
  const showTeamForm = addingTeam || !teams.length;
  const setupHost =
    address.domainMode === "custom" &&
    address.domainValidation.valid &&
    !address.checkingDomain &&
    !existing &&
    address.domainStatus !== "Taken" &&
    !freeDomainSuffixes.some((s) => address.trimmedDomain.endsWith(s))
      ? address.trimmedDomain
      : "";
  const setupTeam = showTeamForm ? undefined : selected?.id;
  const returned =
    initial.get("dns") === "return" &&
    initial.get("domain") === setupHost &&
    initial.get("team") === setupTeam;
  const cancelled = returned && initial.has("error");
  const lookup = useDomainSetup(setupHost, setupTeam, returned && !cancelled);

  useLayoutEffect(() => {
    if (location.pathname !== "/admin/new") return;
    const url = new URL(location.href);
    const set = (key: string, value?: string | null) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    };
    const custom = address.domainMode === "custom";
    set("domain", address.effectiveDomain);
    set("mode", custom ? "custom" : undefined);
    set("free", custom ? address.presetDomain : undefined);
    set("custom", custom ? undefined : address.domain);
    set(
      "suffix",
      !address.presetDomain && address.suffix !== freeDomainSuffixes[0]
        ? address.suffix
        : undefined,
    );
    set("team", match?.team ?? requestedTeam);
    if (
      initial.get("dns") === "return" &&
      (initial.get("domain") !== address.trimmedDomain ||
        initial.get("team") !== requestedTeam)
    ) {
      for (const key of ["dns", "error", "error_description", "state"])
        url.searchParams.delete(key);
    }
    if (addingTeam || teamName) url.searchParams.set("newTeam", teamName);
    else url.searchParams.delete("newTeam");
    if (url.href !== location.href)
      history.replaceState(history.state, "", url);
  }, [
    address.domainMode,
    address.domain,
    address.presetDomain,
    address.suffix,
    match?.team,
    requestedTeam,
    addingTeam,
    teamName,
  ]);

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
    (!setupHost ||
      (!!lookup.data && lookup.data.registration !== "unregistered")) &&
    (!existing || !!domainList) &&
    address.domainStatus !== "Taken";

  async function submitSite(event: SubmitEvent) {
    event.preventDefault();
    if (!canOpen || !selected) return;
    const query = new URLSearchParams({
      domain: address.trimmedDomain,
      team: selected.id,
    });
    const method = getDeployMethod(initial.get("deploy"));
    if (method !== "zip") query.set("deploy", method);
    const publish = (id: string) =>
      route(`/admin/site/${encodeURIComponent(id)}/publish?${query}`);
    if (match) {
      publish(match.site);
      return;
    }
    setOpening(true);
    setError("");
    try {
      const response = await request(
        `/api/web/account/teams/${encodeURIComponent(selected.id)}/sites`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ domain: address.trimmedDomain }),
        },
      );
      const site: { id: string } = await response.json();
      publish(site.id);
    } catch (error) {
      setError(error);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div class="with-header">
      <Header />
      <main class="new-site">
        <h1>{t("Publish a site")}</h1>
        <p>
          {t(
            "Enter a new address or choose one from your account. Next, pick a ZIP upload, the browser editor, Oncle Bob or the xmit CLI.",
          )}
        </p>

        <section aria-labelledby="site-address">
          <h2 id="site-address">{t("Site address")}</h2>
          <form onSubmit={submitSite}>
            <DomainChecker
              state={address}
              suggestions={domains?.map((d) => d.name)}
            />
            {setupHost && (
              <DomainSetup
                key={JSON.stringify([setupHost, setupTeam])}
                host={setupHost}
                team={setupTeam}
                canWrite={!!user?.canWrite && !busy && !opening}
                deploy={getDeployMethod(initial.get("deploy"))}
                returning={returned}
                cancelled={cancelled}
                lookup={lookup}
              />
            )}

            {teams.length > 1 ? (
              <label class="new-site-team">
                {t("Team")}
                <select
                  value={selected?.id}
                  disabled={opening || !!match}
                  onChange={(event) =>
                    setRequestedTeam(event.currentTarget.value)
                  }
                >
                  {teams.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name || t("Team #{id}", { id })}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              selected && (
                <p class="new-site-team">
                  {selected.name ? (
                    rich("Team: {name}", {
                      name: <strong>{selected.name}</strong>,
                    })
                  ) : (
                    <strong>{t("Team #{id}", { id: selected.id })}</strong>
                  )}
                </p>
              )
            )}

            {selected && user?.canWrite && !showTeamForm && (
              <button class="launch-primary" type="submit" disabled={!canOpen}>
                {existing
                  ? opening
                    ? t("Opening…")
                    : t("Choose how to publish")
                  : opening
                    ? t("Creating site…")
                    : t("Create site")}
              </button>
            )}
            {error && (
              <p role="alert" class="files-error">
                {error}
              </p>
            )}
          </form>

          {!account ? (
            <p role="status">{t("Loading account…")}</p>
          ) : accountError ? (
            <p role="alert">{errorMessage(accountError)}</p>
          ) : !user ? (
            <div class="new-site-account">
              <p>{t("Sign in with a passkey to create your site.")}</p>
              <PasskeyActions />
            </div>
          ) : !user.canWrite ? (
            <p>{t("Site creation is currently unavailable.")}</p>
          ) : showTeamForm ? (
            <form class="new-site-account" onSubmit={createTeam}>
              {!teams.length && (
                <p>{t("Create a team to manage your sites.")}</p>
              )}
              <label class="new-site-team">
                {t("Team name")}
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
                  {t("Create team")}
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
                    {t("Cancel")}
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
                {t("New team")}
              </button>
            </div>
          )}
          {message && (
            <p role="alert" class="files-error">
              {message}
            </p>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
