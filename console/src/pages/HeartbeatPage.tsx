import { useEffect, useState } from "react";
import { Heart, RefreshCw } from "lucide-react";
import { getHeartbeat } from "../api";
import {
  EmptyState,
  MetricPill,
  PageHeader,
  SurfaceCard,
} from "../components/ui";

function heartbeatEnabledLabel(
  heartbeat: { enabled?: boolean } | null,
  loaded: boolean,
): string {
  if (!loaded) return "-";
  return heartbeat?.enabled ? "Yes" : "No";
}

export default function HeartbeatPage() {
  const [heartbeat, setHeartbeat] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);

  async function onLoad() {
    setHeartbeat(await getHeartbeat());
    setLoaded(true);
  }

  useEffect(() => {
    void onLoad();
  }, []);

  const showEmptyState = !loaded && !heartbeat;

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Liveness Check"
        title="Heartbeat"
        description="View the current configuration and runtime status of the heartbeat task to confirm whether the system will auto-wake on schedule."
        meta={
          <div className="page-header-meta-row">
            <MetricPill
              label="Enabled"
              value={heartbeatEnabledLabel(heartbeat, loaded)}
            />
            <MetricPill label="Frequency" value={heartbeat?.every || "-"} />
          </div>
        }
        actions={
          <button onClick={onLoad}>
            <RefreshCw size={15} />
            Refresh Heartbeat
          </button>
        }
      />

      {showEmptyState && (
        <EmptyState
          icon={<Heart size={28} />}
          title="Check System Heartbeat"
          description="Click refresh to view real-time status of all components"
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Load
            </button>
          }
        />
      )}

      {heartbeat && (
        <SurfaceCard
          title="Heartbeat Config"
          description="The raw runtime heartbeat configuration structure is returned here, useful for diagnosing schedule targets and parameters."
        >
          <pre className="pre">{JSON.stringify(heartbeat, null, 2)}</pre>
        </SurfaceCard>
      )}
    </div>
  );
}
