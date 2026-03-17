import { useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  MessageSquare,
  FileText,
  Radio,
  MessageCircle,
  Timer,
  Heart,
  Activity,
  FolderOpen,
  Puzzle,
  Cable,
  Settings,
  Cpu,
  KeyRound,
  Menu,
  X,
  Github,
  BookOpen,
  Users,
  Mail,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";
import ChatPage from "./pages/ChatPage";
import PapersPage from "./pages/PapersPage";
import StatusPage from "./pages/StatusPage";
import ChannelsPage from "./pages/ChannelsPage";
import SessionsPage from "./pages/SessionsPage";
import CronJobsPage from "./pages/CronJobsPage";
import HeartbeatPage from "./pages/HeartbeatPage";
import EnvironmentsPage from "./pages/EnvironmentsPage";
import SkillsPage from "./pages/SkillsPage";
import McpPage from "./pages/McpPage";
import WorkspacePage from "./pages/WorkspacePage";
import AgentConfigPage from "./pages/AgentConfigPage";
import ModelsPage from "./pages/ModelsPage";
import ConsoleCronBubble from "./components/ConsoleCronBubble";
import { IconBadge } from "./components/icons";
import { useI18n } from "./i18n";

type NavItem = {
  to: string;
  label: string;
  icon: React.ReactNode;
};

type NavItemConfig = {
  to: string;
  label: string;
  icon: LucideIcon;
  tone:
    | "brand"
    | "teal"
    | "blue"
    | "green"
    | "amber"
    | "danger"
    | "violet"
    | "slate";
};

type NavSection = {
  title: string;
  items: NavItem[];
};

type NavSectionConfig = {
  title: string;
  items: NavItemConfig[];
};

type TopLink = {
  label: string;
  href: string;
  icon: React.ReactNode;
};

const navSectionConfigs: NavSectionConfig[] = [
  {
    title: "Research",
    items: [
      {
        to: "/chat",
        label: "AI Chat",
        icon: MessageSquare,
        tone: "brand",
      },
      {
        to: "/papers",
        label: "Paper Search",
        icon: FileText,
        tone: "teal",
      },
    ],
  },
  {
    title: "Control",
    items: [
      {
        to: "/channels",
        label: "Channels",
        icon: Radio,
        tone: "blue",
      },
      {
        to: "/sessions",
        label: "Sessions",
        icon: MessageCircle,
        tone: "green",
      },
      {
        to: "/cron-jobs",
        label: "Cron Jobs",
        icon: Timer,
        tone: "amber",
      },
      {
        to: "/heartbeat",
        label: "Heartbeat",
        icon: Heart,
        tone: "danger",
      },
      {
        to: "/status",
        label: "System Status",
        icon: Activity,
        tone: "violet",
      },
    ],
  },
  {
    title: "Agent",
    items: [
      {
        to: "/workspace",
        label: "Workspace",
        icon: FolderOpen,
        tone: "slate",
      },
      {
        to: "/skills",
        label: "Skills",
        icon: Puzzle,
        tone: "brand",
      },
      {
        to: "/mcp",
        label: "MCP",
        icon: Cable,
        tone: "teal",
      },
      {
        to: "/agent-config",
        label: "Agent Config",
        icon: Settings,
        tone: "violet",
      },
    ],
  },
  {
    title: "Settings",
    items: [
      {
        to: "/models",
        label: "Models",
        icon: Cpu,
        tone: "blue",
      },
      {
        to: "/environments",
        label: "Environment Variables",
        icon: KeyRound,
        tone: "amber",
      },
    ],
  },
];

function renderNavIcon(
  Icon: LucideIcon,
  tone: NavItemConfig["tone"],
): React.ReactNode {
  return (
    <IconBadge tone={tone} size="sm">
      <Icon size={14} />
    </IconBadge>
  );
}

function buildNavSections(): NavSection[] {
  return navSectionConfigs.map((section) => ({
    title: section.title,
    items: section.items.map((item) => ({
      to: item.to,
      label: item.label,
      icon: renderNavIcon(item.icon, item.tone),
    })),
  }));
}

function buildTopLinks(_locale: "zh" | "en"): TopLink[] {
  return [
    {
      label: "GitHub",
      href: "https://github.com/spayyavula/myresearchbot",
      icon: <Github size={14} />,
    },
    {
      label: "Community",
      href: "https://github.com/orgs/Research-Equality/repositories",
      icon: <Users size={14} />,
    },
    {
      label: "Email",
      href: "mailto:mxyang25@stu.pku.edu.cn",
      icon: <Mail size={14} />,
    },
    {
      label: "Docs",
      href: "https://github.com/spayyavula/myresearchbot",
      icon: <BookOpen size={14} />,
    },
    {
      label: "About Me",
      href: "https://github.com/ymx10086",
      icon: <Github size={14} />,
    },
  ];
}

export default function App() {
  const location = useLocation();
  const { locale, setLocale } = useI18n();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navSections = buildNavSections();
  const topLinks = buildTopLinks(locale);

  return (
    <div className="layout">
      <aside className={`sidebar${sidebarOpen ? " open" : ""}`}>
        <div className="brand">
          <div className="brand-title">
            <div className="brand-logo">
              <svg width="34" height="34" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="34" height="34" rx="8" fill="url(#logo-grad)" />
                <circle cx="12" cy="13" r="2.5" fill="#0c1520" />
                <circle cx="22" cy="13" r="2.5" fill="#0c1520" />
                <circle cx="12" cy="13" r="1.2" fill="#0db8b8" />
                <circle cx="22" cy="13" r="1.2" fill="#0db8b8" />
                <path d="M10 20 Q17 25 24 20" stroke="#0c1520" strokeWidth="2" strokeLinecap="round" fill="none" />
                <rect x="7" y="5" width="4" height="2" rx="1" fill="#0c1520" opacity="0.5" />
                <rect x="23" y="5" width="4" height="2" rx="1" fill="#0c1520" opacity="0.5" />
                <path d="M8 27 L13 27 L13 30 Q10.5 32 8 30 Z" fill="url(#logo-grad)" opacity="0.6" />
                <path d="M21 27 L26 27 L26 30 Q23.5 32 21 30 Z" fill="url(#logo-grad)" opacity="0.6" />
                <defs>
                  <linearGradient id="logo-grad" x1="0" y1="0" x2="34" y2="34">
                    <stop offset="0%" stopColor="#0db8b8" />
                    <stop offset="100%" stopColor="#0a8f8f" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <div>
              <span className="brand-wordmark">ResearchBot</span>
              <p className="brand-mission">Where repetition exits, creation enters.</p>
            </div>
          </div>
        </div>

        <nav className="menu">
          {navSections.map((section) => (
            <div key={section.title} className="nav-section">
              <div className="nav-section-label">{section.title}</div>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `nav-link${isActive ? " active" : ""}`
                  }
                  onClick={() => setSidebarOpen(false)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-badge">
            <span className="sidebar-footer-dot" />
            ResearchBot Running
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="content">
        <div className="console-topbar">
          <div className="console-topbar-left">
            <button
              type="button"
              className="mobile-sidebar-toggle"
              aria-label={sidebarOpen ? "Close navigation" : "Open navigation"}
              onClick={() => setSidebarOpen((value) => !value)}
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <nav className="console-topnav" aria-label="Console Links">
              {topLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="console-topnav-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </a>
              ))}
            </nav>
          </div>
          <div className="console-topbar-right">
            <label className="console-locale-picker">
              <span className="console-locale-label">Language</span>
              <div className="console-locale-select-wrap">
                <select
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as "zh" | "en")}
                  aria-label="Switch language"
                >
                  <option value="zh">Chinese</option>
                  <option value="en">English</option>
                </select>
                <ChevronDown size={14} className="console-locale-chevron" />
              </div>
            </label>
          </div>
        </div>
        <ConsoleCronBubble />
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<ChatPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/papers" element={<PapersPage />} />
          <Route path="/channels" element={<ChannelsPage />} />
          <Route path="/sessions" element={<SessionsPage />} />
          <Route path="/cron-jobs" element={<CronJobsPage />} />
          <Route path="/heartbeat" element={<HeartbeatPage />} />
          <Route path="/status" element={<StatusPage />} />
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/agent-config" element={<AgentConfigPage />} />
          <Route path="/models" element={<ModelsPage />} />
          <Route path="/environments" element={<EnvironmentsPage />} />
          <Route path="/mcp" element={<McpPage />} />
        </Routes>
      </main>
    </div>
  );
}
