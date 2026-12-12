import { useEffect, useState } from "preact/hooks";
import { route } from "preact-router";
import { Layout, useAccount } from "./nativeAdmin";
import { useResource, resourceResult } from "./siteFiles";
import { request } from "./siteFilesApi";

interface Ticket {
  id: string;
  team: string;
  title: string;
  status: number;
  updated: number;
  messageCount: number;
}
interface Message {
  id: string;
  author: string;
  at: number;
  support: boolean;
  content: string;
}
interface Queue {
  tickets: Ticket[];
  next: string | null;
}
const states = ["Awaiting customer", "Awaiting support", "Closed"];

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  return (await request(path, { signal })).json();
}

function Conversation({
  id,
  desk,
  writable,
}: {
  id: string;
  desk: boolean;
  writable: boolean;
}) {
  const [revision, reload] = useState(0);
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [after, setAfter] = useState("0");
  const api = `/api/web/tickets/${id}`;
  const ticket = resourceResult(
    useResource(id + "/" + revision, (signal) => read<Ticket>(api, signal)),
  );
  const messages = resourceResult(
    useResource(id + "/" + revision + "/" + after, (signal) =>
      read<Message[]>(api + "/messages?after=" + after, signal),
    ),
  );
  const current = ticket?.data;
  useEffect(() => {
    if (current) {
      setTitle(current.title);
      setStatus(String(current.status));
    }
  }, [current?.id, current?.title, current?.status]);
  const base = desk ? "/helpdesk" : "/support";
  async function save(method: string) {
    if (
      method === "DELETE" &&
      !window.confirm("Permanently delete this conversation?")
    )
      return;
    setBusy(true);
    setError("");
    try {
      await request(api, {
        method,
        headers: { "Content-Type": "application/json" },
        body:
          method === "DELETE"
            ? undefined
            : JSON.stringify({
                title,
                status: Number(status),
                message: message.trim() || undefined,
              }),
      });
      window.dispatchEvent(new Event("xmit-tickets-changed"));
      if (method === "DELETE") {
        route(base);
        return;
      }
      setMessage("");
      reload((n) => n + 1);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section class="ticket-view">
      <p>
        <a href={base}>← Conversations</a>
      </p>
      {ticket?.error && <p role="alert">{ticket.error.message}</p>}
      {current && (
        <>
          <h2>{current.title}</h2>
          <p class="ticket-meta">
            #{id} · Team {current.team} · {states[current.status]}
          </p>
          <div class="messages">
            {messages?.data?.map((m) => (
              <article
                key={m.id}
                class={`message ${m.support ? "support" : "user"}`}
              >
                <div class="message-header">
                  <strong>
                    {m.support ? "Support" : "Team member"} #{m.author}
                  </strong>{" "}
                  <time>{new Date(m.at * 1000).toLocaleString()}</time>
                </div>
                <div class="message-content">{m.content}</div>
              </article>
            ))}
          </div>
          {messages?.error && <p role="alert">{messages.error.message}</p>}
          {after !== "0" && (
            <button onClick={() => setAfter("0")}>First messages</button>
          )}
          {Number(messages?.data?.at(-1)?.id) < current.messageCount && (
            <button onClick={() => setAfter(messages!.data!.at(-1)!.id)}>
              More messages
            </button>
          )}
          {writable && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save("PATCH");
              }}
            >
              <p>
                <label>
                  Title{" "}
                  <input
                    required
                    maxLength={1024}
                    value={title}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                  />
                </label>
              </p>
              <label>
                Reply
                <textarea
                  class="full-width"
                  value={message}
                  onInput={(e) => setMessage(e.currentTarget.value)}
                />
              </label>
              <p>
                <label>
                  Status{" "}
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.currentTarget.value)}
                  >
                    {states.map((s, i) => (
                      <option key={s} value={i}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </p>
              <button disabled={busy}>Save</button>{" "}
              {desk && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save("DELETE")}
                >
                  Delete conversation
                </button>
              )}
            </form>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function NativeSupport({ id, url }: { id?: string; url?: string }) {
  const desk = (url || location.pathname).startsWith("/helpdesk");
  const base = desk ? "/helpdesk" : "/support";
  const account = resourceResult(useAccount().account);
  const [selection, select] = useState("");
  const team = selection || account?.data?.teams[0]?.id;
  const [before, setBefore] = useState("");
  const [history, setHistory] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const api = desk
    ? "/api/web/helpdesk"
    : team
      ? `/api/web/teams/${team}/tickets`
      : "";
  const params = new URLSearchParams();
  if (before) params.set("before", before);
  if (desk && history) params.set("closed", "true");
  const list = resourceResult(
    useResource(!id && api ? api + "?" + params : undefined, (signal) =>
      read<Queue>(api + "?" + params, signal),
    ),
  );
  async function create() {
    setBusy(true);
    setError("");
    try {
      const result: Ticket = await (
        await request(api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, message: message.trim() || undefined }),
        })
      ).json();
      setCreating(false);
      setTitle("");
      setMessage("");
      window.dispatchEvent(new Event("xmit-tickets-changed"));
      route(base + "/" + result.id);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Layout>
      <h1>{desk ? "Helpdesk" : "Support"}</h1>
      {account?.error && <p role="alert">{account.error.message}</p>}
      {account?.data === null && <a href="/admin">Sign in</a>}
      {account?.data &&
        (desk && !account.data.support ? (
          <p>Helpdesk access requires support team membership.</p>
        ) : id ? (
          <Conversation
            key={id}
            id={id}
            desk={desk}
            writable={account.data.canWrite}
          />
        ) : (
          <>
            {!desk && (
              <label>
                Team{" "}
                <select
                  value={team}
                  onChange={(e) => {
                    select(e.currentTarget.value);
                    setBefore("");
                  }}
                >
                  {account.data.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name || t.id}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {desk && (
              <label>
                <input
                  type="checkbox"
                  checked={history}
                  onChange={(e) => {
                    setHistory(e.currentTarget.checked);
                    setBefore("");
                  }}
                />{" "}
                Include closed conversations
              </label>
            )}
            {!desk && team && account.data.canWrite && (
              <p>
                <button onClick={() => setCreating(!creating)}>
                  {creating ? "Cancel" : "New conversation"}
                </button>
              </p>
            )}
            {creating && !desk && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void create();
                }}
              >
                <p>
                  <label>
                    Title{" "}
                    <input
                      required
                      value={title}
                      maxLength={1024}
                      onInput={(e) => setTitle(e.currentTarget.value)}
                    />
                  </label>
                </p>
                <label>
                  Message
                  <textarea
                    class="full-width"
                    value={message}
                    onInput={(e) => setMessage(e.currentTarget.value)}
                  />
                </label>
                <button disabled={busy}>Create conversation</button>
              </form>
            )}
            {list?.error && <p role="alert">{list.error.message}</p>}
            <div class="ticket-list">
              {list?.data?.tickets.map((t) => (
                <p key={t.id} class="ticket-item">
                  <a href={base + "/" + t.id}>{t.title}</a>
                  <span class="ticket-meta">
                    {" "}
                    #{t.id} · {states[t.status]} ·{" "}
                    {new Date(t.updated * 1000).toLocaleDateString()}
                  </span>
                </p>
              ))}
            </div>
            {list?.data?.tickets.length === 0 && (
              <p>No conversations on this page.</p>
            )}
            {before && <button onClick={() => setBefore("")}>Newest</button>}{" "}
            {list?.data?.next && (
              <button onClick={() => setBefore(list.data!.next!)}>
                Older conversations
              </button>
            )}
          </>
        ))}
      {error && <p role="alert">{error}</p>}
    </Layout>
  );
}
