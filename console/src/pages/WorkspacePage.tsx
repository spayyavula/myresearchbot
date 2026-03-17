import { useEffect, useMemo, useState } from "react";
import {
  FileText,
  FolderOpen,
  Heart,
  MessageCircle,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Timer,
} from "lucide-react";
import {
  getWorkspaceFileContent,
  getWorkspaceInfo,
  getWorkspaceRelations,
  listWorkspaceFiles,
  saveWorkspaceFileContent,
} from "../api";
import type { WorkspaceFileItem } from "../types";
import {
  Badge,
  EmptyState,
  Loading,
  MetricPill,
  NoticeBanner,
  PageHeader,
  SurfaceCard,
} from "../components/ui";
import { IconBadge } from "../components/icons";

function fmtBytes(bytes?: number): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return "-";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtLastDispatch(value: unknown): string {
  if (!value || typeof value !== "object") return "-";
  const item = value as {
    channel?: unknown;
    user_id?: unknown;
    session_id?: unknown;
  };
  const channel = String(item.channel ?? "").trim();
  const userId = String(item.user_id ?? "").trim();
  const sessionId = String(item.session_id ?? "").trim();
  const parts = [channel, userId, sessionId].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : "-";
}

function matchesFileQuery(item: WorkspaceFileItem, query: string): boolean {
  if (!query) return true;
  return `${item.path} ${item.category}`.toLowerCase().includes(query);
}

function pickPreferredFile(
  fileList: WorkspaceFileItem[],
): WorkspaceFileItem | undefined {
  return (
    fileList.find((f) => f.path === "config.json") ||
    fileList.find((f) => f.path === "AGENTS.md") ||
    fileList.find((f) => f.path === "SOUL.md") ||
    fileList[0]
  );
}

