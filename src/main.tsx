import { render } from "preact";
import { App } from "./app.tsx";

import { AccountProvider } from "./account";

render(<AccountProvider><App /></AccountProvider>, document.getElementById("app")!);
