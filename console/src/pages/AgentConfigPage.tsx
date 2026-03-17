import { useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { Download, Save, Settings, SlidersHorizontal } from "lucide-react";
import { getAgentRunningConfig, updateAgentRunningConfig } from "../api";
import type { AgentRunningConfig } from "../types";
import {
  EmptyState,
  MetricPill,
  NoticeBanner,
  PageHeader,
  SurfaceCard,
} from "../components/ui";

export default function AgentConfigPage() {
  const [config, setConfig] = useState<AgentRunningConfig>({
    max_iters: 50,
    max_input_length: 128000,
  });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  async function onLoad() {
    setConfig(await getAgentRunningConfig());
    setLoaded(true);
  }

  useEffect(() => {
    void onLoad();
  }, []);

  function updateNumericField(key: keyof AgentRunningConfig, fallback: number) {
    return (e: ChangeEvent<HTMLInputElement>) => {
      setConfig((prev: AgentRunningConfig) => ({
        ...prev,
        [key]: Number(e.target.value) || fallback,
      }));
    };
  }

  async function onSave() {
    setSaving(true);
    try {
      await updateAgentRunningConfig(config);
      setNotice("Agent running config saved");
      await onLoad();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Runtime Tuning"
        title="Agent Config"
        description="Tune high-frequency runtime parameters in one place to balance reasoning depth, context length, and interaction speed."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Max Iterations" value={config.max_iters} />
            <MetricPill label="Context Limit" value={config.max_input_length} />
          </div>
        }
        actions={
          <div className="row">
            <button className="btn-secondary" onClick={onLoad}>
              <Download size={15} />
              {loaded ? "Reload" : "Load Config"}
            </button>
            <button onClick={onSave} disabled={saving}>
              <Save size={15} />
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        }
      />

      {notice && <NoticeBanner variant="success">{notice}</NoticeBanner>}

      {!loaded ? (
        <EmptyState
          icon={<Settings size={28} />}
          title="Load Agent Config"
          description="Click the load button above to fetch the current config"
          action={
            <button onClick={onLoad}>
              <Download size={15} />
              Load
            </button>
          }
        />
      ) : (
        <div className="dashboard-grid">
          <SurfaceCard
            title="Reasoning Steps"
            description="Useful for controlling task depth. Higher values improve complex task success rates, but increase cost and latency."
            className="span-6"
          >
            <div className="config-card refined">
              <div className="config-label">
                <SlidersHorizontal
                  size={14}
                  style={{ marginRight: 6, verticalAlign: "middle" }}
                />
                Max Iterations
              </div>
              <div className="config-desc">Maximum reasoning steps allowed for a single agent task</div>
              <input
                type="number"
                value={config.max_iters}
                onChange={updateNumericField("max_iters", 1)}
              />
            </div>
          </SurfaceCard>

          <SurfaceCard
            title="Context Capacity"
            description="Useful for controlling how much context a single task can hold, directly affecting long papers and long tool outputs."
            className="span-6"
          >
            <div className="config-card refined">
              <div className="config-label">
                <SlidersHorizontal
                  size={14}
                  style={{ marginRight: 6, verticalAlign: "middle" }}
                />
                Max Input Length
              </div>
              <div className="config-desc">Maximum tokens allowed for a single input</div>
              <input
                type="number"
                value={config.max_input_length}
                onChange={updateNumericField("max_input_length", 1000)}
              />
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
}
