import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import {
  Server,
  RefreshCw,
  Plus,
  Trash2,
  Edit2,
  Save,
  X,
  Globe,
  Key,
  Play,
  CheckCircle,
} from "lucide-react";
import {
  listProviders,
  createProvider,
  updateProvider,
  setProviderEnabled,
  applyProvider,
  deleteProvider,
  listAvailableModels,
} from "../api";
import type { ProviderItem } from "../types";
import {
  PageHeader,
  EmptyState,
  Badge,
  Toggle,
  MetricPill,
  SurfaceCard,
} from "../components/ui";
import { useI18n } from "../i18n";

const PROVIDER_TYPES = [
  "openai",
  "anthropic",
  "ollama",
  "dashscope",
  "deepseek",
  "other",
  "custom",
] as const;

type ProviderPreset = {
  key: string;
  label: string;
  description: string;
  provider_type: string;
  base_url: string;
  api_key_placeholder: string;
  model_names: string[];
};

type ProviderFormState = {
  name: string;
  preset_key: string;
  provider_type: string;
  model_names: string[];
  api_key: string;
  base_url: string;
};

type EditForm = ProviderFormState;
type FormMode = "add" | "edit";

const PLATFORM_PRESETS: ProviderPreset[] = [
  {
    key: "openai",
    label: "OpenAI",
    description: "Official OpenAI API",
    provider_type: "openai",
    base_url: "https://api.openai.com/v1",
    api_key_placeholder: "sk-...",
    model_names: ["gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-4.1", "o4-mini"],
  },
  {
    key: "deepseek",
    label: "DeepSeek",
    description: "DeepSeek official API",
    provider_type: "deepseek",
    base_url: "https://api.deepseek.com/v1",
    api_key_placeholder: "sk-...",
    model_names: ["deepseek-chat", "deepseek-reasoner"],
  },
  {
    key: "dashscope",
    label: "DashScope / Tongyi Qianwen",
    description: "Alibaba Cloud Bailian OpenAI-compatible mode",
    provider_type: "dashscope",
    base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    api_key_placeholder: "sk-...",
    model_names: ["qwen-max", "qwen-plus", "qwen-turbo", "qwq-plus"],
  },
  {
    key: "openrouter",
    label: "OpenRouter",
    description: "OpenAI-compatible aggregation gateway",
    provider_type: "openai",
    base_url: "https://openrouter.ai/api/v1",
    api_key_placeholder: "sk-or-...",
    model_names: [
      "openai/gpt-5",
      "anthropic/claude-sonnet-4",
      "google/gemini-2.5-pro",
      "deepseek/deepseek-chat-v3-0324",
    ],
  },
  {
    key: "siliconflow",
    label: "SiliconFlow",
    description: "SiliconFlow OpenAI-compatible API",
    provider_type: "openai",
    base_url: "https://api.siliconflow.cn/v1",
    api_key_placeholder: "sk-...",
    model_names: [
      "Qwen/Qwen3-32B",
      "deepseek-ai/DeepSeek-V3",
      "deepseek-ai/DeepSeek-R1",
      "THUDM/GLM-4.1V-9B-Thinking",
    ],
  },
  {
    key: "ollama",
    label: "Ollama",
    description: "Local Ollama service",
    provider_type: "ollama",
    base_url: "http://127.0.0.1:11434/v1",
    api_key_placeholder: "Ollama does not require an API Key",
    model_names: ["llama3.2", "qwen2.5", "deepseek-r1", "mistral"],
  },
  {
    key: "custom",
    label: "Custom",
    description: "Manually fill in provider type / base_url / models",
    provider_type: "openai",
    base_url: "",
    api_key_placeholder: "Custom API Key",
    model_names: [],
  },
];

const PRESET_BY_KEY = Object.fromEntries(
  PLATFORM_PRESETS.map((preset) => [preset.key, preset]),
) as Record<string, ProviderPreset>;

