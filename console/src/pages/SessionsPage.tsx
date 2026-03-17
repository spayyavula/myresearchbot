import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Eye,
  Hash,
  MessageCircle,
  PlayCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  deleteSession,
  getAgents,
  getSessionDetail,
  getSessionsByAgent,
} from "../api";
import { useI18n } from "../i18n";
import type { SessionItem } from "../types";
import {
  Badge,
  DetailModal,
  EmptyState,
  MetricPill,
  NoticeBanner,
  PageHeader,
  SurfaceCard,
} from "../components/ui";

function formatTs(ts?: number): string {
  if (!ts) return "-";
  const d = new Date(ts * 1000);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString();
}

function resolveSessionAgentId(
  session: SessionItem,
  activeAgent: string,
): string | undefined {
  if (activeAgent === "all") return session.agent_id || undefined;
  return activeAgent || session.agent_id || undefined;
}

export default function SessionsPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [activeAgent, setActiveAgent] = useState<string>("all");
  const [selected, setSelected] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");

  const queryText = query.trim().toLowerCase();
  const filteredSessions = useMemo(
    () =>
      sessions.filter((session) => {
        const haystack = [
          session.title || "",
          session.session_id,
          session.agent_id || "",
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(queryText);
      }),
    [queryText, sessions],
  );

  async function onLoad() {
    const [sessionRows, agentRows] = await Promise.all([
      getSessionsByAgent(activeAgent === "all" ? undefined : activeAgent),
      getAgents(),
    ]);
    setSessions(sessionRows);
    setAgents(agentRows);
    setLoaded(true);
  }

  useEffect(() => {
    void onLoad();
  }, [activeAgent]);

  async function onOpen(session: SessionItem) {
    const targetAgentId = resolveSessionAgentId(session, activeAgent);
    setSelected(
      await getSessionDetail(session.session_id, targetAgentId || undefined),
    );
  }

  async function onDelete(session: SessionItem) {
    const sessionId = session.session_id;
    const targetAgentId = resolveSessionAgentId(session, activeAgent);
    if (
      !window.confirm(
        t("Are you sure you want to delete session \"{id}\"?", { id: sessionId.slice(0, 8) }),
      )
    ) {
      return;
    }
    await deleteSession(sessionId, targetAgentId || undefined);
    if (selected?.session_id === sessionId) {
      setSelected(null);
    }
    await onLoad();
  }

  function onContinue(session: SessionItem) {
    const query = new URLSearchParams();
    query.set("session_id", session.session_id);
    if (session.agent_id) {
      query.set("agent_id", session.agent_id);
    }
    navigate(`/chat?${query.toString()}`);
  }

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Conversation Archive"
        title="Session Management"
        description="Browse session history by agent, resume research threads quickly, and continue the current task."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Sessions" value={sessions.length} />
            <MetricPill label="Agent View" value={activeAgent} />
            <MetricPill label="Available Agents" value={agents.length} />
          </div>
        }
        actions={
          <div className="filter-toolbar">
            <div className="filter-field filter-field-compact">
              <span className="filter-field-label">Agent</span>
              <select
                value={activeAgent}
                onChange={(e) => setActiveAgent(e.target.value)}
              >
                <option value="all">All Agents</option>
                {agents.map((agent) => (
                  <option key={String(agent.id)} value={String(agent.id)}>
                    {String(agent.id)}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-field filter-field-grow">
              <span className="filter-field-label">Search</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title / session id / agent"
              />
            </div>
            <div className="filter-toolbar-actions">
              <button onClick={onLoad}>
                <RefreshCw size={15} />
                Refresh Sessions
              </button>
            </div>
          </div>
        }
      />

      {!loaded && sessions.length === 0 && (
        <EmptyState
          icon={<MessageCircle size={28} />}
          title={t("Loading Session List")}
          description={t("View and manage all agent interaction sessions")}
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              {t("Load")}
            </button>
          }
        />
      )}

      {loaded && query.trim() && (
        <NoticeBanner variant="info">
          {t("Filtered results {filtered} / {total}", {
            filtered: filteredSessions.length,
            total: sessions.length,
          })}
        </NoticeBanner>
      )}

      <SurfaceCard
        title={t("Session List")}
        description={t(
          "View details, continue the conversation, or clear session history by agent.",
        )}
      >
        <div className="card-list animate-list">
          {filteredSessions.length === 0 && (
            <div className="empty-inline">
              {t("No sessions match the current filters")}
            </div>
          )}
          {filteredSessions.map((session: SessionItem) => (
            <div key={session.session_id} className="data-row">
              <div className="data-row-info">
                <div className="data-row-title">
                  {session.title || session.session_id}
                </div>
                <div className="data-row-meta">
                  <Clock
                    size={11}
                    style={{ marginRight: 3, verticalAlign: "middle" }}
                  />
                  {formatTs(session.updated_at)}
                  <span style={{ margin: "0 6px" }}>·</span>
                  <Hash
                    size={11}
                    style={{ marginRight: 2, verticalAlign: "middle" }}
                  />
                  {t("{count} messages", {
                    count: session.message_count ?? 0,
                  })}
                </div>
              </div>
              <div className="data-row-actions">
                <Badge variant="neutral">
                  {(session.agent_id || "main") +
                    ":" +
                    session.session_id.slice(0, 8)}
                </Badge>
                <button
                  className="btn-sm btn-secondary"
                  onClick={() => onOpen(session)}
                >
                  <Eye size={14} />
                  View
                </button>
                <button className="btn-sm" onClick={() => onContinue(session)}>
                  <PlayCircle size={14} />
                  Continue Chat
                </button>
                <button
                  className="btn-sm danger"
                  onClick={() => onDelete(session)}
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>

      {selected && (
        <DetailModal title="Session Detail" onClose={() => setSelected(null)}>
          <pre className="pre">{JSON.stringify(selected, null, 2)}</pre>
        </DetailModal>
      )}
    </div>
  );
}
