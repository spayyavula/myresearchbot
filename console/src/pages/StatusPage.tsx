import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Heart,
  MessageSquareMore,
  Puzzle,
  RefreshCw,
  Workflow,
  Wrench,
  XCircle,
  Zap,
} from "lucide-react";
import {
  getControlLogs,
  getControlStatus,
  getHealth,
  getHeartbeat,
  getStatus,
  listActiveSkills,
  reloadControlRuntime,
} from "../api";
import {
  MetricPill,
  PageHeader,
  StatCard,
  SurfaceCard,
} from "../components/ui";
import { useI18n } from "../i18n";

type OverviewState = {
  health: string;
  agentName: string;
  running: boolean | null;
  toolCount: number | null;
  activeSkills: number | null;
  heartbeatEnabled: boolean | null;
};

const INITIAL_OVERVIEW: OverviewState = {
  health: "unknown",
  agentName: "-",
  running: null,
  toolCount: null,
  activeSkills: null,
  heartbeatEnabled: null,
};

function resolveDisplayAgent(controlData: any) {
  const runnerAgents = Array.isArray(controlData?.runtime?.runner?.agents)
    ? controlData.runtime.runner.agents
    : [];
  return (
    runnerAgents.find((item: any) => item?.default) ||
    runnerAgents.find((item: any) => item?.running) ||
    runnerAgents[0] ||
    null
  );
}

function buildOverviewState(
  controlData: any,
  statusData: any,
  healthResult: PromiseSettledResult<any>,
  activeSkillsResult: PromiseSettledResult<any>,
  heartbeatResult: PromiseSettledResult<any>,
): OverviewState {
  const displayAgent = resolveDisplayAgent(controlData);
  const runningFromControl =
    typeof controlData?.runner_running === "boolean"
      ? controlData.runner_running
      : typeof controlData?.runtime?.runner?.running === "boolean"
      ? controlData.runtime.runner.running
      : null;
  const activeSkillsFromApi =
    activeSkillsResult.status === "fulfilled"
      ? activeSkillsResult.value.length
      : null;
  const heartbeatFromControl = controlData?.runtime?.heartbeat || null;
  const heartbeatFromApi =
    heartbeatResult.status === "fulfilled" ? heartbeatResult.value : null;

  return {
    health:
      healthResult.status === "fulfilled"
        ? healthResult.value.status
        : controlData || statusData
        ? "ok"
        : "down",
    agentName: String(
      controlData?.runtime?.runner?.agent_name ||
        statusData?.agent_name ||
        displayAgent?.id ||
        controlData?.runtime?.runner?.default_agent_id ||
        "-",
    ),
    running:
      typeof runningFromControl === "boolean"
        ? runningFromControl
        : statusData
        ? Boolean(statusData.running)
        : null,
    toolCount:
      statusData?.tool_count != null ||
      controlData?.runtime?.runner?.tool_count != null ||
      displayAgent?.tool_count != null
        ? Number(
            controlData?.runtime?.runner?.tool_count ??
              statusData?.tool_count ??
              displayAgent?.tool_count ??
              0,
          )
        : null,
    activeSkills:
      controlData?.runtime?.skills?.active_count != null
        ? Number(controlData.runtime.skills.active_count)
        : activeSkillsFromApi,
    heartbeatEnabled:
      typeof heartbeatFromControl?.enabled === "boolean"
        ? Boolean(heartbeatFromControl.enabled)
        : typeof heartbeatFromApi?.enabled === "boolean"
        ? Boolean(heartbeatFromApi.enabled)
        : null,
  };
}

function shouldRetryOverview(overview: OverviewState): boolean {
  return (
    overview.health !== "ok" ||
    overview.running === null ||
    overview.toolCount === null ||
    overview.activeSkills === null ||
    overview.heartbeatEnabled === null
  );
}

