import { localizeDocument } from "./metadata";
import { render } from "preact";
import { App } from "./app.tsx";

import { AccountProvider } from "./account";

localizeDocument();
render(
  <AccountProvider>
    <App />
  </AccountProvider>,
  document.getElementById("app")!,
);
