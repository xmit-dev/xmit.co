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

const updatedDate = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function TicketList({
  tickets,
  desk,
  teams,
}: {
  tickets: Ticket[];
  desk: boolean;
  teams: { id: string; name: string }[];
}) {
  const groups = [
    {
      status: desk ? 1 : 0,
      label: "Awaiting your reply",
      color: "needs-reply",
    },
    { status: desk ? 0 : 1, label: desk ? states[0] : states[1], color: "" },
    { status: 2, label: states[2], color: "closed" },
  ];
  return (
    <>
      {groups.map(({ status, label, color }) => {
        const group = tickets
          .filter((ticket) => ticket.status === status)
          .sort((a, b) => b.updated - a.updated);
        if (!group.length) return null;
        return (
          <div key={status} class="ticket-group">
            <h2 class="ticket-group-heading">
              <span aria-hidden="true" class={`status-dot ${color}`} />
              {label}
            </h2>
            <ul class="ticket-list">
              {group.map((ticket) => {
                const updated = new Date(ticket.updated * 1000);
                const teamName =
                  desk &&
                  (teams.find((t) => t.id === ticket.team)?.name ||
                    `Team #${ticket.team}`);
                return (
                  <li key={ticket.id}>
                    <a
                      class="ticket-row"
                      href={`${desk ? "/helpdesk" : "/support"}/${ticket.id}`}
                    >
                      <span class="ticket-subject">
                        {ticket.title || "Untitled conversation"}
                      </span>
                      <span class="ticket-info">
                        #{ticket.id} · {teamName && `${teamName} · `}
                        {ticket.messageCount}{" "}
                        {ticket.messageCount === 1 ? "message" : "messages"}
                      </span>
                      <time
                        dateTime={updated.toISOString()}
                        title={`Updated ${updated.toLocaleString()}`}
                      >
                        {updatedDate.format(updated)}
                      </time>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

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
              class="support-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void save("PATCH");
              }}
            >
              <label>
                Title
                <input
                  required
                  maxLength={1024}
                  value={title}
                  onInput={(e) => setTitle(e.currentTarget.value)}
                />
              </label>
              <label>
                Reply
                <textarea
                  class="full-width"
                  value={message}
                  onInput={(e) => setMessage(e.currentTarget.value)}
                />
              </label>
              <label>
                Status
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
              <div class="support-pager">
                <button class="support-primary" disabled={busy}>
                  Save
                </button>
                {desk && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void save("DELETE")}
                  >
                    Delete conversation
                  </button>
                )}
              </div>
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
  const teams = account.data?.teams ?? [];
  const team = (teams.find((t) => t.id === selection) ?? teams[0])?.id;
  const canCreate = !desk && !!team && account.data?.canWrite;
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
    useResource(
      !id && api && (!desk || account.data?.support)
        ? api + "?" + params
        : undefined,
      (signal) => read<Queue>(api + "?" + params, signal),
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
      <div class="support-page">
        <div class="support-heading">
          <h1>
            <span aria-hidden="true">{desk ? "🎫" : "💬"}</span>{" "}
            {desk ? "Helpdesk" : "Support"}
          </h1>
          {!id && canCreate && (
            <button
              class={creating ? "" : "support-primary"}
              aria-expanded={creating}
              disabled={busy}
              onClick={() => {
                setCreating(!creating);
                setError("");
              }}
            >
              {creating ? "Cancel" : "New conversation"}
            </button>
          )}
        </div>
        {account.error ? (
          <p role="alert">{account.error.message}</p>
        ) : account.data === undefined ? (
          <p role="status">Loading account…</p>
        ) : account.data === null ? (
          <p>
            <a href="/admin">Sign in</a> to view your conversations.
          </p>
        ) : desk && !account.data.support ? (
          <p>Helpdesk access requires support team membership.</p>
        ) : id ? (
          <Conversation
            key={id}
            id={id}
            desk={desk}
            writable={account.data.canWrite}
          />
        ) : !desk && !team ? (
          <p>
            <a href="/admin">Create or join a team</a> to start a conversation.
          </p>
        ) : (
          <section class="support-inbox" aria-label="Conversations">
            <div class="support-toolbar">
              {desk ? (
                <label>
                  <input
                    type="checkbox"
                    checked={history}
                    onChange={(e) => {
                      setHistory(e.currentTarget.checked);
                      setBefore("");
                    }}
                  />
                  Include closed conversations
                </label>
              ) : teams.length === 1 ? (
                <p>
                  Team <strong>{teams[0].name || `Team #${team}`}</strong>
                </p>
              ) : (
                <label>
                  Team
                  <select
                    value={team}
                    onChange={(e) => {
                      select(e.currentTarget.value);
                      setBefore("");
                    }}
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name || `Team #${t.id}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {creating && canCreate && (
              <form
                class="support-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void create();
                }}
              >
                <label>
                  Title
                  <input
                    autoFocus
                    required
                    value={title}
                    maxLength={1024}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                  />
                </label>
                <label>
                  Message
                  <textarea
                    rows={4}
                    value={message}
                    onInput={(e) => setMessage(e.currentTarget.value)}
                  />
                </label>
                <button class="support-primary" disabled={busy}>
                  Create conversation
                </button>
                {error && <p role="alert">{error}</p>}
              </form>
            )}
            {list.error ? (
              <p class="inbox-notice" role="alert">
                {list.error.message}
              </p>
            ) : !list.data ? (
              <p class="inbox-notice" role="status">
                Loading conversations…
              </p>
            ) : list.data.tickets.length ? (
              <TicketList
                tickets={list.data.tickets}
                desk={desk}
                teams={teams}
              />
            ) : (
              <p class="inbox-notice">
                {before
                  ? "No older conversations."
                  : desk && !history
                    ? "No open conversations."
                    : "No conversations yet."}
              </p>
            )}
            {(before || list.data?.next) && (
              <div class="support-pager">
                {before && (
                  <button onClick={() => setBefore("")}>Newest</button>
                )}
                {list.data?.next && (
                  <button onClick={() => setBefore(list.data!.next!)}>
                    Older conversations
                  </button>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </Layout>
  );
}
