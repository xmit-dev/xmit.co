import { LanguagePicker } from "./languagePicker";
import { t } from "./locales/common";
import { locale } from "./i18n";
import { useEffect, useState } from "preact/hooks";
import { resourceResult, useResource } from "./siteFiles";
import { request } from "./siteFilesApi";
import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useAccount } from "./account";
import { enroll, signin, signout } from "./webauthn";
import { logError } from "./app";

export const title = "xmit";

export function Header() {
  const { account } = useAccount();
  const user = account && "data" in account && account.data;
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!user) return;
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("xmit-tickets-changed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("xmit-tickets-changed", refresh);
    };
  }, [user]);
  const counts = resourceResult(
    useResource(
      user ? JSON.stringify([user.teams, revision]) : undefined,
      async (signal): Promise<{ customer: number; staff: number }> =>
        (await request("/api/web/tickets/counts", { signal })).json(),
    ),
  ).data;
  const authenticate = async (action: typeof signin) => {
    await action();
    if (location.pathname === "/") route("/admin");
  };
  const nav = (path: string, icon: string, label: string, count = 0) => (
    <Link
      href={path}
      class={
        location.pathname === path || location.pathname.startsWith(path + "/")
          ? "header-active"
          : ""
      }
    >
      <span class="nav-icon" aria-hidden="true">
        {icon}{" "}
      </span>
      {label}
      {count > 0 && (
        <span class="badge">{count.toLocaleString(locale.value)}</span>
      )}
    </Link>
  );
  return (
    <header>
      <div class="header-left">
        <h1>
          <Link href="/">
            <img src="/favicon.svg" width="26" height="26" alt="" />
            {title}
          </Link>
        </h1>
        <LanguagePicker />
      </div>
      <nav aria-label={t("Main navigation")}>
        {nav("/docs", "📚", t("Docs"))}
        {user && nav("/support", "💬", t("Support"), counts?.customer)}
        {user &&
          user.support &&
          nav("/helpdesk", "🎫", t("Helpdesk"), counts?.staff)}
        {nav("/admin", "🛠", t("Admin"))}
        {user && nav("/analytics", "📊", t("Analytics"))}
        {user ? (
          <button
            class="nav-action"
            onClick={() =>
              signout()
                .then(() => route("/"))
                .catch(logError)
            }
          >
            <span class="nav-icon" aria-hidden="true">
              🚪{" "}
            </span>
            {t("Sign out")}
          </button>
        ) : (
          account && (
            <>
              <button
                class="nav-action"
                onClick={() => authenticate(enroll).catch(logError)}
              >
                <span class="nav-icon" aria-hidden="true">
                  🤗{" "}
                </span>
                {t("Sign up")}
              </button>
              <button
                class="nav-action"
                onClick={() => authenticate(signin).catch(logError)}
              >
                <span class="nav-icon" aria-hidden="true">
                  🚪{" "}
                </span>
                {t("Sign in")}
              </button>
            </>
          )
        )}
      </nav>
    </header>
  );
}
