import { LinkLabel } from "./linkLabel";
import { errorMessage, useErrorMessage } from "./serverError";
import { t, rich } from "./locales/admin";
import { isOne, locale } from "./i18n";
import { useEffect, useState } from "preact/hooks";
import { route } from "preact-router";
import { teamLabelText } from "./models";
import { Layout, useAccount } from "./nativeAdmin";
import { useResource, resourceResult } from "./siteFiles";
import { request } from "./siteFilesApi";

interface Ticket {
  id: string;
  team: string;
  teamName?: string;
  title: string;
  status: number;
  updated: number;
  messageCount: number;
}
interface Message {
  id: string;
  author: string;
  authorName?: string;
  at: number;
  support: boolean;
  content: string;
}
interface Queue {
  tickets: Ticket[];
  next: string | null;
}

function ticketStates() {
  return [t("Awaiting customer"), t("Awaiting support"), t("Closed")];
}

function TicketList({
  tickets,
  desk,
  teams,
}: {
  tickets: Ticket[];
  desk: boolean;
  teams: { id: string; name: string }[];
}) {
  const states = ticketStates();
  const updatedDate = new Intl.DateTimeFormat(locale.value, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const groups = [
    {
      status: desk ? 1 : 0,
      label: t("Awaiting your reply"),
      color: "needs-reply",
    },
    { status: desk ? 0 : 1, label: desk ? states[0] : states[1], color: "" },
    { status: 2, label: t("Closed conversations"), color: "closed" },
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
                  (ticket.teamName ||
                    teams.find((t) => t.id === ticket.team)?.name ||
                    t("Team #{id}", { id: ticket.team }));
                return (
                  <li key={ticket.id}>
                    <a
                      class="ticket-row"
                      href={`${desk ? "/helpdesk" : "/support"}/${ticket.id}`}
                    >
                      <span class="ticket-subject">
                        {ticket.title || t("Untitled conversation")}
                      </span>
                      <span class="ticket-info">
                        #{ticket.id} · {teamName && `${teamName} · `}
                        {t(
                          isOne(ticket.messageCount)
                            ? "{count} message"
                            : "{count} messages",
                          {
                            count: ticket.messageCount.toLocaleString(
                              locale.value,
                            ),
                          },
                        )}
                      </span>
                      <time
                        dateTime={updated.toISOString()}
                        title={t("Updated {date}", {
                          date: updated.toLocaleString(locale.value),
                        })}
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
  const states = ticketStates();
  const [revision, reload] = useState(0);
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState<string>();
  const [status, setStatus] = useState<number>();
  const [error, setError] = useErrorMessage();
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
  const current = ticket.data;
  // Only submit local edits. Replies must not revert another agent's changes.
  useEffect(() => {
    if (title !== undefined && title === current?.title) setTitle(undefined);
    if (status !== undefined && status === current?.status)
      setStatus(undefined);
  }, [title, status, current?.title, current?.status]);
  const base = desk ? "/helpdesk" : "/support";
  async function save(method: string) {
    if (
      method === "DELETE" &&
      !window.confirm(t("Permanently delete this conversation?"))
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
                status,
                message: message.trim() || undefined,
              }),
      });
      if (method === "DELETE") {
        route(base);
        return;
      }
      setMessage("");
      setTitle(undefined);
      setStatus(undefined);
      reload((n) => n + 1);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section class="ticket-view">
      <p>
        <a href={base}>
          <LinkLabel before="←">{t("Conversations")}</LinkLabel>
        </a>
      </p>
      {ticket?.error && <p role="alert">{errorMessage(ticket.error)}</p>}
      {current && (
        <>
          <h2>{current.title}</h2>
          <p class="ticket-meta">
            #{id} ·{" "}
            {desk && current.teamName
              ? teamLabelText(current.team, current.teamName)
              : t("Team #{id}", { id: current.team })}{" "}
            · {states[current.status]}
          </p>
          <div class="messages">
            {messages?.data?.map((m) => (
              <article
                key={m.id}
                class={`message ${m.support ? "support" : "user"}`}
              >
                <div class="message-header">
                  <strong>
                    {m.support ? t("Support") : t("Team member")} #{m.author}
                    {desk && m.authorName && (
                      <>
                        {" "}
                        · <bdi>{m.authorName}</bdi>
                      </>
                    )}
                  </strong>{" "}
                  <time>
                    {new Date(m.at * 1000).toLocaleString(locale.value)}
                  </time>
                </div>
                <div class="message-content">{m.content}</div>
              </article>
            ))}
          </div>
          {messages?.error && (
            <p role="alert">{errorMessage(messages.error)}</p>
          )}
          {after !== "0" && (
            <button onClick={() => setAfter("0")}>{t("First messages")}</button>
          )}
          {Number(messages?.data?.at(-1)?.id) < current.messageCount && (
            <button onClick={() => setAfter(messages!.data!.at(-1)!.id)}>
              {t("More messages")}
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
                {t("Title")}
                <input
                  required
                  maxLength={1024}
                  value={title ?? current.title}
                  disabled={busy}
                  onInput={(e) => setTitle(e.currentTarget.value)}
                />
              </label>
              <label>
                {t("Reply")}
                <textarea
                  class="full-width"
                  value={message}
                  disabled={busy}
                  onInput={(e) => setMessage(e.currentTarget.value)}
                />
              </label>
              <label>
                {t("Status")}
                <select
                  value={status ?? current.status}
                  disabled={busy}
                  onChange={(e) => setStatus(Number(e.currentTarget.value))}
                >
                  {states.map((s, i) => (
                    <option key={i} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <div class="support-pager">
                <button class="support-primary" disabled={busy}>
                  {t("Save")}
                </button>
                {desk && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void save("DELETE")}
                  >
                    {t("Delete conversation")}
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
  const [creating, setCreating] = useState(false);
  const teams = account.data?.teams ?? [];
  // Never send a draft to a different team if membership changes.
  const team = (
    teams.find((t) => t.id === selection) ?? (creating ? undefined : teams[0])
  )?.id;
  const canCreate = !desk && !!teams.length && account.data?.canWrite;
  const [before, setBefore] = useState("");
  const [history, setHistory] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useErrorMessage();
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
    if (!team) return;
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
      route(base + "/" + result.id);
    } catch (e) {
      setError(e);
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
            {desk ? t("Helpdesk") : t("Support")}
          </h1>
          {!id && canCreate && (
            <button
              class={creating ? "" : "support-primary"}
              aria-expanded={creating}
              disabled={busy}
              onClick={() => {
                if (!creating && team) select(team);
                setCreating(!creating);
                setError("");
              }}
            >
              {creating ? t("Cancel") : t("New conversation")}
            </button>
          )}
        </div>
        {account.error ? (
          <p role="alert">{errorMessage(account.error)}</p>
        ) : account.data === undefined ? (
          <p role="status">{t("Loading account…")}</p>
        ) : account.data === null ? (
          <p>
            <a href="/admin">{t("Sign in to view your conversations.")}</a>
          </p>
        ) : desk && !account.data.support ? (
          <p>{t("Helpdesk access requires support team membership.")}</p>
        ) : id ? (
          <Conversation
            key={id}
            id={id}
            desk={desk}
            writable={account.data.canWrite}
          />
        ) : !desk && !teams.length ? (
          <p>
            {rich("{join} to start a conversation.", {
              join: <a href="/admin">{t("Create or join a team")}</a>,
            })}
          </p>
        ) : (
          <section class="support-inbox" aria-label={t("Conversations")}>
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
                  {t("Include closed conversations")}
                </label>
              ) : teams.length === 1 && team ? (
                <p>
                  {teams[0].name ? (
                    rich("Team: {name}", {
                      name: <strong>{teams[0].name}</strong>,
                    })
                  ) : (
                    <strong>{t("Team #{id}", { id: team })}</strong>
                  )}
                </p>
              ) : (
                <label>
                  {t("Team")}
                  <select
                    value={team ?? ""}
                    onChange={(e) => {
                      select(e.currentTarget.value);
                      setBefore("");
                    }}
                  >
                    {!team && (
                      <option value="" disabled>
                        {t("Select a team")}
                      </option>
                    )}
                    {teams.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name || t("Team #{id}", { id: item.id })}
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
                  {t("Title")}
                  <input
                    autoFocus
                    required
                    value={title}
                    maxLength={1024}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                  />
                </label>
                <label>
                  {t("Message")}
                  <textarea
                    rows={4}
                    value={message}
                    onInput={(e) => setMessage(e.currentTarget.value)}
                  />
                </label>
                <button class="support-primary" disabled={busy || !team}>
                  {t("Create conversation")}
                </button>
                {error && <p role="alert">{error}</p>}
              </form>
            )}
            {!api ? null : list.error ? (
              <p class="inbox-notice" role="alert">
                {errorMessage(list.error)}
              </p>
            ) : !list.data ? (
              <p class="inbox-notice" role="status">
                {t("Loading conversations…")}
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
                  ? t("No older conversations.")
                  : desk && !history
                    ? t("No open conversations.")
                    : t("No conversations yet.")}
              </p>
            )}
            {(before || list.data?.next) && (
              <div class="support-pager">
                {before && (
                  <button onClick={() => setBefore("")}>{t("Newest")}</button>
                )}
                {list.data?.next && (
                  <button onClick={() => setBefore(list.data!.next!)}>
                    {t("Older conversations")}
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
