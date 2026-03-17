import { useState } from "react";
import type { ChangeEvent } from "react";
import { Search, FileText, Calendar, Users, ExternalLink } from "lucide-react";
import { searchArxiv } from "../api";
import { useI18n } from "../i18n";
import type { PaperItem } from "../types";
import { PageHeader, EmptyState } from "../components/ui";

export default function PapersPage() {
  useI18n();
  const [paperQuery, setPaperQuery] = useState(
    "large language model reasoning",
  );
  const [papers, setPapers] = useState<PaperItem[]>([]);
  const [paperLoading, setPaperLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const normalizedPaperQuery = paperQuery.trim();
  const showInitialEmptyState = !hasSearched && papers.length === 0;
  const showNoResultsState =
    hasSearched && papers.length === 0 && !paperLoading;

  async function onSearchPapers() {
    if (!normalizedPaperQuery) return;
    setPaperLoading(true);
    setHasSearched(true);
    try {
      const result = await searchArxiv(normalizedPaperQuery);
      setPapers(result);
    } catch (error) {
      setPapers([{ title: `Search failed: ${String(error)}` }]);
    } finally {
      setPaperLoading(false);
    }
  }

  return (
    <div className="panel">
      <PageHeader
        title="Paper Search"
        description="Search the latest papers from ArXiv and get up to speed on current research quickly."
      />

      <div className="search-bar">
        <input
          value={paperQuery}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setPaperQuery(e.target.value)
          }
          placeholder="Enter research topic keywords..."
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              void onSearchPapers();
            }
          }}
        />
        <button
          onClick={() => {
            void onSearchPapers();
          }}
          disabled={paperLoading || !normalizedPaperQuery}
        >
          <Search size={15} />
          {paperLoading ? "Searching..." : "Search ArXiv"}
        </button>
      </div>

      {showInitialEmptyState && (
        <EmptyState
          icon={<FileText size={28} />}
          title="Search Academic Papers"
          description="Enter a topic or keywords to fetch relevant papers from ArXiv."
        />
      )}

      {showNoResultsState && (
        <EmptyState
          icon={<Search size={28} />}
          title="No relevant papers found"
          description="Try searching with a different set of keywords."
        />
      )}

      <div className="card-grid animate-list">
        {papers.map((paper, idx) => (
          <div key={idx} className="paper-card">
            <h3>{paper.title || "Untitled"}</h3>
            <div className="paper-meta">
              {paper.id && (
                <span className="paper-meta-item">
                  <ExternalLink size={12} />
                  {paper.id}
                </span>
              )}
              {paper.published && (
                <span className="paper-meta-item">
                  <Calendar size={12} />
                  {paper.published}
                </span>
              )}
              {paper.authors && paper.authors.length > 0 && (
                <span className="paper-meta-item">
                  <Users size={12} />
                  {`${paper.authors.length} authors`}
                </span>
              )}
            </div>
            {paper.authors && paper.authors.length > 0 && (
              <p className="text-xs muted mt-2">
                {paper.authors.slice(0, 5).join(", ")}
                {paper.authors.length > 5 && " et al."}
              </p>
            )}
            {paper.summary && (
              <p className="paper-summary mt-2">
                {paper.summary.slice(0, 300)}
                {paper.summary.length > 300 ? "..." : ""}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
