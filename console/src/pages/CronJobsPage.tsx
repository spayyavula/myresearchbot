import { useEffect, useMemo, useState } from "react";
import {
  Timer,
  RefreshCw,
  Play,
  Square,
  Pencil,
  Trash2,
  Plus,
  Save,
  X,
} from "lucide-react";
import {
  createCronJob,
  deleteCronJob,
  getChannels,
  getCronJobState,
  getCronJobs,
  replaceCronJob,
  runCronJobNow,
  stopCronJob,
  toggleCronJob,
} from "../api";
import type {
  ChannelItem,
  CronJobItem,
  CronJobState,
  CronTaskType,
} from "../types";
import {
  PageHeader,
  EmptyState,
  Badge,
  Toggle,
  DetailModal,
  MetricPill,
  NoticeBanner,
  SurfaceCard,
} from "../components/ui";
import { ChannelGlyph, IconBadge } from "../components/icons";
import { useI18n } from "../i18n";

const DEFAULT_TIMEZONE =
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

type CronJobForm = {
  name: string;
  cron: string;
  timezone: string;
  enabled: boolean;
  task_type: CronTaskType;
  content: string;
  channel: string;
  target_user_id: string;
  target_session_id: string;
  mode: "stream" | "final";
  max_concurrency: number;
  timeout_seconds: number;
  misfire_grace_seconds: number;
};

type NoticeState = {
  variant: "success" | "danger" | "warning" | "info";
  text: string;
};

function emptyForm(): CronJobForm {
  return {
    name: "",
    cron: "0 21 * * *",
    timezone: DEFAULT_TIMEZONE,
    enabled: true,
    task_type: "agent",
    content: "",
    channel: "console",
    target_user_id: "main",
    target_session_id: "main",
    mode: "final",
    max_concurrency: 1,
    timeout_seconds: 120,
    misfire_grace_seconds: 60,
  };
}

function extractPrompt(request: CronJobItem["request"]): string {
  if (!request) return "";
  const input = request.input;
  if (typeof input === "string") return input;
  if (Array.isArray(input)) {
    for (const item of input) {
      if (!item || typeof item !== "object") continue;
      const anyItem = item as any;
      if (typeof anyItem.text === "string" && anyItem.text.trim()) {
        return anyItem.text;
      }
      if (Array.isArray(anyItem.content)) {
        for (const part of anyItem.content) {
          if (
            part &&
            typeof part === "object" &&
            (part as any).type === "text" &&
            typeof (part as any).text === "string" &&
            (part as any).text.trim()
          ) {
            return (part as any).text;
          }
        }
      }
    }
  }
  return "";
}

function toForm(job: CronJobItem): CronJobForm {
  return {
    name: job.name,
    cron: job.cron,
    timezone: job.timezone,
    enabled: job.enabled,
    task_type: job.task_type,
    content:
      job.task_type === "text" ? job.text ?? "" : extractPrompt(job.request),
    channel: job.channel || "console",
    target_user_id: job.target_user_id || "main",
    target_session_id: job.target_session_id || "main",
    mode: job.mode,
    max_concurrency: job.runtime.max_concurrency,
    timeout_seconds: job.runtime.timeout_seconds,
    misfire_grace_seconds: job.runtime.misfire_grace_seconds,
  };
}

function toPayload(
  form: CronJobForm,
  editing: CronJobItem | null,
): CronJobItem {
  const channel = form.channel.trim() || "console";
  const targetUser = form.target_user_id.trim() || "main";
  const targetSession = form.target_session_id.trim() || "main";
  const content = form.content.trim();

  const payload: CronJobItem = {
    id: editing?.id || "",
    name: form.name.trim(),
    enabled: form.enabled,
    task_type: form.task_type,
    cron: form.cron.trim(),
    timezone: form.timezone.trim() || "UTC",
    channel,
    target_user_id: targetUser,
    target_session_id: targetSession,
    mode: form.mode,
    text: form.task_type === "text" ? content : null,
    request:
      form.task_type === "agent"
        ? {
            input: [
              {
                role: "user",
                type: "message",
                content: [{ type: "text", text: content }],
              },
            ],
            user_id: targetUser,
            session_id: targetSession,
            channel,
          }
        : null,
    schedule: {
      type: "cron",
      cron: form.cron.trim(),
      timezone: form.timezone.trim() || "UTC",
    },
    dispatch: {
      type: "channel",
      channel,
      target: {
        user_id: targetUser,
        session_id: targetSession,
      },
      mode: form.mode,
      meta: editing?.dispatch.meta ?? {},
    },
    runtime: {
      max_concurrency: Math.max(1, Math.floor(form.max_concurrency)),
      timeout_seconds: Math.max(1, Math.floor(form.timeout_seconds)),
      misfire_grace_seconds: Math.max(
        0,
        Math.floor(form.misfire_grace_seconds),
      ),
    },
    meta: editing?.meta ?? {},
  };
  return payload;
}

