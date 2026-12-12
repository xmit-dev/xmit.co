import { Link } from "preact-router/match";

export const title = "🛰 xmit";

export function Header() {
  return (
    <header>
      <div class="header-left">
        <h1>
          <Link href="/">{title}</Link>
        </h1>
      </div>
      <nav>
        <Link activeClassName="header-active" href="/docs">
          📚 docs
        </Link>
        <Link activeClassName="header-active" href="/admin">
          🛠 admin
        </Link>
      </nav>
    </header>
  );
}
