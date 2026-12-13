import { createContext, type ComponentChildren } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { useResource } from "./siteFiles";
import { FilesError, request } from "./siteFilesApi";
import { accountChanges, enroll, signin } from "./webauthn";

interface Item { id: string; name: string }
interface Account {
  name: string;
  teams: Item[];
  canWrite: boolean;
  support: boolean;
}

function useAccountState() {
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

const AccountContext = createContext<ReturnType<typeof useAccountState> | null>(null);

export function AccountProvider({ children }: { children: ComponentChildren }) {
  return <AccountContext.Provider value={useAccountState()}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error("Account provider missing");
  return account;
}

export function PasskeyActions() {
  const { busy, authorize } = useAccount();
  return (
    <div class="passkey-actions">
      <button
        class="launch-primary"
        type="button"
        disabled={busy}
        onClick={() => void authorize(enroll)}
      >
        Sign up
      </button>
      <button
        class="launch-outlined"
        type="button"
        disabled={busy}
        onClick={() => void authorize(signin)}
      >
        Sign in
      </button>
    </div>
  );
}