function jobMatchesFilters(
  job: CronJobItem,
  queryText: string,
  statusFilter: "all" | "enabled" | "paused",
): boolean {
  if (statusFilter === "enabled" && !job.enabled) return false;
  if (statusFilter === "paused" && job.enabled) return false;
  if (!queryText) return true;
  return [
    job.name,
    job.cron,
    job.channel || "",
    job.target_user_id || "",
    job.target_session_id || "",
    job.task_type,
  ]
    .join(" ")
    .toLowerCase()
    .includes(queryText);
}

export default function CronJobsPage() {
  const { t } = useI18n();
  const [jobs, setJobs] = useState<CronJobItem[]>([]);
  const [channels, setChannels] = useState<string[]>(["console"]);
  const [loaded, setLoaded] = useState(false);
  const [runningJobId, setRunningJobId] = useState<string>("");
  const [togglingJobId, setTogglingJobId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [deletingJobId, setDeletingJobId] = useState<string>("");
  const [editingJob, setEditingJob] = useState<CronJobItem | null>(null);
  const [form, setForm] = useState<CronJobForm | null>(null);
  const [jobStates, setJobStates] = useState<Record<string, CronJobState>>({});
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "enabled" | "paused"
  >("all");
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const channelOptions = useMemo(() => {
    const names = new Set<string>(["console", ...channels]);
    return [...names].filter((name) => name.trim());
  }, [channels]);

  async function onLoad() {
    const [jobList, channelList] = await Promise.all([
      getCronJobs(),
      getChannels().catch(() => [] as ChannelItem[]),
    ]);
    const stateEntries = await Promise.all(
      jobList.map(async (job) => {
        try {
          return [job.id, await getCronJobState(job.id)] as const;
        } catch {
          return [job.id, {} as CronJobState] as const;
        }
      }),
    );
    setJobs(jobList);
    setChannels(channelList.map((ch) => ch.name).filter((name) => !!name));
    setJobStates(Object.fromEntries(stateEntries));
    setLoaded(true);
  }

  useEffect(() => {
    void onLoad();
  }, []);

  async function onToggle(jobId: string, enabled: boolean) {
    setTogglingJobId(jobId);
    try {
      await toggleCronJob(jobId, enabled);
      setNotice({
        variant: "success",
        text: enabled ? "Cron job enabled" : "Cron job paused",
      });
      await onLoad();
    } finally {
      setTogglingJobId("");
    }
  }

  async function onRunNow(jobId: string) {
    setRunningJobId(jobId);
    try {
      await runCronJobNow(jobId);
      setNotice({ variant: "info", text: "Triggered immediate execution, waiting for completion" });

      for (let attempt = 0; attempt < 180; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        const state = await getCronJobState(jobId);
        setJobStates((prev) => ({ ...prev, [jobId]: state }));
        const pendingRuns = Number(state.pending_runs ?? 0);
        const runningCount = Number(state.running_count ?? 0);
        if (pendingRuns > 0 || runningCount > 0) {
          continue;
        }
        if (state.last_status === "error") {
          setNotice({
            variant: "danger",
            text: state.last_error || "Cron job execution failed",
          });
        } else {
          setNotice({ variant: "success", text: "Cron job execution completed" });
        }
        await onLoad();
        return;
      }

      setNotice({
        variant: "warning",
        text: "Task is still running or queued, refresh later to check status",
      });
      await onLoad();
    } finally {
      setRunningJobId("");
    }
  }

  async function onStopNow(jobId: string) {
    setRunningJobId(jobId);
    try {
      const result = await stopCronJob(jobId);
      const state = await getCronJobState(jobId);
      setJobStates((prev) => ({ ...prev, [jobId]: state }));
      setNotice({
        variant: "warning",
        text:
          result.cancelled > 0
            ? `Stopped ${result.cancelled} running task instances`
            : "No running instances to stop",
      });
      await onLoad();
    } finally {
      setRunningJobId("");
    }
  }

  async function onDelete(job: CronJobItem) {
    if (
      !window.confirm(t('Confirm delete cron job "{name}"?', { name: job.name }))
    )
      return;
    setDeletingJobId(job.id);
    try {
      await deleteCronJob(job.id);
      setNotice({ variant: "success", text: `Deleted job ${job.name}` });
      if (editingJob?.id === job.id) {
        setEditingJob(null);
        setForm(null);
      }
      await onLoad();
    } finally {
      setDeletingJobId("");
    }
  }

  function onCreate() {
    setEditingJob(null);
    setForm(emptyForm());
  }

  function onEdit(job: CronJobItem) {
    setEditingJob(job);
    setForm(toForm(job));
  }

  function closeModal() {
    setEditingJob(null);
    setForm(null);
  }

  function updateFormField<K extends keyof CronJobForm>(
    key: K,
    value: CronJobForm[K],
  ) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function onSave() {
    if (!form) return;
    if (!form.name.trim()) {
      setNotice({ variant: "danger", text: t("Job name cannot be empty") });
      return;
    }
    if (!form.cron.trim()) {
      setNotice({ variant: "danger", text: t("Cron expression cannot be empty") });
      return;
    }
    if (!form.content.trim()) {
      setNotice({
        variant: "danger",
        text:
          form.task_type === "text"
            ? t("Text content cannot be empty")
            : t("Agent prompt cannot be empty"),
      });
      return;
    }

    const payload = toPayload(form, editingJob);
    setSaving(true);
    try {
      if (editingJob) {
        await replaceCronJob(editingJob.id, payload);
      } else {
        await createCronJob(payload);
      }
      setNotice({
        variant: "success",
        text: editingJob ? "Cron job updated" : "Cron job created",
      });
      closeModal();
      await onLoad();
    } finally {
      setSaving(false);
    }
  }

  const queryText = query.trim().toLowerCase();
  const filteredJobs = useMemo(
    () => jobs.filter((job) => jobMatchesFilters(job, queryText, statusFilter)),
    [jobs, queryText, statusFilter],
  );
  const enabledJobCount = useMemo(
    () => jobs.filter((job) => job.enabled).length,
    [jobs],
  );

  function isJobActive(jobId: string): boolean {
    const state = jobStates[jobId];
    return (
      Number(state?.pending_runs ?? 0) > 0 ||
      Number(state?.running_count ?? 0) > 0 ||
      state?.last_status === "running" ||
      state?.last_status === "queued"
    );
  }

  function getJobRuntimeLabel(jobId: string): string {
    const state = jobStates[jobId];
    if (!state) return "Unknown";
    if (Number(state.running_count ?? 0) > 0) return "Running";
    if (Number(state.pending_runs ?? 0) > 0) return "Queued";
    switch (state.last_status) {
      case "success":
        return "Last Succeeded";
      case "error":
        return "Last Failed";
      case "skipped":
        return "Stopped";
      case "running":
        return "Running";
      case "queued":
        return "Queued";
      default:
        return "Idle";
    }
  }

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Automation Scheduler"
        title="Cron Jobs"
        description="Manage periodically executed automation tasks, covering editing, deletion, immediate execution, channel settings, and runtime limits."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Jobs" value={jobs.length} />
            <MetricPill label="Enabled" value={enabledJobCount} />
            <MetricPill label="Channels" value={channelOptions.length} />
          </div>
        }
        actions={
          <div className="filter-toolbar">
            <div className="filter-field filter-field-compact">
              <span className="filter-field-label">Status</span>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as "all" | "enabled" | "paused",
                  )
                }
              >
                <option value="all">All</option>
                <option value="enabled">Enabled</option>
                <option value="paused">Paused</option>
              </select>
            </div>
            <div className="filter-field filter-field-grow">
              <span className="filter-field-label">Search</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search job / cron / channel / target"
              />
            </div>
            <div className="filter-toolbar-actions">
              <button className="btn-secondary" onClick={onCreate}>
                <Plus size={15} />
                New Job
              </button>
              <button onClick={onLoad}>
                <RefreshCw size={15} />
                Refresh Jobs
              </button>
            </div>
          </div>
        }
      />

      {notice && (
        <NoticeBanner variant={notice.variant}>{notice.text}</NoticeBanner>
      )}

      {!loaded && jobs.length === 0 && (
        <EmptyState
          icon={
            <IconBadge tone="amber">
              <Timer size={20} />
            </IconBadge>
          }
          title="Load Cron Jobs"
          description="View and control all automated cron jobs"
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Load
            </button>
          }
        />
      )}

      {loaded && jobs.length === 0 && (
        <EmptyState
          icon={
            <IconBadge tone="amber">
              <Timer size={20} />
            </IconBadge>
          }
          title="No Cron Jobs"
          description="You can create a new cron job, or ask the Agent to create one in chat"
          action={
            <button onClick={onCreate}>
              <Plus size={15} />
              New Job
            </button>
          }
        />
      )}

      {jobs.length > 0 && (
        <SurfaceCard
          title="Job List"
          description="Consider turning high-value, repeatable research workflows into cron jobs with explicit channels and target sessions."
        >
          <div className="card-list animate-list">
            {filteredJobs.length === 0 && (
              <div className="empty-inline">No matching jobs for current filter</div>
            )}
            {filteredJobs.map((job) => (
              <div key={job.id || job.name} className="data-row">
                <div className="data-row-info">
                  <div className="data-row-title">
                    <Timer
                      size={14}
                      style={{ marginRight: 6, verticalAlign: "middle" }}
                    />
                    {job.name}
                  </div>
                  <div className="data-row-meta">
                    {t("Cron: {cron} ({timezone})", {
                      cron: job.cron,
                      timezone: job.timezone,
                    })}
                    <span style={{ margin: "0 6px" }}>·</span>
                    {t("Type: {taskType}", { taskType: job.task_type })}
                    <span style={{ margin: "0 6px" }}>·</span>
                    {t("Channel")}:{" "}
                    <span className="inline-row">
                      <ChannelGlyph channel={job.channel || "console"} />
                      {job.channel || "console"}
                    </span>
                    <span style={{ margin: "0 6px" }}>·</span>
                    {t("Target: {user}/{session}", {
                      user: job.target_user_id || "main",
                      session: job.target_session_id || "main",
                    })}
                    <span style={{ margin: "0 6px" }}>·</span>
                    {t("Mode: {mode}", { mode: job.mode })}
                    <span style={{ margin: "0 6px" }}>·</span>
                    {job.enabled ? (
                      <Badge variant="success">{t("Enabled")}</Badge>
                    ) : (
                      <Badge variant="neutral">{t("Paused")}</Badge>
                    )}
                    <span style={{ margin: "0 6px" }}>·</span>
                    <Badge
                      variant={
                        isJobActive(job.id)
                          ? "warning"
                          : jobStates[job.id]?.last_status === "error"
                          ? "danger"
                          : "neutral"
                      }
                    >
                      {getJobRuntimeLabel(job.id)}
                    </Badge>
                  </div>
                </div>
                <div className="data-row-actions">
                  <button
                    className="btn-sm"
                    onClick={() => onRunNow(job.id)}
                    disabled={runningJobId === job.id || isJobActive(job.id)}
                  >
                    <Play size={14} />
                    {runningJobId === job.id && isJobActive(job.id)
                      ? "Processing..."
                      : "Run Now"}
                  </button>
                  <button
                    className="btn-sm btn-secondary"
                    onClick={() => onStopNow(job.id)}
                    disabled={runningJobId === job.id || !isJobActive(job.id)}
                  >
                    <Square size={14} />
                    Stop
                  </button>
                  <button
                    className="btn-sm btn-secondary"
                    onClick={() => onEdit(job)}
                  >
                    <Pencil size={14} />
                    Edit
                  </button>
                  <button
                    className="btn-sm danger"
                    onClick={() => onDelete(job)}
                    disabled={deletingJobId === job.id}
                  >
                    <Trash2 size={14} />
                    {deletingJobId === job.id ? "Deleting..." : "Delete"}
                  </button>
                  <Toggle
                    checked={job.enabled}
                    disabled={togglingJobId === job.id}
                    onChange={(checked) => onToggle(job.id, checked)}
                  />
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {form && (
        <DetailModal
          title={editingJob ? "Edit Cron Job" : "New Cron Job"}
          onClose={closeModal}
        >
          <div className="cron-form-grid">
            <label className="cron-form-field cron-form-span-2">
              <span>Job Name</span>
              <input
                value={form.name}
                onChange={(e) => updateFormField("name", e.target.value)}
                placeholder="e.g.: Daily arXiv encrypted traffic classification paper summary"
              />
            </label>

            <label className="cron-form-field">
              <span>Cron Expression</span>
              <input
                value={form.cron}
                onChange={(e) => updateFormField("cron", e.target.value)}
                placeholder="0 21 * * *"
              />
            </label>

            <label className="cron-form-field">
              <span>Timezone</span>
              <input
                value={form.timezone}
                onChange={(e) => updateFormField("timezone", e.target.value)}
                placeholder="Asia/Shanghai"
              />
            </label>

            <label className="cron-form-field">
              <span>Task Type</span>
              <select
                value={form.task_type}
                onChange={(e) =>
                  updateFormField("task_type", e.target.value as CronTaskType)
                }
              >
                <option value="agent">agent</option>
                <option value="text">text</option>
              </select>
            </label>

            <label className="cron-form-field">
              <span>Channel (default: console)</span>
              <input
                list="cron-channel-options"
                value={form.channel}
                onChange={(e) => updateFormField("channel", e.target.value)}
                placeholder="console"
              />
            </label>
            <datalist id="cron-channel-options">
              {channelOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>

            <label className="cron-form-field">
              <span>Target User ID</span>
              <input
                value={form.target_user_id}
                onChange={(e) =>
                  updateFormField("target_user_id", e.target.value)
                }
                placeholder="main"
              />
            </label>

            <label className="cron-form-field">
              <span>Target Session ID</span>
              <input
                value={form.target_session_id}
                onChange={(e) =>
                  updateFormField("target_session_id", e.target.value)
                }
                placeholder="main"
              />
            </label>

            <label className="cron-form-field">
              <span>Send Mode</span>
              <select
                value={form.mode}
                onChange={(e) =>
                  updateFormField("mode", e.target.value as "stream" | "final")
                }
              >
                <option value="final">final</option>
                <option value="stream">stream</option>
              </select>
            </label>

            <label className="cron-form-field">
              <span>Enabled State</span>
              <select
                value={form.enabled ? "enabled" : "paused"}
                onChange={(e) =>
                  updateFormField("enabled", e.target.value === "enabled")
                }
              >
                <option value="enabled">Enabled</option>
                <option value="paused">Paused</option>
              </select>
            </label>

            <label className="cron-form-field">
              <span>Max Concurrency</span>
              <input
                type="number"
                min={1}
                value={form.max_concurrency}
                onChange={(e) =>
                  updateFormField(
                    "max_concurrency",
                    Number(e.target.value) || 1,
                  )
                }
              />
            </label>

            <label className="cron-form-field">
              <span>Timeout (seconds)</span>
              <input
                type="number"
                min={1}
                value={form.timeout_seconds}
                onChange={(e) =>
                  updateFormField(
                    "timeout_seconds",
                    Number(e.target.value) || 120,
                  )
                }
              />
            </label>

            <label className="cron-form-field">
              <span>Misfire Grace (seconds)</span>
              <input
                type="number"
                min={0}
                value={form.misfire_grace_seconds}
                onChange={(e) =>
                  updateFormField(
                    "misfire_grace_seconds",
                    Number(e.target.value) || 0,
                  )
                }
              />
            </label>

            <label className="cron-form-field cron-form-span-2">
              <span>
                {form.task_type === "text" ? "Text Content" : "Agent Prompt"}
              </span>
              <textarea
                rows={5}
                value={form.content}
                onChange={(e) => updateFormField("content", e.target.value)}
                placeholder={
                  form.task_type === "text"
                    ? "Enter the text content to send"
                    : "e.g.: Search today's arXiv for encrypted traffic classification papers and summarize"
                }
              />
            </label>
          </div>

          <div className="cron-form-actions">
            <button
              className="btn-secondary"
              onClick={closeModal}
              disabled={saving}
            >
              <X size={14} />
              Cancel
            </button>
            <button onClick={onSave} disabled={saving}>
              <Save size={14} />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </DetailModal>
      )}
    </div>
  );
}
