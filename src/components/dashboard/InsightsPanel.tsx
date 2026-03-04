'use client';

import { useState } from 'react';
import type { InsightTab } from '@/types';

interface InsightsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  summary: string;
  actionItems: string[];
  transcript: string;
}

export default function InsightsPanel({
  isOpen,
  onClose,
  summary,
  actionItems,
  transcript,
}: InsightsPanelProps) {
  const [activeTab, setActiveTab] = useState<InsightTab>('summary');
  const [searchQuery, setSearchQuery] = useState('');

  const tabs: { id: InsightTab; label: string; icon: string }[] = [
    { id: 'summary', label: 'Summary', icon: 'summarize' },
    { id: 'actions', label: 'Actions', icon: 'check_box' },
    { id: 'transcript', label: 'Transcript', icon: 'graphic_eq' },
  ];

  const insights = [
    { title: 'Information Extraction', color: 'bg-primary', desc: 'No specific detailed insights available for this session.' },
  ];

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] z-30 transition-all"
          onClick={onClose}
        />
      )}

      {/* Panel */}
      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-[480px] bg-white border-l border-slate-200 flex flex-col shadow-2xl z-40 transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">analytics</span>
            <span className="font-bold text-slate-900">Meeting Insights</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer text-slate-500 transition-colors"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-2 bg-slate-50/50">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-2 pb-3 pt-3 border-b-2 font-medium text-sm transition-colors ${activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
            >
              <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6">
          {activeTab === 'summary' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Key Takeaways
                </h3>
                <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                  <p className="text-sm leading-relaxed text-slate-700">{summary || "No summary available."}</p>
                </div>
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Detailed Insights
                </h3>
                <div className="space-y-4">
                  {insights.map((insight) => (
                    <div key={insight.title} className="flex gap-3">
                      <div className="mt-1">
                        <div className={`size-2 rounded-full ${insight.color}`} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{insight.title}</h4>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">{insight.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'actions' && (
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Action Items
              </h3>
              {actionItems.length > 0 ? (
                actionItems.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-200"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 rounded border-slate-300 text-primary focus:ring-primary bg-slate-100"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-800">{item}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500 italic">No action items detected.</p>
              )}
            </div>
          )}

          {activeTab === 'transcript' && (
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Full Transcript
              </h3>
              <div className="space-y-4">
                {transcript ? (
                  transcript.split('\n\n').map((block, i) => {
                    const isHighlighted = block.includes('15% increase') || block.includes('40%');
                    return (
                      <div
                        key={i}
                        className={`${isHighlighted
                            ? 'p-3 bg-primary/5 border-l-2 border-primary rounded-r-lg'
                            : ''
                          }`}
                      >
                        <p
                          className={`text-sm leading-relaxed ${isHighlighted ? 'text-slate-900 font-medium' : 'text-slate-600'
                            } ${searchQuery && block.toLowerCase().includes(searchQuery.toLowerCase())
                              ? 'bg-yellow-100'
                              : ''
                            }`}
                        >
                          {block}
                        </p>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-sm text-slate-500 italic">No transcript available.</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Search */}
        <div className="p-4 border-t border-slate-200 bg-slate-50">
          <label className="relative block">
            <span className="sr-only">Search in transcript</span>
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <span className="material-symbols-outlined text-[18px]">search</span>
            </span>
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="placeholder:italic placeholder:text-slate-400 block w-full bg-white border border-slate-300 rounded-lg py-2 pl-9 pr-3 shadow-sm focus:outline-none focus:border-primary focus:ring-primary focus:ring-1 sm:text-sm text-slate-900"
              placeholder="Search keywords in audio..."
              type="text"
            />
          </label>
        </div>
      </aside>
    </>
  );
}
