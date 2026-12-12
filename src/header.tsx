import { route } from "preact-router";
import { Link } from "preact-router/match";
import { useAccount } from "./account";
import { enroll, signin, signout } from "./webauthn";
import { logError } from "./app";

export const title = "🛰 xmit";

export function Header() {
  const { account } = useAccount();
  const user = account && "data" in account && account.data;
  const authenticate = async (action: typeof signin) => {
    await action();
    if (location.pathname === "/") route("/admin");
  };
  const nav = (path: string, label: string) => (
    <Link href={path} class={location.pathname === path || location.pathname.startsWith(path + "/") ? "header-active" : ""}>{label}</Link>
  );
  return (
    <header>
      <div class="header-left"><h1><Link href="/">{title}</Link></h1></div>
      <nav aria-label="Main navigation">
        {nav("/docs", "📚 docs")}
        {user && nav("/support", "💬 support")}
        {user && user.support && nav("/helpdesk", "🎫 helpdesk")}
        {nav("/admin", "🛠 admin")}
        {user && nav("/analytics", "📊 analytics")}
        {user ? <button class="nav-action" onClick={() => signout().then(() => route("/")).catch(logError)}>🚪 sign out</button>
          : account && <><button class="nav-action" onClick={() => authenticate(enroll).catch(logError)}>🤗 sign up</button>
            <button class="nav-action" onClick={() => authenticate(signin).catch(logError)}>🚪 sign in</button></>}
      </nav>
    </header>
  );
}
