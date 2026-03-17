import { useEffect, useMemo, useState } from "react";
import { Plug, Radio, RefreshCw, Save, Trash2 } from "lucide-react";
import {
  getBindings,
  getChannelAccounts,
  getChannelCatalog,
  getChannels,
  installCustomChannel,
  listCustomChannels,
  removeCustomChannel,
  updateBindings,
  updateChannelAccounts,
} from "../api";
import type { ChannelItem } from "../types";
import {
  Badge,
  EmptyState,
  MetricPill,
  NoticeBanner,
  PageHeader,
  SurfaceCard,
} from "../components/ui";
import { ChannelGlyph, IconBadge } from "../components/icons";

type NoticeState = {
  variant: "success" | "danger" | "warning" | "info";
  text: string;
};

function includesQuery(value: string, query: string): boolean {
  return value.toLowerCase().includes(query);
}

export default function ChannelsPage() {
  const [channels, setChannels] = useState<ChannelItem[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [customChannels, setCustomChannels] = useState<any[]>([]);
  const [accountsJson, setAccountsJson] = useState<string>("{}");
  const [bindingsJson, setBindingsJson] = useState<string>("[]");
  const [installKey, setInstallKey] = useState<string>("");
  const [installPath, setInstallPath] = useState<string>("");
  const [installUrl, setInstallUrl] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<NoticeState | null>(null);

  async function onLoad() {
    const [rows, cat, custom, accounts, bindings] = await Promise.all([
      getChannels(),
      getChannelCatalog(),
      listCustomChannels(),
      getChannelAccounts(),
      getBindings(),
    ]);
    setChannels(rows);
    setCatalog(Array.isArray(cat?.channels) ? cat.channels : []);
    setCustomChannels(Array.isArray(custom) ? custom : []);
    setAccountsJson(JSON.stringify(accounts || {}, null, 2));
    setBindingsJson(JSON.stringify(bindings || [], null, 2));
    setLoaded(true);
  }

  async function onSaveAccountsAndBindings() {
    setSaving(true);
    try {
      const parsedAccounts = JSON.parse(accountsJson || "{}");
      const parsedBindings = JSON.parse(bindingsJson || "[]");
      await updateChannelAccounts(parsedAccounts);
      await updateBindings(Array.isArray(parsedBindings) ? parsedBindings : []);
      setNotice({ variant: "success", text: "Accounts and bindings saved" });
      await onLoad();
    } catch (error: any) {
      setNotice({
        variant: "danger",
        text: error?.message || "Failed to save accounts and bindings",
      });
    } finally {
      setSaving(false);
    }
  }

  async function onInstallCustom() {
    setSaving(true);
    try {
      await installCustomChannel({
        key: installKey.trim(),
        path: installPath.trim() || undefined,
        url: installUrl.trim() || undefined,
        overwrite: true,
      });
      setInstallPath("");
      setInstallUrl("");
      setNotice({ variant: "success", text: "Custom channel plugin installed/updated" });
      await onLoad();
    } catch (error: any) {
      setNotice({
        variant: "danger",
        text: error?.message || "Failed to install custom channel",
      });
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    void onLoad();
  }, []);

  async function onRemoveCustomChannel(key: string) {
    if (!window.confirm(`Are you sure you want to delete plugin ${key}?`)) return;
    try {
      await removeCustomChannel(key);
      setNotice({
        variant: "success",
        text: `Plugin ${key} deleted`,
      });
      await onLoad();
    } catch (error: any) {
      setNotice({
        variant: "danger",
        text: error?.message || "Failed to delete custom channel",
      });
    }
  }

  const queryText = query.trim().toLowerCase();
  const filteredChannels = useMemo(
    () =>
      channels.filter((item) =>
        includesQuery(`${item.name} ${item.type}`, queryText),
      ),
    [channels, queryText],
  );
  const filteredCatalog = useMemo(
    () =>
      catalog.filter((item) =>
        includesQuery(
          `${String(item.key)} ${item.builtin ? "builtin" : "custom"}`,
          queryText,
        ),
      ),
    [catalog, queryText],
  );
  const filteredCustom = useMemo(
    () =>
      customChannels.filter((item) =>
        includesQuery(
          `${String(item.key)} ${String(item.path || "")}`,
          queryText,
        ),
      ),
    [customChannels, queryText],
  );

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Multi-channel Ingress"
        title="Channel Management"
        description="Manage built-in channels, custom plugins, account mappings, and routing bindings in one control surface."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Registered" value={channels.length} />
            <MetricPill label="Catalog Entries" value={catalog.length} />
            <MetricPill label="Custom Plugins" value={customChannels.length} />
          </div>
        }
        actions={
          <div className="toolbar-row">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search channels / catalog / plugins"
            />
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Refresh Channels
            </button>
          </div>
        }
      />

      {notice && (
        <NoticeBanner variant={notice.variant}>{notice.text}</NoticeBanner>
      )}

      {!loaded && channels.length === 0 && (
        <EmptyState
          icon={
            <IconBadge tone="blue">
              <Radio size={20} />
            </IconBadge>
          }
          title="Click Refresh to Load Channels"
          description="View all registered communication channel information"
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Load
            </button>
          }
        />
      )}

      <div className="dashboard-grid">
        <SurfaceCard
          title="Registered Channels"
          description="These are the actual runtime entry points; start here to inspect status and type."
          className="span-7"
        >
          <div className="card-list animate-list">
            {filteredChannels.length === 0 && (
              <div className="empty-inline">No channels match the current filters</div>
            )}
            {filteredChannels.map((item: ChannelItem, idx: number) => (
              <div key={idx} className="data-row">
                <div className="data-row-info">
                  <div className="data-row-title">
                    <ChannelGlyph channel={item.name} />
                    {item.name}
                  </div>
                  <div className="data-row-meta">
                    The current instance is registered with the runtime message dispatch pipeline.
                  </div>
                </div>
                <div className="data-row-actions">
                  <Badge variant="info">{item.type}</Badge>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard
          title="Channel Catalog"
          description="A unified catalog for built-in and external plugins, useful for verifying load sources."
          className="span-5"
        >
          <div className="card-list animate-list">
            {filteredCatalog.length === 0 && (
              <div className="empty-inline">No catalog entries match the current filters</div>
            )}
            {filteredCatalog.map((item: any) => (
              <div key={String(item.key)} className="data-row compact">
                <div className="data-row-info">
                  <div className="data-row-title">
                    <ChannelGlyph channel={String(item.key)} />
                    {String(item.key)}
                  </div>
                </div>
                <div className="data-row-actions">
                  <Badge variant={item.builtin ? "info" : "warning"}>
                    {item.builtin ? "builtin" : "custom"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard
          title="Install Custom Channel"
          description="Install or update from a local path or remote URL, suitable for webhooks, enterprise IM, or custom message ingress."
          className="span-5"
        >
          <div className="form-stack">
            <input
              placeholder="channel key (e.g. webhook)"
              value={installKey}
              onChange={(e) => setInstallKey(e.target.value)}
            />
            <input
              placeholder="local path (optional)"
              value={installPath}
              onChange={(e) => setInstallPath(e.target.value)}
            />
            <input
              placeholder="remote url (optional)"
              value={installUrl}
              onChange={(e) => setInstallUrl(e.target.value)}
            />
            <button
              onClick={onInstallCustom}
              disabled={saving || !installKey.trim()}
            >
              <Plug size={15} />
              Install / Update Plugin
            </button>
          </div>

          <div className="card-list animate-list mt-4">
            {filteredCustom.length === 0 && (
              <div className="empty-inline">
                {customChannels.length === 0
                  ? "No custom plugins"
                  : "No plugins match the current filters"}
              </div>
            )}
            {filteredCustom.map((item: any) => (
              <div key={String(item.key)} className="data-row compact">
                <div className="data-row-info">
                  <div className="data-row-title">{String(item.key)}</div>
                  <div className="data-row-meta">{String(item.path || "")}</div>
                </div>
                <div className="data-row-actions">
                  <button
                    className="btn-secondary btn-sm"
                    onClick={() => void onRemoveCustomChannel(String(item.key))}
                  >
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard
          title="Accounts & Bindings"
          description="Account instances and bindings directly affect message routing and hot-reload into runtime after saving."
          className="span-7"
          actions={
            <button onClick={onSaveAccountsAndBindings} disabled={saving}>
              <Save size={15} />
              Save & Hot Reload
            </button>
          }
        >
          <div className="config-grid">
            <div className="code-editor-card">
              <label className="hint">channel_accounts (JSON)</label>
              <textarea
                className="pre"
                style={{ minHeight: 260 }}
                value={accountsJson}
                onChange={(e) => setAccountsJson(e.target.value)}
              />
            </div>
            <div className="code-editor-card">
              <label className="hint">bindings (JSON)</label>
              <textarea
                className="pre"
                style={{ minHeight: 260 }}
                value={bindingsJson}
                onChange={(e) => setBindingsJson(e.target.value)}
              />
            </div>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
