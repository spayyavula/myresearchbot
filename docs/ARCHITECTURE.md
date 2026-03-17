# ResearchClaw — Architecture & Systems Documentation

> Exhaustive technical reference for ResearchClaw's architecture, document storage subsystem, and Corrective Retrieval-Augmented Generation (CRAG) pipeline for research article retrieval.

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Layer-by-Layer Breakdown](#3-layer-by-layer-breakdown)
   - 3.1 [Frontend Layer (Console)](#31-frontend-layer-console)
   - 3.2 [Gateway Layer](#32-gateway-layer)
   - 3.3 [Multi-Channel Layer](#33-multi-channel-layer)
   - 3.4 [Agent Execution Layer](#34-agent-execution-layer)
   - 3.5 [Tools & Skills Layer](#35-tools--skills-layer)
   - 3.6 [Storage & Persistence Layer](#36-storage--persistence-layer)
   - 3.7 [Scheduler & Automation Layer](#37-scheduler--automation-layer)
4. [Document Storage Subsystem](#4-document-storage-subsystem)
   - 4.1 [Paper Ingestion Pipeline](#41-paper-ingestion-pipeline)
   - 4.2 [PDF Processing & Text Extraction](#42-pdf-processing--text-extraction)
   - 4.3 [Research Memory System](#43-research-memory-system)
   - 4.4 [Reference & Citation Management](#44-reference--citation-management)
   - 4.5 [Experiment Tracking Store](#45-experiment-tracking-store)
   - 4.6 [Storage Directory Layout](#46-storage-directory-layout)
5. [CRAG — Corrective Retrieval-Augmented Generation](#5-crag--corrective-retrieval-augmented-generation)
   - 5.1 [What is CRAG?](#51-what-is-crag)
   - 5.2 [Current Retrieval Capabilities](#52-current-retrieval-capabilities)
   - 5.3 [CRAG Pipeline Design](#53-crag-pipeline-design)
   - 5.4 [Document Chunking Strategy](#54-document-chunking-strategy)
   - 5.5 [Embedding & Vector Store](#55-embedding--vector-store)
   - 5.6 [Retrieval with Relevance Grading](#56-retrieval-with-relevance-grading)
   - 5.7 [Corrective Action Engine](#57-corrective-action-engine)
   - 5.8 [Knowledge Refinement & Answer Generation](#58-knowledge-refinement--answer-generation)
   - 5.9 [CRAG Integration Points](#59-crag-integration-points)
   - 5.10 [Implementation Roadmap](#510-implementation-roadmap)
6. [Data Models & Schemas](#6-data-models--schemas)
7. [API Reference](#7-api-reference)
8. [Configuration Reference](#8-configuration-reference)
9. [Deployment Architecture](#9-deployment-architecture)
10. [Security Model](#10-security-model)

---

## 1. System Overview

**ResearchClaw** is an AI-powered research assistant built on the [AgentScope](https://github.com/modelscope/agentscope) framework. It runs as a single-process monolith on the user's own machine, providing:

- Multi-source paper discovery (ArXiv, Semantic Scholar, Google Scholar)
- PDF ingestion, text extraction, and structured section parsing
- Persistent research memory across sessions
- Multi-channel access (Web Console, Telegram, Discord, DingTalk, Feishu, QQ, iMessage, Voice)
- Scheduled automation (daily paper digests, deadline reminders, citation alerts)
- Extensible tool/skill system for custom research workflows

**Technology Stack:**

| Layer | Technology |
|-------|-----------|
| Agent Framework | AgentScope (ReAct agent loop) |
| Web Server | FastAPI + Uvicorn |
| Frontend | React + Vite + TypeScript |
| PDF Processing | pdfplumber (primary), PyPDF2 (fallback) |
| Paper APIs | arxiv, semanticscholar, httpx |
| References | bibtexparser |
| NLP/Tokenization | transformers, tiktoken |
| Browser Automation | Playwright |
| Scheduling | APScheduler |
| Data Persistence | JSON files (no external database) |

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        User Interaction Points                      │
│  Web Console │ Telegram │ Discord │ DingTalk │ Feishu │ CLI │ Voice │
└──────┬──────────┬──────────┬──────────┬──────────┬──────┬──────┬────┘
       │          │          │          │          │      │      │
       ▼          ▼          ▼          ▼          ▼      ▼      ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     Gateway Lite Boundary                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐           │
│  │ Ingress  │  │   Auth   │  │ Dispatch │  │  Health  │           │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘           │
│                     Runtime Orchestration                           │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
                ┌──────────────┼──────────────┐
                ▼              ▼              ▼
┌──────────────────┐ ┌────────────────┐ ┌─────────────────┐
│  Channel Manager │ │  Agent Runner  │ │  Cron Manager   │
│  (queue, dedup,  │ │  (ScholarAgent │ │  (APScheduler,  │
│   workers)       │ │   ReAct loop)  │ │   paper digest) │
└──────────────────┘ └───────┬────────┘ └─────────────────┘
                             │
           ┌─────────────────┼─────────────────┐
           ▼                 ▼                 ▼
    ┌─────────────┐  ┌──────────────┐  ┌──────────────┐
    │   Tools     │  │   Skills     │  │   Memory     │
    │ (24 built-  │  │ (extensible, │  │ (research    │
    │  in tools)  │  │  from hub)   │  │  notes,      │
    └─────────────┘  └──────────────┘  │  history,    │
                                       │  papers)     │
                                       └──────────────┘
                               │
                ┌──────────────┼──────────────┐
                ▼              ▼              ▼
    ┌─────────────┐  ┌──────────────┐  ┌──────────────┐
    │  Papers/    │  │  References/ │  │ Experiments/ │
    │  (PDF cache)│  │  (BibTeX)    │  │ (tracking)   │
    └─────────────┘  └──────────────┘  └──────────────┘
```

**Key design principles:**

1. **Single-process monolith** — all components run in one FastAPI process; no microservices, no message broker.
2. **Local-first** — all data stays on the user's machine; no telemetry, no cloud dependency.
3. **Gateway Lite boundary** — runtime orchestration, ingress normalization, and dispatch are factored into `app/gateway/` without splitting into a separate process.
4. **ReAct agent loop** — the core ScholarAgent uses Thought → Action → Observation cycles to reason about research tasks.
5. **Extensible** — tools are Python functions; skills are installable packages from a remote hub.

---

## 3. Layer-by-Layer Breakdown

### 3.1 Frontend Layer (Console)

**Location:** `console/`

The web frontend is a React + Vite single-page application that communicates with the backend via REST APIs.

```
console/
├── src/                    # React source code
│   ├── components/         # UI components (Chat, Papers, Settings, Status)
│   ├── pages/              # Page-level layouts
│   ├── hooks/              # React hooks for API calls
│   └── utils/              # Formatting, constants
├── public/                 # Static assets
├── dist/                   # Production build (served by FastAPI)
├── package.json
├── vite.config.ts          # Proxies /api to backend in dev mode
└── tsconfig.json
```

**Key interactions:**
- `POST /api/agent/chat` — send messages to the agent
- `GET /api/console/chats` — list chat sessions
- `GET /api/control/status` — runtime health dashboard
- `POST /api/papers/search` — search papers from the UI
- WebSocket support for real-time push notifications

In development, `npm run dev` starts a Vite dev server that proxies `/api` to `http://127.0.0.1:8088`. In production, `console/dist/` is served directly by FastAPI as static files.

---

### 3.2 Gateway Layer

**Location:** `src/researchclaw/app/gateway/`

The Gateway Lite boundary is a refactoring of runtime orchestration into a clean internal boundary within the monolith.

```
gateway/
├── runtime.py     # GatewayRuntime — holds all runtime component references
├── ingress.py     # IngressRequest normalization for all entry points
├── dispatch.py    # DispatchTarget resolution and fanout
├── health.py      # GatewayRuntimeSnapshot aggregation
├── auth.py        # Token verification for automation/webhook endpoints
└── schemas.py     # Pydantic models for gateway data contracts
```

**Runtime Orchestration (`runtime.py`):**

The `GatewayRuntime` class is the single source of truth for all runtime components:

```python
class GatewayRuntime:
    runner: AgentRunner           # ScholarAgent wrapper
    chat_manager: ChatManager     # Chat session CRUD
    channel_manager: ChannelManager  # Multi-channel lifecycle
    mcp_manager: MCPManager       # Model Context Protocol clients
    cron_manager: CronManager     # Scheduled job orchestration
    automation_store: TriggerStore # Automation run history
    config_watcher: ConfigWatcher # Hot-reload on config changes
```

**Ingress Normalization (`ingress.py`):**

All external requests (automation triggers, channel messages, webhook payloads) are normalized into a common `IngressRequest` before reaching the agent:

```
Automation POST  ─┐
Channel message  ─┤─→ normalize_ingress_request() ─→ IngressRequest ─→ Agent
Webhook payload  ─┤
Cron manual run  ─┘
```

**Dispatch (`dispatch.py`):**

Agent responses are routed to their destination via a unified dispatch system:

```
Agent response ─→ GatewayDispatcher
                   ├─→ Single target (specific channel:user)
                   ├─→ Fanout (multiple channels)
                   └─→ Default (last-dispatch channel)
```

**Health (`health.py`):**

The `build_gateway_status_snapshot()` function aggregates runtime state from all components into a single `GatewayRuntimeSnapshot`:

```python
GatewayRuntimeSnapshot:
  runner:       { active_sessions, model, usage_counters }
  channels:     { registered, queue_backlog, in_progress, workers }
  crons:        { active_jobs, next_runs, failure_counts }
  automation:   { success_count, failure_count, last_run }
  skills:       { active_count, installed_list }
```

---

### 3.3 Multi-Channel Layer

**Location:** `src/researchclaw/app/channels/`

ResearchClaw supports 8 communication channels, all managed by a central `ChannelManager`.

```
channels/
├── base.py              # BaseChannel abstract class
├── manager.py           # ChannelManager (lifecycle, queue, workers)
├── registry.py          # Channel auto-discovery
├── renderer.py          # Markdown/plain text rendering per channel
├── schema.py            # ChannelMessage, ChannelEvent models
├── console_channel.py   # Web console (WebSocket)
├── dingtalk/            # DingTalk IM bot
├── discord_/            # Discord bot
├── telegram/            # Telegram bot
├── feishu/              # Feishu/Lark bot
├── qq/                  # QQ bot
├── imessage/            # iMessage (macOS)
└── voice/               # Voice channel (Twilio)
```

**Channel lifecycle:**

```
ChannelManager.start()
  ├─→ Discover registered channels (registry.py)
  ├─→ For each channel:
  │    ├─→ Initialize connection (API token, webhook, etc.)
  │    ├─→ Start message queue + worker pool
  │    └─→ Begin polling/webhook listening
  └─→ Expose channel health to gateway/health.py

Incoming message flow:
  Channel adapter receives raw message
  ├─→ Deduplicate (same message ID within window)
  ├─→ Normalize to ChannelMessage
  ├─→ Enqueue to per-session queue
  ├─→ Worker dequeues, sends to AgentRunner
  └─→ Response dispatched back through same channel
```

**Key guarantees:**
- **Deduplication** — same message ID is not processed twice within a configurable window
- **Session batching** — rapid successive messages from the same user are batched
- **In-progress tracking** — prevents concurrent agent runs for the same session
- **Error isolation** — one channel failure does not affect others

---

### 3.4 Agent Execution Layer

**Location:** `src/researchclaw/agents/`

The core agent is `ScholarAgent`, a ReAct-based agent built on AgentScope.

```
agents/
├── react_agent.py       # ScholarAgent — the core research agent
├── model_factory.py     # LLM provider initialization & fallback chains
├── prompt.py            # System prompt builder (language-aware)
├── schema.py            # PaperInfo, ExperimentRecord, FileBlock
├── skill_compat.py      # Skill metadata compatibility layer
├── skills_hub.py        # Remote skill installation
├── skills_manager.py    # Skill lifecycle (load, register, hot-swap)
├── command_handler.py   # In-chat command processing (/new, /compact, etc.)
├── hooks/
│   ├── bootstrap.py     # Workspace initialization on first run
│   └── memory_compaction.py  # Auto-compact when memory exceeds threshold
├── memory/              # [See Section 4.3]
├── tools/               # [See Section 3.5]
├── skills/              # [See Section 3.5]
├── md_files/            # Language-specific prompt templates
│   ├── en/              # English prompts
│   └── zh/              # Chinese prompts
└── utils/
    ├── file_handling.py
    ├── message_processing.py
    ├── setup_utils.py
    └── token_counting.py
```

**ScholarAgent ReAct Loop:**

```
User message arrives
    │
    ▼
┌─────────────────────────────────────────┐
│  System Prompt (built from prompt.py    │
│  + md_files/en/*.md + memory context)   │
└─────────────────────────┬───────────────┘
                          │
    ┌─────────────────────▼─────────────────────┐
    │              ReAct Iteration               │
    │  (max_iters=50, max_input_tokens=128K)     │
    │                                            │
    │  1. THOUGHT — reason about the task        │
    │  2. ACTION  — select tool + arguments      │
    │  3. OBSERVATION — read tool result          │
    │  4. If done → FINAL ANSWER                 │
    │     Else   → back to step 1                │
    └────────────────────────────────────────────┘
```

**Model Factory (`model_factory.py`):**

Supports multiple LLM providers with automatic fallback:

| Provider | Config Type | Example Model |
|----------|------------|---------------|
| OpenAI | `openai` | gpt-4o, gpt-4o-mini |
| Anthropic | `anthropic` | claude-3-5-sonnet |
| DashScope | `dashscope` | qwen-max, qwen-plus |
| Ollama | `ollama` | qwen3:8b, llama3 |
| Local (llama.cpp) | `llamacpp` | Any GGUF model |
| Local (MLX) | `mlx` | Any MLX model |

Fallback chain: if the primary model fails, the agent automatically tries the next configured provider.

---

### 3.5 Tools & Skills Layer

**Location:** `src/researchclaw/agents/tools/` and `src/researchclaw/agents/skills/`

#### Built-in Tools (24 total)

Tools are Python functions registered with the agent at startup.

| Category | Tool | File | Description |
|----------|------|------|-------------|
| **Paper Discovery** | `arxiv_search` | `arxiv_search.py` | Search ArXiv with category filters, date ranges |
| | `arxiv_download` | `arxiv_search.py` | Download PDF from ArXiv by ID |
| | `arxiv_get_paper` | `arxiv_search.py` | Get detailed ArXiv paper metadata |
| | `semantic_scholar_search` | `semantic_scholar.py` | Search Semantic Scholar with year/field filters |
| | `semantic_scholar_get_paper` | `semantic_scholar.py` | Get detailed paper info by ID/DOI |
| | `semantic_scholar_citations` | `semantic_scholar.py` | Get citing papers for a given paper |
| **Document Processing** | `read_paper` | `paper_reader.py` | Extract text, tables, sections from PDF |
| **References** | `bibtex_manager` | `bibtex_manager.py` | Parse, generate, manage BibTeX entries |
| **Memory** | `memory_search` | `memory_search.py` | Semantic search over notes, history, papers |
| **Data Analysis** | `data_analysis` | `data_analysis.py` | pandas, numpy, scipy statistical analysis |
| **Browser** | `browser_control` | `browser_control.py` | Playwright-based web browsing |
| **LaTeX** | `latex_helper` | `latex_helper.py` | LaTeX syntax help and templates |
| **File I/O** | `file_io` | `file_io.py` | Read, write, edit files |
| **System** | `shell` | `shell.py` | Execute shell commands |
| **Scheduling** | `cron_jobs` | `cron_jobs.py` | Manage scheduled tasks |
| **Utility** | `get_current_time` | `get_current_time.py` | Current date/time |

#### Extensible Skills

Skills are higher-level research workflows that compose multiple tools. They can be installed from a remote hub or customized locally.

| Skill | Directory | Description |
|-------|-----------|-------------|
| `arxiv` | `skills/arxiv/` | Advanced ArXiv search with category filters, alerts |
| `paper_summarizer` | `skills/paper_summarizer/` | Multi-level summarization (abstract → detailed) |
| `literature_review` | `skills/literature_review/` | Generate structured literature reviews |
| `citation_network` | `skills/citation_network/` | Explore citation graphs, find related work |
| `experiment_tracker` | `skills/experiment_tracker/` | Log experiments, parameters, results |
| `figure_generator` | `skills/figure_generator/` | Publication-ready matplotlib figures |
| `research_notes` | `skills/research_notes/` | Structured note-taking with tagging |
| `pdf` | `skills/pdf/` | Advanced PDF processing and annotation |
| `himalaya` | `skills/himalaya/` | Research knowledge base |
| `file_reader` | `skills/file_reader/` | Multi-format file reading |
| `docx` | `skills/docx/` | Word document handling |
| `pptx` | `skills/pptx/` | PowerPoint handling |
| `xlsx` | `skills/xlsx/` | Excel spreadsheet handling |
| `browser_visible` | `skills/browser_visible/` | Visual browser interaction |

**Skill metadata compatibility:**

Skills support OpenClaw/ClawHub-style metadata via `SKILL.md`:
- `user-invocable` — can be triggered by the user directly
- `disable-model-invocation` — prevent automatic selection by the LLM
- Python skills can export via `tools`, `TOOLS`, `register()`, or `get_tools()`

---

### 3.6 Storage & Persistence Layer

All data is stored locally as JSON files under `~/.researchclaw/`. There is no external database dependency.

```
~/.researchclaw/                        # RESEARCHCLAW_WORKING_DIR
├── config.json                         # Main configuration
├── .env                                # API keys, secrets
├── chats.json                          # Chat session registry
├── jobs.json                           # Cron job definitions
├── memory/                             # Research memory state
│   └── memory_state.json               # Messages, notes, papers, summaries
├── papers/                             # Downloaded PDF cache
│   ├── 2301.07041.pdf
│   ├── 2312.15432.pdf
│   └── ...
├── references/                         # BibTeX library
│   └── library.bib
├── experiments/                        # Experiment tracking data
│   └── experiments.json
├── active_skills/                      # Currently installed skills
├── customized_skills/                  # User-modified skills
└── providers.json                      # LLM provider configurations

~/.researchclaw.secret/                 # RESEARCHCLAW_SECRET_DIR
└── (sensitive configuration)
```

See [Section 4](#4-document-storage-subsystem) for detailed storage documentation.

---

### 3.7 Scheduler & Automation Layer

**Location:** `src/researchclaw/app/crons/` and `src/researchclaw/app/automation/`

#### Cron Jobs

```
crons/
├── manager.py          # CronManager — APScheduler orchestration
├── executor.py         # Async cron execution engine
├── api.py              # Cron control APIs
├── models.py           # Job definition models
├── paper_digest.py     # Daily paper digest: search, summarize, push
├── deadline_reminder.py # Conference deadline alerts
├── heartbeat.py        # Proactive low-frequency check-ins
└── repo/               # Job persistence
```

**Paper Digest flow:**

```
APScheduler triggers paper_digest (daily at configured time)
  │
  ├─→ Search ArXiv/Semantic Scholar for tracked topics
  ├─→ Filter by date, category, citation count
  ├─→ Summarize top N papers via LLM
  ├─→ Format digest message
  └─→ Dispatch to last-active channel (or configured targets)
```

#### Automation Triggers

External systems can trigger agent actions via the REST API:

```
POST /api/automation/triggers/agent
Headers: { Authorization: Bearer <RESEARCHCLAW_AUTOMATION_TOKEN> }
Body: {
  "message": "Summarize latest papers on RLHF",
  "dispatches": [{ "channel": "telegram", "user_id": "12345" }],
  "fanout_channels": ["discord"]
}
```

Run history is persisted in `automation/trigger_store.py`.

---

## 4. Document Storage Subsystem

This section provides exhaustive documentation of how ResearchClaw stores, indexes, and retrieves research documents.

### 4.1 Paper Ingestion Pipeline

ResearchClaw supports three paper ingestion paths:

```
                    ┌─────────────────┐
                    │  Paper Sources   │
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
     ┌────────────┐  ┌─────────────┐  ┌──────────┐
     │   ArXiv    │  │  Semantic   │  │  Direct  │
     │   Search   │  │  Scholar    │  │  Upload  │
     │            │  │  API        │  │  (URL/   │
     │ arxiv pkg  │  │  httpx      │  │   file)  │
     └─────┬──────┘  └──────┬──────┘  └────┬─────┘
           │                │              │
           ▼                ▼              ▼
     ┌─────────────────────────────────────────┐
     │        Paper Metadata (PaperInfo)        │
     │  title, authors, abstract, year, venue,  │
     │  doi, arxiv_id, url, citation_count,     │
     │  pdf_url, bibtex                         │
     └──────────────────┬──────────────────────┘
                        │
              ┌─────────┼─────────┐
              ▼                   ▼
     ┌────────────────┐  ┌───────────────┐
     │  PDF Download  │  │  Memory       │
     │  → papers/     │  │  Tracking     │
     │  (cached)      │  │  (discussed   │
     └───────┬────────┘  │   papers)     │
             │           └───────────────┘
             ▼
     ┌────────────────┐
     │  PDF Reader    │
     │  (pdfplumber   │
     │   / PyPDF2)    │
     └───────┬────────┘
             │
             ▼
     ┌────────────────────────────────┐
     │  Extracted Content             │
     │  • Full text (page-by-page)    │
     │  • Tables (structured)         │
     │  • Sections (if identifiable)  │
     │  • References list             │
     │  • PDF metadata                │
     └────────────────────────────────┘
```

#### ArXiv Search (`agents/tools/arxiv_search.py`)

**Function:** `arxiv_search(query, max_results, sort_by, categories, date_from, date_to)`

- Uses the `arxiv` Python package
- Supports ArXiv query syntax (e.g., `ti:transformer AND cat:cs.CL`)
- Rate-limit handling with progressive throttling (page_size reduction + delay increase)
- Configurable via environment variables:
  - `RESEARCHCLAW_ARXIV_PAGE_SIZE` (default: 25)
  - `RESEARCHCLAW_ARXIV_DELAY_SECONDS` (default: 3.0)
  - `RESEARCHCLAW_ARXIV_NUM_RETRIES` (default: 2)
- Returns: list of `PaperInfo`-like dicts with `title`, `authors`, `abstract`, `arxiv_id`, `pdf_url`, `published`, `updated`, `categories`, `doi`, `primary_category`

**Function:** `arxiv_download(arxiv_id, output_dir)`

- Downloads PDF to `~/.researchclaw/papers/{arxiv_id}.pdf`
- Returns file path for subsequent processing

**Function:** `arxiv_get_paper(arxiv_id)`

- Retrieves full metadata for a single paper including `journal_ref` and all `links`

#### Semantic Scholar Search (`agents/tools/semantic_scholar.py`)

**Function:** `semantic_scholar_search(query, max_results, year_range, fields_of_study, min_citation_count)`

- Uses Semantic Scholar Academic Graph API via `httpx`
- Supports API key authentication via `SEMANTIC_SCHOLAR_API_KEY` for higher rate limits
- Automatic retry with exponential backoff (up to 4 attempts)
- Returns enriched metadata: `tldr` (auto-generated summary), `fields_of_study`, `citation_count`, `reference_count`, `open_access_pdf_url`

**Function:** `semantic_scholar_get_paper(paper_id)`

- Accepts: Semantic Scholar ID, DOI, ArXiv ID, or URL
- Returns: full metadata plus `citations_sample` (10 citing papers) and `references_sample` (10 referenced papers)

**Function:** `semantic_scholar_citations(paper_id, max_results)`

- Returns papers that cite a given paper, useful for citation network exploration

---

### 4.2 PDF Processing & Text Extraction

**Location:** `src/researchclaw/agents/tools/paper_reader.py`

**Function:** `read_paper(source, extract_references, max_pages, sections)`

The paper reader accepts multiple source formats:

| Source Type | Example | Resolution |
|-------------|---------|------------|
| Local file path | `/home/user/paper.pdf` | Direct read |
| Filename in papers dir | `paper.pdf` | Lookup in `~/.researchclaw/papers/` |
| ArXiv ID | `2301.07041` | Check cache → download if missing |
| URL | `https://example.com/paper.pdf` | Download via httpx → cache |

**Extraction pipeline (two backends):**

**Primary — pdfplumber (better quality):**
```python
with pdfplumber.open(filepath) as pdf:
    for page in pdf.pages[:max_pages]:
        text = page.extract_text()      # Full text with layout awareness
        tables = page.extract_tables()  # Structured table data
```

**Fallback — PyPDF2:**
```python
reader = PdfReader(filepath)
for page in reader.pages[:max_pages]:
    text = page.extract_text()          # Basic text extraction
```

**Output structure:**

```python
{
    "text": "--- Page 1 ---\n...\n\n--- Page 2 ---\n...",
    "metadata": {
        "title": "...",
        "author": "...",
        "subject": "...",
        "creator": "..."
    },
    "page_count": 12,
    "tables": [
        {"page": 3, "data": [["col1", "col2"], ["val1", "val2"]]}
    ],
    "sections": {                    # Only if sections parameter provided
        "Abstract": "...",
        "Introduction": "...",
        "Conclusion": "..."
    },
    "references": [                  # Only if extract_references=True
        "Smith et al. (2023) ...",
        "Jones & Lee (2022) ..."
    ]
}
```

**Section extraction** uses regex pattern matching against common academic paper heading formats:
- Numbered headings: `1. Introduction`, `2.1 Related Work`
- All-caps headings: `ABSTRACT`, `METHODOLOGY`
- Mixed case headings: `Conclusion`, `References`

**Reference extraction** identifies the References/Bibliography section and splits entries by numbered patterns (`[1]`, `[2]`, etc.).

---

### 4.3 Research Memory System

**Location:** `src/researchclaw/agents/memory/`

The memory system provides persistent cross-session state for the research agent.

```
memory/
├── research_memory.py   # ResearchMemory — core persistence
├── scholar_memory.py    # ScholarInMemoryMemory — extended AgentScope memory
├── memory_manager.py    # MemoryManager — high-level search & lifecycle
└── agent_md_manager.py  # Markdown-based agent memory (MEMORY.md)
```

#### ResearchMemory (`research_memory.py`)

Core class providing four storage categories:

**1. Conversation History (`_messages`)**
```python
# Each message stored with role, content, timestamp, optional session_id
{
    "role": "user",          # "user" | "assistant" | "system"
    "content": "Find papers on RLHF...",
    "timestamp": "2026-03-16T10:30:00",
    "session_id": "console:user1"
}
# Persists last 1000 messages
```

**2. Research Notes (`_notes`)**
```python
{
    "title": "Key findings on RLHF",
    "content": "PPO-based approaches show...",
    "tags": ["rlhf", "ppo", "alignment"],
    "created_at": "2026-03-16T10:35:00"
}
# Persists last 500 notes
```

**3. Discussed Papers (`_discussed_papers`)**
```python
{
    "title": "Training language models to follow instructions...",
    "authors": ["Ouyang et al."],
    "arxiv_id": "2203.02155",
    "year": 2022,
    "discussed_at": "2026-03-16T10:40:00"
}
# Persists last 100 papers
```

**4. Compact Summary (`_compact_summary`)**
- Accumulated text summary of older sessions
- Updated on `new_session()` or `compact()` calls
- Prevents context window bloat while preserving key topics

**Persistence:**

All state is serialized to `~/.researchclaw/memory/memory_state.json`:

```json
{
  "messages": [...],
  "compact_summary": "Session 1: Topics discussed: ...",
  "discussed_papers": [...],
  "session_count": 5,
  "notes": [...]
}
```

**Search (`search` method):**

Current search implementation uses **substring matching** (case-insensitive):

```python
def search(self, query, search_type="all", max_results=10):
    # Searches across conversations, notes, and papers
    # Matches: query_lower in content.lower()
    # Returns: list of dicts with content, source, timestamp
```

Supported `search_type` values:
- `"all"` — search everything
- `"conversations"` — only conversation history
- `"notes"` — only research notes
- `"papers"` — only discussed papers
- `"citations"` — (reserved for future CRAG integration)

**Memory compaction:**

```python
def compact(self):
    # If messages > MEMORY_COMPACT_KEEP_RECENT (default: 3):
    #   1. Summarize older messages into compact_summary
    #   2. Keep only recent messages verbatim
    #   3. Persist to disk
```

#### MemoryManager (`memory_manager.py`)

Higher-level wrapper providing:
- `search(query, **kwargs)` — delegates to ResearchMemory
- `add_research_note(content, tags, title)` — adds a note
- `track_paper(paper_info)` — records a discussed paper

#### Memory Search Tool (`tools/memory_search.py`)

Exposed to the agent as a callable tool:
- `create_memory_search_tool(manager)` — creates a bound async function
- Supports both async (`memory_manager.memory_search()`) and sync fallback
- Parameters: `query`, `max_results`, `min_score`, `search_type`

---

### 4.4 Reference & Citation Management

**Location:** `src/researchclaw/agents/tools/bibtex_manager.py`

The BibTeX manager provides:
- **Parse** — read `.bib` files into structured entries
- **Generate** — create BibTeX entries from paper metadata
- **Search** — find references by author, title, year, keyword
- **Export** — write combined `.bib` library

**Storage:** `~/.researchclaw/references/library.bib`

---

### 4.5 Experiment Tracking Store

**Location:** `src/researchclaw/agents/skills/experiment_tracker/`

**Schema:**
```python
ExperimentRecord:
    experiment_id: str    # Unique ID
    name: str             # Human-readable name
    parameters: dict      # Hyperparameters, configs
    metrics: dict         # Results (accuracy, loss, etc.)
    notes: str            # Free-form observations
    timestamp: str        # ISO timestamp
    tags: list[str]       # Categorization tags
```

**Storage:** `~/.researchclaw/experiments/experiments.json`

---

### 4.6 Storage Directory Layout

Complete storage hierarchy:

```
~/.researchclaw/
│
├── config.json                          # Runtime configuration
│   {
│     "language": "en",
│     "agents": { "defaults": { "heartbeat": {...} } },
│     "automation": { "token": "..." },
│     "last_dispatch": { "channel": "...", "user_id": "..." }
│   }
│
├── .env                                 # Secret environment variables
│   OPENAI_API_KEY=sk-...
│   SEMANTIC_SCHOLAR_API_KEY=...
│
├── chats.json                           # Chat session registry
│   {
│     "chats": [
│       { "id": "uuid", "name": "...", "session_id": "console:user",
│         "channel": "console", "created_at": "...", "updated_at": "..." }
│     ]
│   }
│
├── jobs.json                            # Cron job definitions
│
├── providers.json                       # LLM provider configs
│   [
│     { "name": "openai", "type": "openai", "model": "gpt-4o",
│       "base_url": "...", "api_key": "..." }
│   ]
│
├── memory/
│   └── memory_state.json                # Core memory state
│       {
│         "messages": [...],             # Last 1000 messages
│         "compact_summary": "...",      # Summarized older sessions
│         "discussed_papers": [...],     # Last 100 papers
│         "session_count": N,
│         "notes": [...]                 # Last 500 research notes
│       }
│
├── papers/                              # PDF cache
│   ├── 2301.07041.pdf
│   └── custom_paper.pdf
│
├── references/
│   └── library.bib                      # BibTeX library
│
├── experiments/
│   └── experiments.json                 # Experiment records
│
├── active_skills/                       # Installed skills
│   ├── paper_summarizer/
│   └── literature_review/
│
└── customized_skills/                   # User-modified skills
```

---

## 5. CRAG — Corrective Retrieval-Augmented Generation

### 5.1 What is CRAG?

**Corrective Retrieval-Augmented Generation (CRAG)** is an advanced RAG paradigm introduced by Yan et al. (2024) that adds a self-correcting mechanism to the standard retrieve-then-generate pipeline. Unlike naive RAG, which blindly feeds retrieved documents to the LLM, CRAG **evaluates the relevance** of each retrieved document and takes **corrective action** when retrieval quality is insufficient.

**Standard RAG vs. CRAG:**

```
Standard RAG:
  Query → Retrieve Top-K → Concatenate → Generate Answer
  (Problem: irrelevant or partially relevant documents poison the answer)

CRAG:
  Query → Retrieve Top-K → Grade Relevance → Corrective Action → Generate Answer
                                │
                    ┌───────────┼───────────┐
                    ▼           ▼           ▼
                 CORRECT    AMBIGUOUS    INCORRECT
                 (use as    (refine +    (discard +
                  context)   supplement)  web search)
```

**The three CRAG actions:**

| Retrieval Grade | Action | Description |
|----------------|--------|-------------|
| **Correct** | Use directly | At least one document is highly relevant; extract key information and pass to LLM |
| **Ambiguous** | Refine + supplement | Documents are partially relevant; decompose query, refine retrieval, optionally supplement with external search |
| **Incorrect** | Discard + search externally | No document is relevant; discard all, use web/API search as fallback, then generate |

### 5.2 Current Retrieval Capabilities

ResearchClaw **currently** has retrieval building blocks but **no unified CRAG pipeline**:

| Capability | Status | Location |
|-----------|--------|----------|
| Paper search (ArXiv) | Implemented | `tools/arxiv_search.py` |
| Paper search (Semantic Scholar) | Implemented | `tools/semantic_scholar.py` |
| PDF text extraction | Implemented | `tools/paper_reader.py` |
| Section-level extraction | Implemented | `paper_reader._extract_sections()` |
| Reference extraction | Implemented | `paper_reader._extract_references()` |
| Memory search (substring) | Implemented | `memory/research_memory.py` |
| Research notes | Implemented | `memory/research_memory.py` |
| Vector embeddings | **Not implemented** | — |
| Semantic similarity search | **Not implemented** | — |
| Relevance grading | **Not implemented** | — |
| Corrective retrieval logic | **Not implemented** | — |
| Knowledge refinement | **Not implemented** | — |

### 5.3 CRAG Pipeline Design

The following design integrates CRAG into ResearchClaw's existing architecture. This is the **target architecture** for the document retrieval system.

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CRAG Pipeline                                │
│                                                                     │
│  ┌──────────┐     ┌──────────────┐     ┌───────────────────┐       │
│  │  User    │     │  Query       │     │  Document Store   │       │
│  │  Query   │────▶│  Analyzer    │────▶│  (Vector + Full   │       │
│  │          │     │  (intent,    │     │   Text Index)     │       │
│  └──────────┘     │   entities,  │     └─────────┬─────────┘       │
│                   │   scope)     │               │                 │
│                   └──────────────┘               │                 │
│                                                  ▼                 │
│                                    ┌──────────────────────┐        │
│                                    │  Initial Retrieval   │        │
│                                    │  (Top-K documents)   │        │
│                                    └──────────┬───────────┘        │
│                                               │                    │
│                                               ▼                    │
│                                    ┌──────────────────────┐        │
│                                    │  Relevance Grader    │        │
│                                    │  (LLM-based scoring  │        │
│                                    │   per document)      │        │
│                                    └──────────┬───────────┘        │
│                                               │                    │
│                              ┌────────────────┼────────────────┐   │
│                              ▼                ▼                ▼   │
│                         ┌─────────┐    ┌───────────┐    ┌────────┐│
│                         │CORRECT  │    │ AMBIGUOUS  │    │INCORRECT││
│                         │         │    │            │    │        ││
│                         │Use docs │    │Refine      │    │Discard ││
│                         │as-is    │    │query +     │    │+ search││
│                         │         │    │re-retrieve │    │external││
│                         └────┬────┘    └─────┬──────┘    └───┬────┘│
│                              │               │               │     │
│                              └───────────────┼───────────────┘     │
│                                              ▼                     │
│                                   ┌──────────────────────┐         │
│                                   │ Knowledge Refinement │         │
│                                   │ (extract key claims, │         │
│                                   │  strip noise,        │         │
│                                   │  deduplicate)        │         │
│                                   └──────────┬───────────┘         │
│                                              ▼                     │
│                                   ┌──────────────────────┐         │
│                                   │  Answer Generation   │         │
│                                   │  (LLM with refined   │         │
│                                   │   context + sources)  │         │
│                                   └──────────────────────┘         │
└─────────────────────────────────────────────────────────────────────┘
```

### 5.4 Document Chunking Strategy

Before documents can be embedded and searched, they must be chunked into manageable pieces.

**Proposed chunking hierarchy for research articles:**

```
Level 1: Paper-level
  └─ Full paper metadata (title, authors, abstract, year, venue)

Level 2: Section-level
  ├─ Abstract
  ├─ Introduction
  ├─ Related Work
  ├─ Methodology
  ├─ Experiments / Results
  ├─ Discussion
  └─ Conclusion

Level 3: Paragraph-level (within sections)
  └─ Individual paragraphs with overlap

Level 4: Claim-level (fine-grained)
  └─ Individual claims, findings, equations, table descriptions
```

**Recommended chunking parameters:**

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Chunk size | 512 tokens | Balances context richness with embedding quality |
| Chunk overlap | 64 tokens | Preserves cross-boundary context |
| Section-aware splitting | Yes | Never split mid-section heading |
| Metadata attachment | Yes | Each chunk carries paper title, section name, page number |

**Implementation target location:** `src/researchclaw/agents/memory/chunker.py`

```python
# Target API
class DocumentChunker:
    """Chunks research papers into embeddable segments."""

    def chunk_paper(
        self,
        paper_text: str,
        metadata: PaperInfo,
        strategy: str = "section_then_paragraph",  # or "fixed_size", "semantic"
        chunk_size: int = 512,
        chunk_overlap: int = 64,
    ) -> list[DocumentChunk]:
        """Split a paper into chunks with metadata."""
        ...

@dataclass
class DocumentChunk:
    chunk_id: str              # Unique chunk identifier
    paper_id: str              # Parent paper ID (arxiv_id or DOI)
    content: str               # Chunk text
    section: str               # Section name (if identifiable)
    page_number: int           # Source page
    chunk_index: int           # Position within paper
    metadata: dict             # Paper-level metadata (title, authors, year)
    token_count: int           # Token count for this chunk
```

### 5.5 Embedding & Vector Store

ResearchClaw needs an embedding pipeline and vector store to enable semantic retrieval.

**Recommended architecture:**

```
┌────────────────────────────────────────────────────┐
│                 Embedding Pipeline                   │
│                                                      │
│  DocumentChunk.content                              │
│        │                                            │
│        ▼                                            │
│  ┌──────────────────────┐                           │
│  │  Embedding Model     │                           │
│  │  (configurable)      │                           │
│  │                      │                           │
│  │  Options:            │                           │
│  │  • sentence-transformers/all-MiniLM-L6-v2 (local)│
│  │  • BAAI/bge-small-en-v1.5 (local, better)       │
│  │  • OpenAI text-embedding-3-small (API)           │
│  │  • nomic-embed-text (Ollama, local)              │
│  └──────────┬───────────┘                           │
│             │                                       │
│             ▼                                       │
│  ┌──────────────────────┐                           │
│  │  Vector Store        │                           │
│  │  (local-first)       │                           │
│  │                      │                           │
│  │  Options:            │                           │
│  │  • ChromaDB (recommended — local, no server)     │
│  │  • LanceDB (alternative — embedded, columnar)    │
│  │  • FAISS (alternative — pure index, no metadata) │
│  └──────────────────────┘                           │
│                                                      │
└────────────────────────────────────────────────────┘
```

**Why ChromaDB is recommended:**
- Runs embedded (no external server required)
- Stores both vectors and metadata
- Supports filtering by metadata fields
- Persistent storage to disk
- Python-native API

**Implementation target location:** `src/researchclaw/agents/memory/vector_store.py`

```python
# Target API
class ResearchVectorStore:
    """Vector store for research document chunks."""

    def __init__(
        self,
        persist_dir: str,           # ~/.researchclaw/vector_store/
        embedding_model: str = "all-MiniLM-L6-v2",
        collection_name: str = "research_papers",
    ):
        ...

    def add_paper(
        self,
        paper_id: str,
        chunks: list[DocumentChunk],
    ) -> int:
        """Embed and store all chunks for a paper. Returns chunk count."""
        ...

    def search(
        self,
        query: str,
        top_k: int = 10,
        filter_metadata: dict | None = None,  # e.g., {"year": {"$gte": 2023}}
        min_score: float = 0.0,
    ) -> list[RetrievalResult]:
        """Semantic search over stored documents."""
        ...

    def delete_paper(self, paper_id: str) -> int:
        """Remove all chunks for a paper. Returns deleted count."""
        ...

    def list_papers(self) -> list[str]:
        """List all stored paper IDs."""
        ...

    def stats(self) -> dict:
        """Return store statistics (paper count, chunk count, size)."""
        ...

@dataclass
class RetrievalResult:
    chunk: DocumentChunk
    score: float               # Cosine similarity score [0, 1]
    rank: int                  # Position in results
```

### 5.6 Retrieval with Relevance Grading

The core CRAG innovation: **every retrieved document is graded for relevance** before being used.

**Implementation target location:** `src/researchclaw/agents/memory/relevance_grader.py`

```python
# Target API
class RelevanceGrader:
    """LLM-based relevance grading for retrieved documents."""

    def __init__(self, llm_config: dict):
        ...

    def grade_results(
        self,
        query: str,
        results: list[RetrievalResult],
        threshold_correct: float = 0.7,
        threshold_ambiguous: float = 0.4,
    ) -> GradingResult:
        """Grade each result and classify overall retrieval quality."""
        ...

@dataclass
class DocumentGrade:
    chunk: DocumentChunk
    relevance_score: float     # 0.0 to 1.0
    grade: str                 # "correct" | "ambiguous" | "incorrect"
    reasoning: str             # LLM explanation for the grade

@dataclass
class GradingResult:
    overall_grade: str         # "correct" | "ambiguous" | "incorrect"
    document_grades: list[DocumentGrade]
    correct_docs: list[DocumentChunk]
    ambiguous_docs: list[DocumentChunk]
    incorrect_docs: list[DocumentChunk]
```

**Grading prompt template:**

```
You are a relevance grader for academic research retrieval.

Given a research query and a retrieved document chunk, determine if the
document is relevant to answering the query.

Query: {query}

Document:
---
Paper: {chunk.metadata.title} ({chunk.metadata.year})
Section: {chunk.section}
Content: {chunk.content}
---

Grade the document as:
- "correct" (score >= 0.7): Directly answers or strongly supports answering the query
- "ambiguous" (0.4 <= score < 0.7): Partially relevant, related topic but doesn't directly answer
- "incorrect" (score < 0.4): Not relevant to the query

Respond with JSON: {"score": float, "grade": str, "reasoning": str}
```

**Grading rules:**

| Condition | Overall Grade |
|-----------|--------------|
| At least 1 document graded "correct" | CORRECT |
| No "correct" but at least 1 "ambiguous" | AMBIGUOUS |
| All documents graded "incorrect" | INCORRECT |

### 5.7 Corrective Action Engine

Based on the grading result, the CRAG pipeline takes different corrective actions.

**Implementation target location:** `src/researchclaw/agents/memory/corrective_engine.py`

```python
# Target API
class CorrectiveEngine:
    """Takes corrective action based on retrieval grading."""

    def __init__(
        self,
        vector_store: ResearchVectorStore,
        llm_config: dict,
    ):
        ...

    async def correct(
        self,
        query: str,
        grading_result: GradingResult,
    ) -> CorrectedContext:
        """Apply corrective action based on grading."""
        ...
```

**Action: CORRECT**
```
Input: query + correct_docs
  │
  ├─→ Extract key sentences from correct documents
  ├─→ Deduplicate overlapping information
  ├─→ Attach source citations (paper title, year, section)
  └─→ Return refined context
```

**Action: AMBIGUOUS**
```
Input: query + ambiguous_docs + correct_docs (if any)
  │
  ├─→ Decompose query into sub-queries
  │    "What are the latest advances in RLHF for code generation?"
  │    → sub-queries:
  │      1. "RLHF techniques for language models"
  │      2. "code generation with reinforcement learning"
  │      3. "recent advances 2024-2026 RLHF"
  │
  ├─→ Re-retrieve for each sub-query from vector store
  ├─→ Merge with existing ambiguous + correct docs
  ├─→ Re-grade merged results
  └─→ If still ambiguous → supplement with external search
      └─→ ArXiv search with refined query terms
      └─→ Semantic Scholar search with year/field filters
```

**Action: INCORRECT**
```
Input: query (all retrieved docs discarded)
  │
  ├─→ Reformulate query for external search
  ├─→ Search ArXiv API (arxiv_search)
  ├─→ Search Semantic Scholar API (semantic_scholar_search)
  ├─→ Optionally: web search via browser_control
  ├─→ Download and chunk top results
  ├─→ Add to vector store for future queries
  └─→ Return external search results as context
```

**CorrectedContext output:**

```python
@dataclass
class CorrectedContext:
    action_taken: str            # "correct" | "ambiguous_refined" | "incorrect_external"
    context_chunks: list[DocumentChunk]   # Final refined chunks
    sources: list[SourceCitation]         # Traceable citations
    confidence: float                     # Overall confidence [0, 1]
    query_decomposition: list[str] | None # Sub-queries if decomposed
    external_searches: list[dict] | None  # External API calls made
```

### 5.8 Knowledge Refinement & Answer Generation

After corrective action, the retrieved context is refined before feeding to the LLM.

**Knowledge Refinement steps:**

```
CorrectedContext.context_chunks
    │
    ├─→ 1. Decompose into atomic claims
    │      "The model achieves 95% accuracy on MMLU"
    │      "Training uses 8 A100 GPUs for 3 days"
    │
    ├─→ 2. Score claim relevance to original query
    │      Keep claims with relevance > 0.5
    │
    ├─→ 3. Deduplicate semantically similar claims
    │      Merge "achieves 95% on MMLU" and "scores 95% accuracy on MMLU"
    │
    ├─→ 4. Organize by topic/theme
    │      Group: [performance claims], [methodology claims], [limitations]
    │
    └─→ 5. Format with source attribution
         Each claim tagged with (Paper Title, Year, Section)
```

**Answer Generation prompt:**

```
You are a research assistant answering questions based on retrieved
academic literature. Use ONLY the provided context to answer.

Context (from {N} research papers):
---
{refined_context_with_citations}
---

Sources:
{numbered_source_list}

User question: {query}

Instructions:
1. Answer based strictly on the provided context
2. Cite sources using [N] notation
3. If the context is insufficient, state what is missing
4. Distinguish between established findings and claims from single papers
5. Note any contradictions between sources
```

### 5.9 CRAG Integration Points

The CRAG pipeline integrates with existing ResearchClaw components:

```
┌─────────────────────────────────────────────────────────────────┐
│                 Integration Architecture                         │
│                                                                   │
│  ScholarAgent (react_agent.py)                                   │
│  │                                                               │
│  ├─→ Tool: crag_search (NEW)                                    │
│  │   └─→ CRAGPipeline.query()                                   │
│  │       ├─→ ResearchVectorStore.search()                        │
│  │       ├─→ RelevanceGrader.grade_results()                     │
│  │       ├─→ CorrectiveEngine.correct()                          │
│  │       │   ├─→ arxiv_search() (external fallback)              │
│  │       │   ├─→ semantic_scholar_search() (external fallback)   │
│  │       │   └─→ browser_control() (web search fallback)         │
│  │       └─→ KnowledgeRefiner.refine()                           │
│  │                                                               │
│  ├─→ Tool: store_paper (NEW)                                    │
│  │   └─→ read_paper() → DocumentChunker → ResearchVectorStore   │
│  │                                                               │
│  ├─→ Tool: memory_search (ENHANCED)                             │
│  │   └─→ ResearchVectorStore.search() (semantic)                 │
│  │       + ResearchMemory.search() (keyword, notes, history)     │
│  │                                                               │
│  └─→ Hook: auto_index (NEW)                                     │
│      └─→ After arxiv_download → auto-chunk → auto-embed         │
│                                                                   │
│  Cron Jobs:                                                      │
│  ├─→ paper_digest.py (ENHANCED)                                  │
│  │   └─→ Downloaded papers auto-indexed in vector store          │
│  └─→ reindex_cron.py (NEW)                                      │
│      └─→ Periodic re-indexing of papers/ directory               │
│                                                                   │
│  API Routes:                                                     │
│  ├─→ POST /api/papers/store (NEW) — upload + index a paper      │
│  ├─→ GET  /api/papers/indexed (NEW) — list indexed papers       │
│  └─→ POST /api/papers/search-crag (NEW) — CRAG-powered search   │
└─────────────────────────────────────────────────────────────────┘
```

**Auto-indexing hook:**

When a paper is downloaded (via `arxiv_download` or URL), the CRAG system automatically:
1. Extracts text via `read_paper()`
2. Chunks the text via `DocumentChunker`
3. Embeds and stores chunks via `ResearchVectorStore`

This means every paper the user interacts with builds up the local knowledge base.

### 5.10 Implementation Roadmap

**Phase 1: Foundation (vector store + chunking)**

```
New files:
  src/researchclaw/agents/memory/chunker.py         # DocumentChunker
  src/researchclaw/agents/memory/vector_store.py     # ResearchVectorStore
  src/researchclaw/agents/memory/embedding.py        # EmbeddingProvider

Dependencies to add (pyproject.toml):
  chromadb >= 0.4.0
  sentence-transformers >= 2.0.0  (or use OpenAI embeddings)

Storage:
  ~/.researchclaw/vector_store/    # ChromaDB persistent directory

Deliverables:
  - Papers can be chunked and stored
  - Semantic search returns relevant chunks
  - memory_search tool uses vector store alongside keyword search
```

**Phase 2: Relevance grading + corrective actions**

```
New files:
  src/researchclaw/agents/memory/relevance_grader.py   # RelevanceGrader
  src/researchclaw/agents/memory/corrective_engine.py  # CorrectiveEngine
  src/researchclaw/agents/memory/crag_pipeline.py      # CRAGPipeline (orchestrator)

New tool:
  src/researchclaw/agents/tools/crag_search.py         # crag_search tool

Deliverables:
  - Retrieved documents are graded for relevance
  - Corrective actions taken for ambiguous/incorrect retrievals
  - Agent can use crag_search tool for grounded answers
```

**Phase 3: Auto-indexing + knowledge refinement**

```
New files:
  src/researchclaw/agents/memory/knowledge_refiner.py  # KnowledgeRefiner
  src/researchclaw/agents/hooks/auto_index.py          # Auto-index hook

Modified files:
  src/researchclaw/agents/tools/arxiv_search.py        # Add auto-index after download
  src/researchclaw/agents/tools/paper_reader.py        # Add auto-index trigger
  src/researchclaw/app/crons/paper_digest.py           # Index digest papers

New cron:
  src/researchclaw/app/crons/reindex.py                # Periodic re-indexing

Deliverables:
  - Every downloaded paper is automatically indexed
  - Knowledge refinement strips noise from retrieved context
  - Answer generation includes source citations
```

**Phase 4: Evidence & claim tracking (aligns with ROADMAP M4)**

```
New files:
  src/researchclaw/agents/memory/claim_store.py        # Claim-evidence binding
  src/researchclaw/agents/tools/evidence_search.py     # Evidence retrieval tool

Deliverables:
  - Claims extracted from papers are stored with evidence links
  - Each conclusion in generated text is traceable to source experiments/citations
  - Supports the claim-evidence consistency checker from ROADMAP M4
```

---

## 6. Data Models & Schemas

### Core Agent Schemas (`agents/schema.py`)

```python
class PaperInfo(TypedDict, total=False):
    """Structured paper metadata returned by search tools."""
    title: Required[str]
    authors: list[str]
    abstract: str
    year: int
    venue: str
    doi: str
    arxiv_id: str
    url: str
    citation_count: int
    pdf_url: str
    bibtex: str

class ExperimentRecord(TypedDict, total=False):
    """Record for experiment tracking."""
    experiment_id: Required[str]
    name: Required[str]
    parameters: dict
    metrics: dict
    notes: str
    timestamp: str
    tags: list[str]

class FileBlock(TypedDict, total=False):
    """Standardised block for returning files from tool results."""
    type: Required[Literal["file", "image", "audio", "video"]]
    source: Required[Base64Source | URLSource]
    filename: Optional[str]

class Base64Source(TypedDict, total=False):
    type: Required[Literal["base64"]]
    media_type: Required[str]
    data: Required[str]

class URLSource(TypedDict, total=False):
    type: Required[Literal["url"]]
    url: Required[str]
```

### Chat Session Models (`app/runner/models.py`)

```python
class ChatSpec:
    id: str              # UUID
    name: str            # Display name
    session_id: str      # channel:user_id
    user_id: str
    channel: str         # console, telegram, etc.
    created_at: datetime
    updated_at: datetime
    meta: dict           # Custom metadata

class ChatMessage:
    role: str            # user, assistant, system
    content: Any
    timestamp: float
    metadata: dict

class ChatHistory:
    messages: list[ChatMessage]
```

### CRAG Models (Proposed — `agents/memory/crag_models.py`)

```python
@dataclass
class DocumentChunk:
    chunk_id: str
    paper_id: str
    content: str
    section: str
    page_number: int
    chunk_index: int
    metadata: dict          # {title, authors, year, venue}
    token_count: int

@dataclass
class RetrievalResult:
    chunk: DocumentChunk
    score: float            # Cosine similarity [0, 1]
    rank: int

@dataclass
class DocumentGrade:
    chunk: DocumentChunk
    relevance_score: float  # 0.0 to 1.0
    grade: str              # "correct" | "ambiguous" | "incorrect"
    reasoning: str

@dataclass
class GradingResult:
    overall_grade: str
    document_grades: list[DocumentGrade]
    correct_docs: list[DocumentChunk]
    ambiguous_docs: list[DocumentChunk]
    incorrect_docs: list[DocumentChunk]

@dataclass
class SourceCitation:
    paper_title: str
    authors: list[str]
    year: int
    section: str
    page: int
    chunk_excerpt: str      # First 200 chars of the cited chunk

@dataclass
class CorrectedContext:
    action_taken: str
    context_chunks: list[DocumentChunk]
    sources: list[SourceCitation]
    confidence: float
    query_decomposition: list[str] | None
    external_searches: list[dict] | None
```

---

## 7. API Reference

### Agent Chat

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/agent/chat` | Send a message to the ScholarAgent |
| `GET` | `/api/agent/config` | Get agent runtime configuration |

### Papers

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/papers/search` | Search papers via ArXiv/Semantic Scholar |
| `GET` | `/api/papers/list` | List cached/downloaded papers |
| `POST` | `/api/papers/store` | *(CRAG)* Upload and index a paper |
| `GET` | `/api/papers/indexed` | *(CRAG)* List papers in vector store |
| `POST` | `/api/papers/search-crag` | *(CRAG)* CRAG-powered semantic search |

### Chat Management

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/console/chats` | List all chat sessions |
| `POST` | `/api/console/chats` | Create a new chat session |
| `GET` | `/api/console/chat/{id}` | Get chat history |
| `DELETE` | `/api/console/chat/{id}` | Delete a chat session |

### Automation

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/automation/triggers/agent` | Trigger agent run (token-protected) |

### Control Plane

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/control/status` | Full runtime status snapshot |
| `GET` | `/api/control/usage` | Model usage and fallback stats |
| `GET` | `/api/control/channels` | Channel health and queue status |
| `GET` | `/api/control/crons` | Scheduled jobs status |
| `POST` | `/api/control/channels/{ch}/start` | Start a channel |
| `POST` | `/api/control/channels/{ch}/stop` | Stop a channel |
| `POST` | `/api/control/bindings` | Manage route bindings |

### Configuration

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/config/workspace` | Get workspace settings |
| `POST` | `/api/config/workspace` | Update workspace settings |
| `GET` | `/api/providers/list` | List LLM providers |
| `POST` | `/api/providers/add` | Add a model provider |
| `GET` | `/api/envs/list` | List environment variables |
| `POST` | `/api/envs/set` | Set an environment variable |

### Skills

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/skills/list` | List active skills |
| `POST` | `/api/skills/install` | Install a skill from hub |
| `POST` | `/api/skills/remove` | Remove an installed skill |

### Health

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check (returns 200 if alive) |
| `GET` | `/api/version` | Version info |

---

## 8. Configuration Reference

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RESEARCHCLAW_WORKING_DIR` | `~/.researchclaw` | Base working directory |
| `RESEARCHCLAW_SECRET_DIR` | `~/.researchclaw.secret` | Secrets directory |
| `RESEARCHCLAW_HOST` | `127.0.0.1` | Server bind address |
| `RESEARCHCLAW_PORT` | `8088` | Server port |
| `RESEARCHCLAW_AUTOMATION_TOKEN` | *(none)* | Token for automation API |
| `RESEARCHCLAW_ARXIV_PAGE_SIZE` | `25` | ArXiv results per page |
| `RESEARCHCLAW_ARXIV_DELAY_SECONDS` | `3.0` | ArXiv request delay |
| `RESEARCHCLAW_ARXIV_NUM_RETRIES` | `2` | ArXiv retry count |
| `SEMANTIC_SCHOLAR_API_KEY` | *(none)* | Semantic Scholar API key |
| `OPENAI_API_KEY` | *(none)* | OpenAI API key |
| `ANTHROPIC_API_KEY` | *(none)* | Anthropic API key |

### Agent Constants (`constant.py`)

| Constant | Default | Description |
|----------|---------|-------------|
| `AGENT_NAME` | `"Scholar"` | Agent display name |
| `DEFAULT_MAX_ITERS` | `50` | Max ReAct iterations per turn |
| `DEFAULT_MAX_INPUT_TOKENS` | `128,000` | Max input context tokens |
| `MEMORY_COMPACT_KEEP_RECENT` | `3` | Messages to keep on compaction |
| `MEMORY_COMPACT_RATIO` | `0.7` | Compaction trigger ratio |

### Config File (`~/.researchclaw/config.json`)

```json
{
  "language": "en",
  "agents": {
    "defaults": {
      "heartbeat": {
        "enabled": true,
        "every": "30m",
        "target": "last",
        "active_hours": { "start": "08:00", "end": "22:00" }
      }
    }
  },
  "automation": {
    "token": "your-secret-token"
  },
  "last_dispatch": {
    "channel": "telegram",
    "user_id": "123456",
    "session_id": "telegram:123456"
  }
}
```

---

## 9. Deployment Architecture

### Single-Machine (Recommended)

```
┌──────────────────────────────────────┐
│  Host Machine                         │
│                                       │
│  ┌─────────────────────────────────┐ │
│  │  ResearchClaw Process           │ │
│  │  (FastAPI + Uvicorn)            │ │
│  │                                 │ │
│  │  Port 8088                      │ │
│  └─────────────────────────────────┘ │
│                                       │
│  ┌─────────────────────────────────┐ │
│  │  ~/.researchclaw/               │ │
│  │  (all data, config, papers)     │ │
│  └─────────────────────────────────┘ │
│                                       │
│  Optional:                            │
│  ┌─────────────────────────────────┐ │
│  │  Nginx/Caddy (HTTPS proxy)      │ │
│  │  → localhost:8088                │ │
│  └─────────────────────────────────┘ │
└──────────────────────────────────────┘
```

### Docker

```
┌──────────────────────────────────────┐
│  Docker Container                     │
│                                       │
│  ┌─────────────────────────────────┐ │
│  │  ResearchClaw                   │ │
│  │  Port 8088 (exposed)            │ │
│  └─────────────────────────────────┘ │
│                                       │
│  Volumes:                             │
│  ├─ researchclaw-working → /app/working          │
│  └─ researchclaw-secret  → /app/working.secret   │
└──────────────────────────────────────┘
```

### Production Checklist

- [ ] HTTPS via reverse proxy (Nginx/Caddy)
- [ ] `RESEARCHCLAW_AUTOMATION_TOKEN` set and rotated
- [ ] Working dir and secret dir on persistent volumes
- [ ] IP restriction for admin/control endpoints
- [ ] Monitor `/api/health` and `/api/control/status`
- [ ] Log rotation configured
- [ ] Process manager (systemd/supervisord) for auto-restart

---

## 10. Security Model

### Data Privacy

- **All data stays local** — no telemetry, no cloud sync
- **No external database** — JSON files on the local filesystem
- **User controls LLM choice** — can use local models (Ollama, llama.cpp) for complete air-gapped operation

### API Security

- **Automation API** — protected by `RESEARCHCLAW_AUTOMATION_TOKEN` (bearer token)
- **No authentication on console** by default (assumed localhost access)
- **Gateway auth** (`gateway/auth.py`) — extensible token verification

### Sensitive Data Handling

- API keys stored in `~/.researchclaw/.env` (not in `config.json`)
- Secret dir (`~/.researchclaw.secret/`) separated from working dir
- `.env` files excluded from version control

### Tool Execution Safety

- Shell tool (`shell.py`) executes arbitrary commands — use with caution in production
- Browser tool (`browser_control.py`) accesses the web — consider network restrictions
- File I/O tool (`file_io.py`) can read/write files — workspace is sandboxed to working dir by convention

---

## Appendix A: File Index

### Source Code Structure

```
src/researchclaw/
├── __init__.py
├── __version__.py
├── __main__.py
├── constant.py
├── agents/
│   ├── react_agent.py            # ScholarAgent
│   ├── model_factory.py          # LLM provider setup
│   ├── prompt.py                 # System prompt builder
│   ├── schema.py                 # PaperInfo, ExperimentRecord
│   ├── skill_compat.py           # Skill compatibility
│   ├── skills_hub.py             # Remote skill install
│   ├── skills_manager.py         # Skill lifecycle
│   ├── command_handler.py        # Chat commands
│   ├── hooks/
│   │   ├── bootstrap.py
│   │   └── memory_compaction.py
│   ├── memory/
│   │   ├── research_memory.py    # Core memory persistence
│   │   ├── scholar_memory.py     # AgentScope memory extension
│   │   ├── memory_manager.py     # High-level memory API
│   │   └── agent_md_manager.py   # Markdown memory
│   ├── tools/                    # 24 built-in tools
│   │   ├── arxiv_search.py
│   │   ├── semantic_scholar.py
│   │   ├── paper_reader.py
│   │   ├── bibtex_manager.py
│   │   ├── memory_search.py
│   │   ├── data_analysis.py
│   │   ├── browser_control.py
│   │   ├── latex_helper.py
│   │   ├── file_io.py
│   │   ├── shell.py
│   │   ├── cron_jobs.py
│   │   └── get_current_time.py
│   ├── skills/                   # 14 extensible skills
│   ├── md_files/                 # Prompt templates (en/zh)
│   └── utils/
├── app/
│   ├── _app.py                   # FastAPI app
│   ├── gateway/                  # Gateway Lite boundary
│   │   ├── runtime.py
│   │   ├── ingress.py
│   │   ├── dispatch.py
│   │   ├── health.py
│   │   ├── auth.py
│   │   └── schemas.py
│   ├── runner/                   # Agent execution
│   │   ├── runner.py
│   │   ├── manager.py
│   │   ├── multi_manager.py
│   │   ├── chat_manager.py
│   │   ├── session.py
│   │   ├── api.py
│   │   ├── models.py
│   │   └── repo/
│   ├── channels/                 # 8 channel integrations
│   ├── routers/                  # 16 API route modules
│   ├── crons/                    # Scheduled tasks
│   ├── automation/               # External triggers
│   └── mcp/                      # Model Context Protocol
├── cli/                          # CLI commands
├── config/                       # Configuration management
├── envs/                         # Environment variable store
├── providers/                    # LLM provider registry
├── local_models/                 # Local model support
├── tokenizer/                    # Token counting
└── utils/
```

---

## Appendix B: Glossary

| Term | Definition |
|------|-----------|
| **AgentScope** | Open-source multi-agent framework by ModelScope; provides ReAct agent, tool registration, and memory |
| **CRAG** | Corrective Retrieval-Augmented Generation — retrieval paradigm with relevance grading and corrective fallback |
| **Gateway Lite** | ResearchClaw's internal boundary pattern: clean gateway semantics within a single-process monolith |
| **ReAct** | Reasoning + Acting agent loop: Thought → Action → Observation → repeat |
| **ScholarAgent** | ResearchClaw's core agent, specialized for academic research tasks |
| **Skill** | Higher-level research workflow that composes multiple tools; installable from a hub |
| **Tool** | Python function registered with the agent for direct invocation during ReAct loop |
| **Vector Store** | Database for storing document embeddings and performing similarity search |
| **Chunk** | A segment of a document, sized for embedding (typically 512 tokens) |
| **Relevance Grading** | LLM-based evaluation of whether a retrieved document is relevant to the query |
| **Knowledge Refinement** | Post-retrieval processing to extract claims, deduplicate, and attach citations |

---

*Last updated: 2026-03-16*
*ResearchClaw version: see `src/researchclaw/__version__.py`*
