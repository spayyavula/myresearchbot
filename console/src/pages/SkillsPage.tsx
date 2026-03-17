import { useEffect, useMemo, useState } from "react";
import { Puzzle, RefreshCw } from "lucide-react";
import {
  listSkills,
  listActiveSkills,
  enableSkill,
  disableSkill,
} from "../api";
import type { SkillItem } from "../types";
import {
  PageHeader,
  EmptyState,
  Badge,
  Toggle,
  MetricPill,
  NoticeBanner,
  SurfaceCard,
} from "../components/ui";

function getSkillName(skill: SkillItem, idx: number): string {
  return skill.name || `skill-${idx}`;
}

export default function SkillsPage() {
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [active, setActive] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");

  async function onLoad() {
    const [skillRows, activeRows] = await Promise.all([
      listSkills(),
      listActiveSkills(),
    ]);
    setSkills(skillRows);
    setActive(activeRows);
    setLoaded(true);
  }

  useEffect(() => {
    void onLoad();
  }, []);

  async function onToggle(skillName: string, isActive: boolean) {
    const action = isActive ? disableSkill : enableSkill;
    await action(skillName);
    setNotice(`Skill ${skillName} ${isActive ? "disabled" : "enabled"}`);
    await onLoad();
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredSkills = useMemo(
    () =>
      skills.filter((skill, idx) => {
        const skillName = getSkillName(skill, idx);
        return `${skillName} ${skill.description || ""}`
          .toLowerCase()
          .includes(normalizedQuery);
      }),
    [normalizedQuery, skills],
  );

  return (
    <div className="panel">
      <PageHeader
        eyebrow="Capability Switches"
        title="Skill Management"
        description="Enable or disable Agent skills. This affects both chat and cron tasks with task_type=agent."
        meta={
          <div className="page-header-meta-row">
            <MetricPill label="Total Skills" value={skills.length} />
            <MetricPill label="Enabled" value={active.length} />
          </div>
        }
        actions={
          <div className="toolbar-row">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skill name or description"
            />
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Refresh Skills
            </button>
          </div>
        }
      />

      {notice && <NoticeBanner variant="success">{notice}</NoticeBanner>}

      {!loaded && skills.length === 0 && (
        <EmptyState
          icon={<Puzzle size={28} />}
          title="Load Skill List"
          description="Manage available Agent skills and capabilities"
          action={
            <button onClick={onLoad}>
              <RefreshCw size={15} />
              Load
            </button>
          }
        />
      )}

      <SurfaceCard
        title="Skill Toggles"
        description="Only enable skills you currently need to keep the Agent focused."
      >
        <div className="card-list animate-list">
          {filteredSkills.length === 0 && (
            <div className="empty-inline">No matching skills for current filter</div>
          )}
          {filteredSkills.map((skill: SkillItem, idx: number) => {
            const skillName = getSkillName(skill, idx);
            const isActive = active.includes(skillName);
            return (
              <div key={skillName} className="data-row">
                <div className="data-row-info">
                  <div className="data-row-title">
                    <Puzzle
                      size={14}
                      style={{ marginRight: 6, verticalAlign: "middle" }}
                    />
                    {skillName}
                    {isActive ? (
                      <Badge variant="success">Enabled</Badge>
                    ) : (
                      <Badge variant="neutral">Disabled</Badge>
                    )}
                  </div>
                  {skill.description && (
                    <div className="data-row-meta">{skill.description}</div>
                  )}
                </div>
                <div className="data-row-actions">
                  <Toggle
                    checked={isActive}
                    onChange={() => onToggle(skillName, isActive)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </SurfaceCard>
    </div>
  );
}