export default function StatusPage() {
  useI18n();
  const [overview, setOverview] = useState<OverviewState>(INITIAL_OVERVIEW);
  const [control, setControl] = useState<any>(null);
  const [logTail, setLogTail] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const onRefreshStatus = useCallback(async () => {
    setLoading(true);
    try {
      const [
        controlResult,
        statusResult,
        healthResult,
        logsResult,
        activeSkillsResult,
        heartbeatResult,
      ] = await Promise.allSettled([
        getControlStatus(),
        getStatus(),
        getHealth(),
        getControlLogs(80),
        listActiveSkills(),
        getHeartbeat(),
      ]);

      const controlData =
        controlResult.status === "fulfilled" ? controlResult.value : null;
      const statusData =
        statusResult.status === "fulfilled" ? statusResult.value : null;

      setControl(controlData);
      setOverview(
        buildOverviewState(
          controlData,
          statusData,
          healthResult,
          activeSkillsResult,
          heartbeatResult,
        ),
      );
      setLogTail(
        logsResult.status === "fulfilled"
          ? String(logsResult.value?.content || "")
          : "",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void onRefreshStatus();
  }, [onRefreshStatus]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void onRefreshStatus();
    }, 10000);

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void onRefreshStatus();
      }
    };

    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [onRefreshStatus]);

  useEffect(() => {
    if (!shouldRetryOverview(overview)) {
      return;
    }

    const retry = window.setTimeout(() => {
      void onRefreshStatus();
    }, 2500);

    return () => window.clearTimeout(retry);
  }, [overview, onRefreshStatus]);

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Control Plane"
        title="System Status"
        description="Inspect service health, automation runs, model usage, and control-plane runtime in one place."
        meta={
          <div className="page-header-meta-row">
            <MetricPill
              label="API"
              value={overview.health === "ok" ? "Healthy" : overview.health}
            />
            <MetricPill
              label="Agent"
              value={
                overview.running === null
                  ? "Unknown"
                  : overview.running
                  ? "Running"
                  : "Stopped"
              }
            />
            <MetricPill
              label="Heartbeat"
              value={
                overview.heartbeatEnabled === null
                  ? "Unknown"
                  : overview.heartbeatEnabled
                  ? "Enabled"
                  : "Off"
              }
            />
          </div>
        }
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={async () => {
                setLoading(true);
                try {
                  await reloadControlRuntime();
                  await onRefreshStatus();
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
            >
              <Zap size={15} />
              Hot Reload
            </button>
            <button onClick={onRefreshStatus} disabled={loading}>
              <RefreshCw size={15} className={loading ? "spinner" : ""} />
              Refresh Status
            </button>
          </div>
        }
      />

      <SurfaceCard
        title="Service Overview"
        description="Confirm health, agent status, and loaded capabilities first, then drill into specific pipelines."
        className="mb-4"
      >
        <div className="stat-row" data-no-auto-translate>
          <StatCard
            label="API Health"
            value={overview.health === "ok" ? "Healthy" : overview.health}
            icon={
              overview.health === "ok" ? (
                <CheckCircle2 size={20} />
              ) : (
                <XCircle size={20} />
              )
            }
            variant={overview.health === "ok" ? "success" : "danger"}
          />
          <StatCard
            label="Agent"
            value={overview.agentName}
            icon={<Bot size={20} />}
            variant="brand"
          />
          <StatCard
            label="Runtime"
            value={
              overview.running === null
                ? "Unknown"
                : overview.running
                ? "Running"
                : "Stopped"
            }
            icon={<Activity size={20} />}
            variant={
              overview.running === null
                ? "info"
                : overview.running
                ? "success"
                : "warning"
            }
          />
          <StatCard
            label="Available Tools"
            value={overview.toolCount ?? "Unknown"}
            icon={<Wrench size={20} />}
            variant={overview.toolCount === null ? "warning" : "info"}
          />
          <StatCard
            label="Active Skills"
            value={overview.activeSkills ?? "Unknown"}
            icon={<Puzzle size={20} />}
            variant={overview.activeSkills === null ? "info" : "warning"}
          />
          <StatCard
            label="Heartbeat"
            value={
              overview.heartbeatEnabled === null
                ? "Unknown"
                : overview.heartbeatEnabled
                ? "Enabled"
                : "Off"
            }
            icon={<Heart size={20} />}
            variant={
              overview.heartbeatEnabled === null
                ? "warning"
                : overview.heartbeatEnabled
                ? "success"
                : "danger"
            }
          />
        </div>
      </SurfaceCard>

      {control && (
        <>
          <SurfaceCard
            title="Runtime & Models"
            description="This reflects agent instance scale, model request volume, and whether the fallback chain is working."
            className="mb-4"
          >
            <div className="stat-row">
              <StatCard
                label="Run Mode"
                value={control.mode || "-"}
                icon={<Zap size={20} />}
                variant="brand"
              />
              <StatCard
                label="Uptime"
                value={
                  control.uptime_seconds
                    ? `${Math.round(control.uptime_seconds)}s`
                    : "-"
                }
                icon={<Clock size={20} />}
                variant="info"
              />
              <StatCard
                label="Cron Jobs"
                value={
                  Array.isArray(control.cron_jobs)
                    ? control.cron_jobs.length
                    : 0
                }
                icon={<RefreshCw size={20} />}
                variant="warning"
              />
              <StatCard
                label="Agent Instances"
                value={
                  Array.isArray(control?.runtime?.runner?.agents)
                    ? control.runtime.runner.agents.length
                    : 0
                }
                icon={<Bot size={20} />}
                variant="info"
              />
              <StatCard
                label="Model Requests"
                value={control?.runtime?.runner?.usage?.requests ?? 0}
                icon={<Activity size={20} />}
                variant="brand"
              />
              <StatCard
                label="Fallback Count"
                value={control?.runtime?.runner?.usage?.fallbacks ?? 0}
                icon={<RefreshCw size={20} />}
                variant="warning"
              />
            </div>
          </SurfaceCard>

          <SurfaceCard
            title="Channels & Automation"
            description="Focus on ingress coverage, queue backlog, and automation execution results."
          >
            <div className="stat-row">
              <StatCard
                label="Registered Channels"
                value={control?.runtime?.channels?.registered_channels ?? 0}
                icon={<Workflow size={20} />}
                variant="brand"
              />
              <StatCard
                label="Queued Messages"
                value={control?.runtime?.channels?.queued_messages ?? 0}
                icon={<MessageSquareMore size={20} />}
                variant="info"
              />
              <StatCard
                label="In-Progress Keys"
                value={control?.runtime?.channels?.in_progress_keys ?? 0}
                icon={<Activity size={20} />}
                variant="warning"
              />
              <StatCard
                label="Automation Success"
                value={control?.runtime?.automation?.succeeded ?? 0}
                icon={<CheckCircle2 size={20} />}
                variant="success"
              />
              <StatCard
                label="Automation Failures"
                value={control?.runtime?.automation?.failed ?? 0}
                icon={<AlertTriangle size={20} />}
                variant="danger"
              />
            </div>
          </SurfaceCard>
        </>
      )}

      <SurfaceCard
        title="Runtime Logs"
        description="Last 80 lines, useful for quickly checking hot reload, automation, and channel issues."
        className="terminal-card"
      >
        <pre
          className="pre"
          style={{ maxHeight: 320, overflow: "auto" }}
          data-no-auto-translate
        >
          {logTail || "No logs yet"}
        </pre>
      </SurfaceCard>
    </div>
  );
}