export default function WorkspacePage() {
  const [workspace, setWorkspace] = useState<any>(null);
  const [relations, setRelations] = useState<any>(null);
  const [files, setFiles] = useState<WorkspaceFileItem[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("");
  const [content, setContent] = useState<string>("");
  const [originalContent, setOriginalContent] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [fileQuery, setFileQuery] = useState("");
  const [notice, setNotice] = useState("");

  const hasChanges = content !== originalContent;
  const normalizedFileQuery = fileQuery.trim().toLowerCase();

  const grouped = useMemo(() => {
    const out = new Map<string, WorkspaceFileItem[]>();
    for (const item of files) {
      if (!matchesFileQuery(item, normalizedFileQuery)) {
        continue;
      }
      const group = item.category || "other";
      if (!out.has(group)) out.set(group, []);
      out.get(group)!.push(item);
    }
    for (const list of out.values()) {
      list.sort((a, b) => a.path.localeCompare(b.path));
    }
    return out;
  }, [files, normalizedFileQuery]);

  async function selectFile(path: string) {
    setSelectedPath(path);
    setLoading(true);
    try {
      const data = await getWorkspaceFileContent(path);
      setContent(data.content || "");
      setOriginalContent(data.content || "");
    } finally {
      setLoading(false);
    }
  }

  async function onLoad() {
    setLoading(true);
    try {
      const [ws, rel, fileList] = await Promise.all([
        getWorkspaceInfo(),
        getWorkspaceRelations(),
        listWorkspaceFiles(),
      ]);
      setWorkspace(ws);
      setRelations(rel);
      setFiles(fileList);
      setLoaded(true);

      const existsSelected = fileList.some((f) => f.path === selectedPath);
      if (!selectedPath || !existsSelected) {
        const preferred = pickPreferredFile(fileList);
        if (preferred) {
          await selectFile(preferred.path);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function onSave() {
    if (!selectedPath) return;
    setSaving(true);
    try {
      await saveWorkspaceFileContent(selectedPath, content);
      setOriginalContent(content);
      setNotice(`Saved ${selectedPath}`);
      await onLoad();
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    void onLoad();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Workspace Control"
        title="Workspace Files"
        description="View and edit key runtime files in one place. Keep config, skills, heartbeat, cron, and memory content in the same workspace."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Key Files" value={files.length} />
            <MetricPill label="Current File" value={selectedPath || "-"} />
            <MetricPill
              label="Edit Status"
              value={hasChanges ? "Unsaved" : "Synced"}
            />
          </div>
        }
        actions={
          <button onClick={onLoad}>
            <RefreshCw size={15} />
            Refresh Workspace
          </button>
        }
      />

      {notice && <NoticeBanner variant="success">{notice}</NoticeBanner>}

      {!loaded && (
        <EmptyState
          icon={
            <IconBadge tone="slate">
              <FolderOpen size={20} />
            </IconBadge>
          }
          title="Load Workspace Info"
          description="Display key files and support online editing"
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Load
            </button>
          }
        />
      )}

      {relations && (
        <SurfaceCard
          title="Workspace Relations"
          description="Quickly confirm connection relationships between sessions, skills, cron jobs, heartbeat, and config."
          className="mb-4"
        >
          <div className="workspace-rel-grid mt-3">
            <div className="workspace-rel-card">
              <div className="workspace-rel-title">Chat</div>
              <div className="workspace-rel-value">
                <IconBadge tone="blue" size="sm">
                  <MessageCircle size={12} />
                </IconBadge>
                sessions: {relations?.chat?.session_total ?? 0}
              </div>
              <div className="workspace-rel-meta">
                chats.json: {relations?.chat?.chats_file_total ?? 0}
              </div>
            </div>
            <div className="workspace-rel-card">
              <div className="workspace-rel-title">Skills</div>
              <div className="workspace-rel-value">
                <IconBadge tone="violet" size="sm">
                  <Puzzle size={12} />
                </IconBadge>
                active: {relations?.skills?.active_count ?? 0}
              </div>
              <div className="workspace-rel-meta">
                {(relations?.skills?.active_skills || []).join(", ") || "-"}
              </div>
            </div>
            <div className="workspace-rel-card">
              <div className="workspace-rel-title">Cron Jobs</div>
              <div className="workspace-rel-value">
                <IconBadge tone="amber" size="sm">
                  <Timer size={12} />
                </IconBadge>
                {relations?.cron?.enabled ?? 0}/{relations?.cron?.total ?? 0}
              </div>
              <div className="workspace-rel-meta">enabled / total</div>
            </div>
            <div className="workspace-rel-card">
              <div className="workspace-rel-title">Heartbeat</div>
              <div className="workspace-rel-value">
                <IconBadge tone="danger" size="sm">
                  <Heart size={12} />
                </IconBadge>
                {relations?.heartbeat?.enabled ? "enabled" : "disabled"}
              </div>
              <div className="workspace-rel-meta">
                every: {relations?.heartbeat?.every || "-"} · target:{" "}
                {relations?.heartbeat?.target || "-"}
              </div>
            </div>
            <div className="workspace-rel-card">
              <div className="workspace-rel-title">Config</div>
              <div className="workspace-rel-value">
                <IconBadge tone="teal" size="sm">
                  <Settings size={12} />
                </IconBadge>
                lang: {relations?.config?.language || "-"}
              </div>
              <div className="workspace-rel-meta">
                channels:{" "}
                {(relations?.config?.available_channels || []).join(", ") ||
                  "-"}
              </div>
              <div className="workspace-rel-meta">
                last_dispatch:{" "}
                {fmtLastDispatch(relations?.config?.last_dispatch)}
              </div>
            </div>
          </div>
          {Array.isArray(relations.links) && relations.links.length > 0 && (
            <div className="mt-3">
              {relations.links.map((line: string) => (
                <div key={line} className="muted text-sm">
                  - {line}
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      <div className="workspace-layout">
        <div className="workspace-file-list surface-card">
          <div className="surface-card-head">
            <div>
              <h3>Key Files</h3>
              <p>
                Quickly switch by category, ideal for maintaining core files like `config.json` and `AGENTS.md`.
              </p>
            </div>
          </div>
          <input
            value={fileQuery}
            onChange={(e) => setFileQuery(e.target.value)}
            placeholder="Search file path or category"
            style={{ marginBottom: 12 }}
          />
          {Array.from(grouped.entries()).map(([group, items]) => (
            <div key={group} className="workspace-group">
              <div className="workspace-group-title">{group}</div>
              {items.map((file) => (
                <button
                  key={file.path}
                  className={`workspace-file-item${
                    selectedPath === file.path ? " active" : ""
                  }`}
                  onClick={() => void selectFile(file.path)}
                >
                  <div className="workspace-file-row">
                    <FileText size={13} />
                    <span className="workspace-file-path">{file.path}</span>
                  </div>
                  <div className="workspace-file-meta">
                    {file.required && <Badge variant="warning">Required</Badge>}
                    {!file.exists && <Badge variant="neutral">Not Created</Badge>}
                    {file.exists && <span>{fmtBytes(file.size)}</span>}
                  </div>
                </button>
              ))}
            </div>
          ))}
          {grouped.size === 0 && (
            <div className="empty-inline">No matching files for current filter</div>
          )}
        </div>

        <div className="workspace-editor surface-card">
          <div className="workspace-editor-head">
            <div>
              <h3>{selectedPath || "Select a file"}</h3>
              {workspace?.working_dir && (
                <div className="muted text-xs mt-2">
                  WORKING_DIR: {workspace.working_dir}
                </div>
              )}
            </div>
            <div className="row">
              <button
                className="btn-secondary btn-sm"
                onClick={() => setContent(originalContent)}
                disabled={!selectedPath || !hasChanges || saving}
              >
                <RotateCcw size={14} />
                Reset
              </button>
              <button
                className="btn-sm"
                onClick={() => void onSave()}
                disabled={!selectedPath || !hasChanges || saving}
              >
                <Save size={14} />
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>

          {loading ? (
            <Loading text="Loading file..." />
          ) : (
            <textarea
              className="workspace-editor-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                selectedPath
                  ? "File is empty, you can edit and save directly"
                  : "Select a file on the left to edit"
              }
              disabled={!selectedPath}
            />
          )}
        </div>
      </div>
    </div>
  );
}