function dedupeStrings(items: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const value = item.trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

function normalizeModelNames(provider: Partial<ProviderItem>): string[] {
  const raw = Array.isArray(provider.model_names) ? provider.model_names : [];
  const merged = dedupeStrings([
    ...raw.map((item) => String(item ?? "")),
    String(provider.model_name ?? ""),
  ]);
  return merged.length > 0 ? merged : [""];
}

function createFormState(
  presetKey = "openai",
  provider?: Partial<ProviderItem>,
): ProviderFormState {
  const preset = PRESET_BY_KEY[presetKey] ?? PRESET_BY_KEY.openai;
  return {
    name: provider?.name ?? "",
    preset_key: preset.key,
    provider_type: provider?.provider_type ?? preset.provider_type,
    model_names: normalizeModelNames({
      model_names: preset.model_names.slice(0, 1),
      ...provider,
    }),
    api_key: "",
    base_url: provider?.base_url ?? preset.base_url,
  };
}

function inferPresetKey(provider: ProviderItem): string {
  const providerType = (provider.provider_type ?? "").trim().toLowerCase();
  const baseUrl = (provider.base_url ?? "").trim();
  for (const preset of PLATFORM_PRESETS) {
    if (preset.key === "custom") continue;
    if (preset.provider_type !== providerType) continue;
    if (
      !baseUrl &&
      PLATFORM_PRESETS.filter((item) => item.provider_type === providerType)
        .length === 1
    ) {
      return preset.key;
    }
    if (!baseUrl && preset.key === "openai" && providerType === "openai") {
      return preset.key;
    }
    if (preset.base_url === baseUrl) {
      return preset.key;
    }
  }
  return "custom";
}

function groupAvailableModels(models: any[]): Record<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const item of models) {
    const provider = String(item?.provider ?? "")
      .trim()
      .toLowerCase();
    const name = String(item?.name ?? "").trim();
    if (!provider || !name) continue;
    grouped.set(provider, [...(grouped.get(provider) ?? []), name]);
  }

  return Object.fromEntries(
    Array.from(grouped.entries()).map(([provider, names]) => [
      provider,
      dedupeStrings(names),
    ]),
  );
}

function buildModelOptions(
  form: ProviderFormState,
  availableModels: Record<string, string[]>,
): string[] {
  const preset = PRESET_BY_KEY[form.preset_key];
  const presetModels = preset?.model_names ?? [];
  const providerModels = availableModels[form.provider_type] ?? [];
  return dedupeStrings([
    ...presetModels,
    ...providerModels,
    ...form.model_names,
  ]);
}

function toProviderPayload(form: ProviderFormState): ProviderItem {
  const modelNames = dedupeStrings(form.model_names);
  return {
    name: form.name.trim(),
    provider_type: form.provider_type.trim(),
    model_name: modelNames[0] ?? "",
    model_names: modelNames,
    api_key: form.api_key.trim(),
    base_url: form.base_url.trim(),
  };
}

function hasApiKeyRequirement(form: ProviderFormState): boolean {
  return form.provider_type !== "ollama";
}

function buildProviderSearchText(provider: ProviderItem): string {
  return [
    provider.name,
    provider.provider_type,
    provider.base_url || "",
    ...normalizeModelNames(provider),
  ]
    .join(" ")
    .toLowerCase();
}

export default function ModelsPage() {
  const { t } = useI18n();
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [availableModels, setAvailableModels] = useState<
    Record<string, string[]>
  >({});
  const [loaded, setLoaded] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState<ProviderFormState>(createFormState());
  const [addSaving, setAddSaving] = useState(false);

  const [editingName, setEditingName] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(createFormState());
  const [editSaving, setEditSaving] = useState(false);

  const [applyingName, setApplyingName] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  function showSuccess(msg: string) {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3000);
  }

  async function onLoad() {
    setError(null);
    try {
      const [providerResult, modelResult] = await Promise.allSettled([
        listProviders(),
        listAvailableModels(),
      ]);
      if (providerResult.status !== "fulfilled") {
        throw providerResult.reason;
      }
      setProviders(providerResult.value);
      setAvailableModels(
        modelResult.status === "fulfilled"
          ? groupAvailableModels(modelResult.value)
          : {},
      );
      setLoaded(true);
    } catch (e: any) {
      setError(e?.message || "Load failed");
    }
  }

  useEffect(() => {
    void onLoad();
  }, []);

  function updateFormPreset(
    form: ProviderFormState,
    presetKey: string,
  ): ProviderFormState {
    const preset = PRESET_BY_KEY[presetKey] ?? PRESET_BY_KEY.custom;
    const nextModels =
      preset.model_names.length > 0
        ? [preset.model_names[0]]
        : normalizeModelNames({ model_names: form.model_names });
    return {
      ...form,
      preset_key: preset.key,
      provider_type: preset.provider_type,
      base_url: preset.base_url,
      model_names: nextModels,
    };
  }

  function updateFormField<K extends keyof ProviderFormState>(
    mode: FormMode,
    key: K,
    value: ProviderFormState[K],
  ) {
    const setForm = mode === "add" ? setAddForm : setEditForm;
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function applyPresetToForm(mode: FormMode, presetKey: string) {
    const setForm = mode === "add" ? setAddForm : setEditForm;
    setForm((prev) => updateFormPreset(prev, presetKey));
  }

  function updateFormModel(mode: FormMode, index: number, value: string) {
    const setForm = mode === "add" ? setAddForm : setEditForm;
    setForm((prev) => ({
      ...prev,
      model_names: prev.model_names.map((item, idx) =>
        idx === index ? value : item,
      ),
    }));
  }

  function addModelRow(mode: FormMode) {
    const setForm = mode === "add" ? setAddForm : setEditForm;
    setForm((prev) => ({
      ...prev,
      model_names: [...prev.model_names, ""],
    }));
  }

  function removeModelRow(mode: FormMode, index: number) {
    const setForm = mode === "add" ? setAddForm : setEditForm;
    setForm((prev) => {
      const next = prev.model_names.filter((_, idx) => idx !== index);
      return { ...prev, model_names: next.length > 0 ? next : [""] };
    });
  }

  function startAdd() {
    setAddForm(createFormState("openai"));
    setShowAdd(true);
    setEditingName(null);
  }

  function cancelAdd() {
    setShowAdd(false);
    setAddForm(createFormState("openai"));
  }

  async function onAdd() {
    const payload = toProviderPayload(addForm);
    if (!payload.name || !payload.provider_type) {
      setError("Name and platform cannot be empty");
      return;
    }
    if (!payload.model_names || payload.model_names.length === 0) {
      setError("At least one model must be selected");
      return;
    }

    setAddSaving(true);
    setError(null);
    try {
      await createProvider(payload);
      cancelAdd();
      await onLoad();
      showSuccess(`Provider "${payload.name}" added`);
    } catch (e: any) {
      setError(e?.message || "Add failed");
    } finally {
      setAddSaving(false);
    }
  }

  function startEdit(provider: ProviderItem) {
    const presetKey = inferPresetKey(provider);
    setEditingName(provider.name);
    setEditForm(
      createFormState(presetKey, {
        ...provider,
        model_names: normalizeModelNames(provider),
      }),
    );
    setShowAdd(false);
  }

  function cancelEdit() {
    setEditingName(null);
    setEditForm(createFormState("openai"));
  }

  async function onSaveEdit(name: string) {
    const payload = toProviderPayload(editForm);
    if (!payload.model_names || payload.model_names.length === 0) {
      setError("At least one model must be selected");
      return;
    }

    setEditSaving(true);
    setError(null);
    try {
      const updatePayload: Partial<ProviderItem> = {
        provider_type: payload.provider_type,
        model_name: payload.model_name,
        model_names: payload.model_names,
        base_url: payload.base_url,
      };
      if (editForm.api_key) {
        updatePayload.api_key = editForm.api_key;
      }
      await updateProvider(name, updatePayload);
      setEditingName(null);
      await onLoad();
      showSuccess(`Provider "${name}" settings saved`);
    } catch (e: any) {
      setError(e?.message || "Save failed");
    } finally {
      setEditSaving(false);
    }
  }

  async function onToggleEnabled(provider: ProviderItem) {
    setError(null);
    try {
      await setProviderEnabled(provider.name, !provider.enabled);
      await onLoad();
    } catch (e: any) {
      setError(e?.message || "Toggle failed");
    }
  }

  async function onApply(name: string) {
    setApplyingName(name);
    setError(null);
    try {
      await applyProvider(name);
      await onLoad();
      showSuccess(`"${name}" applied to Agent, configuration active`);
    } catch (e: any) {
      setError(e?.message || "Apply failed");
    } finally {
      setApplyingName(null);
    }
  }

  async function onDelete(name: string) {
    if (!window.confirm(t('Confirm delete provider "{name}"?', { name }))) return;
    setError(null);
    try {
      await deleteProvider(name);
      await onLoad();
    } catch (e: any) {
      setError(e?.message || "Delete failed");
    }
  }

  function renderModelEditor(form: ProviderFormState, mode: FormMode) {
    const options = buildModelOptions(form, availableModels);
    const datalistId = `model-options-${mode}-${form.preset_key}-${form.provider_type}`;

    return (
      <div style={{ gridColumn: "1 / -1" }}>
        <label className="config-label">Model List</label>
        {options.length > 0 && (
          <datalist id={datalistId}>
            {options.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        )}
        <div style={{ display: "grid", gap: 8 }}>
          {form.model_names.map((modelName, index) => (
            <div
              key={`${mode}-model-${index}`}
              style={{
                display: "grid",
                gridTemplateColumns:
                  options.length > 0 ? "1fr auto" : "1fr auto",
                gap: 8,
                alignItems: "center",
              }}
            >
              <input
                list={options.length > 0 ? datalistId : undefined}
                placeholder={
                  options.length > 0
                    ? "Select from dropdown or type a new model"
                    : "Enter model name"
                }
                value={modelName}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  updateFormModel(mode, index, e.target.value)
                }
              />
              <button
                className="btn-secondary btn-sm"
                onClick={() => removeModelRow(mode, index)}
                disabled={form.model_names.length <= 1}
                title="Remove this model"
              >
                <X size={13} />
              </button>
            </div>
          ))}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <button
              className="btn-secondary btn-sm"
              onClick={() => addModelRow(mode)}
            >
              <Plus size={13} />
              Add Model
            </button>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              You can type a new model name directly; the first model will be used as the default for "Apply to Agent"
            </span>
          </div>
        </div>
      </div>
    );
  }

  function renderProviderForm(form: ProviderFormState, mode: FormMode) {
    const preset = PRESET_BY_KEY[form.preset_key] ?? PRESET_BY_KEY.custom;

    return (
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div>
          <label className="config-label">Platform Template *</label>
          <select
            value={form.preset_key}
            onChange={(e: ChangeEvent<HTMLSelectElement>) =>
              applyPresetToForm(mode, e.target.value)
            }
          >
            {PLATFORM_PRESETS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          <div
            style={{
              marginTop: 6,
              fontSize: 12,
              color: "var(--text-muted)",
            }}
          >
            {preset.description}
          </div>
        </div>
        <div>
          <label className="config-label">Name *</label>
          <input
            placeholder="e.g.: lab-gateway"
            value={form.name}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              updateFormField(mode, "name", e.target.value)
            }
          />
        </div>

        {form.preset_key === "custom" && (
          <div>
            <label className="config-label">Provider Type *</label>
            <select
              value={form.provider_type}
              onChange={(e: ChangeEvent<HTMLSelectElement>) =>
                updateFormField(mode, "provider_type", e.target.value)
              }
            >
              {PROVIDER_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="config-label">
            <Key
              size={12}
              style={{ marginRight: 4, verticalAlign: "middle" }}
            />
            API Key
            {mode === "edit" ? " (leave blank to keep unchanged)" : ""}
          </label>
          <input
            type="password"
            placeholder={
              hasApiKeyRequirement(form)
                ? preset.api_key_placeholder
                : "This platform usually does not require a key"
            }
            value={form.api_key}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              updateFormField(mode, "api_key", e.target.value)
            }
          />
        </div>

        <div style={{ gridColumn: "1 / -1" }}>
          <label className="config-label">
            <Globe
              size={12}
              style={{ marginRight: 4, verticalAlign: "middle" }}
            />
            Base URL
          </label>
          <input
            placeholder="Leave blank to use platform default"
            value={form.base_url}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              updateFormField(mode, "base_url", e.target.value)
            }
          />
        </div>

        {renderModelEditor(form, mode)}
      </div>
    );
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredProviders = useMemo(
    () =>
      providers.filter((provider) =>
        buildProviderSearchText(provider).includes(normalizedQuery),
      ),
    [providers, normalizedQuery],
  );
  const enabledProviderCount = useMemo(
    () => providers.filter((provider) => provider.enabled).length,
    [providers],
  );
  const availableModelCount = useMemo(
    () =>
      Object.values(availableModels).reduce(
        (total, items) => total + items.length,
        0,
      ),
    [availableModels],
  );

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Model Routing"
        title="Models & Providers"
        description="Each provider card corresponds to a platform entry, can have multiple models attached, and can be applied directly to the current Agent runtime config."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Providers" value={providers.length} />
            <MetricPill label="Enabled" value={enabledProviderCount} />
            <MetricPill label="Discoverable Models" value={availableModelCount} />
          </div>
        }
        actions={
          <div className="toolbar-row">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search provider / model / base url"
            />
            <button className="btn-secondary" onClick={startAdd}>
              <Plus size={15} />
              Add Provider
            </button>
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Refresh
            </button>
          </div>
        }
      />

      {error && (
        <div
          className="badge badge-danger"
          style={{ display: "block", marginBottom: 12, padding: "8px 12px" }}
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          className="badge badge-success"
          style={{ display: "block", marginBottom: 12, padding: "8px 12px" }}
        >
          <CheckCircle
            size={13}
            style={{ marginRight: 6, verticalAlign: "middle" }}
          />
          {successMsg}
        </div>
      )}

      {showAdd && (
        <SurfaceCard
          title="Add Provider"
          description="Use a platform template to quickly fill in defaults, then adjust Base URL, model list, and Key for your actual deployment."
          className="mb-4"
        >
          {renderProviderForm(addForm, "add")}
          <div
            className="row"
            style={{ marginTop: 14, justifyContent: "flex-end" }}
          >
            <button className="btn-secondary" onClick={cancelAdd}>
              <X size={14} />
              Cancel
            </button>
            <button onClick={onAdd} disabled={addSaving}>
              <Save size={14} />
              {addSaving ? "Saving..." : "Add"}
            </button>
          </div>
        </SurfaceCard>
      )}

      {!loaded && !showAdd && (
        <EmptyState
          icon={<Server size={28} />}
          title="Load Provider Config"
          description="Click refresh to view configured providers, or add a new one"
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Load
            </button>
          }
        />
      )}

      {loaded && (
        <>
          {providers.length === 0 ? (
            <EmptyState
              icon={<Server size={28} />}
              title="No Providers"
              description='Click "Add Provider" in the top right to add your first LLM provider'
            />
          ) : (
            <SurfaceCard
              title="Provider List"
              description="Enabling means the entry is available. Apply writes the current entry into the active model config."
            >
              <div className="card-list animate-list">
                {filteredProviders.length === 0 && (
                  <div className="empty-inline">
                    No matching providers for current filter
                  </div>
                )}
                {filteredProviders.map((provider) => {
                  const models = normalizeModelNames(provider).filter(Boolean);
                  return (
                    <div key={provider.name}>
                      <div
                        className="data-row"
                        style={
                          provider.enabled
                            ? { borderLeft: "3px solid var(--brand-500)" }
                            : undefined
                        }
                      >
                        <div className="data-row-info">
                          <div className="data-row-title">
                            {provider.name}
                            <span style={{ marginLeft: 8 }}>
                              <Badge variant="info">
                                {provider.provider_type}
                              </Badge>
                            </span>
                            {provider.enabled && (
                              <span style={{ marginLeft: 6 }}>
                                <Badge variant="success">Enabled</Badge>
                              </span>
                            )}
                          </div>
                          <div
                            className="data-row-meta"
                            style={{
                              display: "flex",
                              gap: 12,
                              marginTop: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            {models.map((model) => (
                              <Badge key={model} variant="neutral">
                                {model}
                              </Badge>
                            ))}
                          </div>
                          <div
                            className="data-row-meta"
                            style={{
                              display: "flex",
                              gap: 16,
                              marginTop: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            {provider.api_key && (
                              <span>
                                <Key
                                  size={11}
                                  style={{
                                    marginRight: 3,
                                    verticalAlign: "middle",
                                  }}
                                />
                                {provider.api_key}
                              </span>
                            )}
                            {provider.base_url && (
                              <span>
                                <Globe
                                  size={11}
                                  style={{
                                    marginRight: 3,
                                    verticalAlign: "middle",
                                  }}
                                />
                                {provider.base_url}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="data-row-actions" style={{ gap: 8 }}>
                          <Toggle
                            checked={!!provider.enabled}
                            onChange={() => onToggleEnabled(provider)}
                          />
                          {provider.enabled && (
                            <button
                              className="btn-secondary btn-sm"
                              onClick={() => onApply(provider.name)}
                              disabled={applyingName === provider.name}
                              title="Apply to Agent (hot reload)"
                            >
                              <Play size={13} />
                              {applyingName === provider.name
                                ? "Applying..."
                                : "Apply"}
                            </button>
                          )}
                          <button
                            className="btn-secondary btn-sm"
                            onClick={() =>
                              editingName === provider.name
                                ? cancelEdit()
                                : startEdit(provider)
                            }
                            title="Edit settings"
                          >
                            {editingName === provider.name ? (
                              <X size={13} />
                            ) : (
                              <Edit2 size={13} />
                            )}
                          </button>
                          <button
                            className="btn-danger btn-sm"
                            onClick={() => onDelete(provider.name)}
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {editingName === provider.name && (
                        <div
                          className="card"
                          style={{
                            margin: "0 0 4px 0",
                            padding: 16,
                            borderTop: "none",
                            borderRadius: "0 0 12px 12px",
                            background: "rgba(248, 250, 252, 0.88)",
                          }}
                        >
                          {renderProviderForm(editForm, "edit")}
                          <div
                            className="row"
                            style={{
                              marginTop: 12,
                              justifyContent: "flex-end",
                            }}
                          >
                            <button
                              className="btn-secondary btn-sm"
                              onClick={cancelEdit}
                            >
                              <X size={13} />
                              Cancel
                            </button>
                            <button
                              className="btn-sm"
                              onClick={() => onSaveEdit(provider.name)}
                              disabled={editSaving}
                            >
                              <Save size={13} />
                              {editSaving ? "Saving..." : "Save Settings"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </SurfaceCard>
          )}
        </>
      )}
    </div>
  );
}
