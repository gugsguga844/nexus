'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { createNexus } from '@/lib/database';
import { useTranslation } from '@/lib/i18n';
import {
  defaultOutputLanguageForLocale,
  type OutputLanguage,
} from '@/lib/output-language';
import type { GeminiMapModelPreference } from '@/lib/gemini-models';
import { canUseExperimentalGeminiModels } from '@/lib/experimental-access';
import OutputLanguageMenu from '@/components/workspace/OutputLanguageMenu';
import ExperimentalModelMenu from '@/components/workspace/ExperimentalModelMenu';

interface UploadModalProps {
  onClose: () => void;
}

export default function UploadModal({ onClose }: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const { locale, t } = useTranslation();
  const router = useRouter();
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>(() => defaultOutputLanguageForLocale(locale));
  const [modelPreference, setModelPreference] = useState<GeminiMapModelPreference>('auto');
  const canUseExperimentalModels = canUseExperimentalGeminiModels(user?.email);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) setFile(selected);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  };

  const handleUpload = async () => {
    if (!file || !user) return;

    setUploading(true);
    setProgress(10);

    try {
      const formData = new FormData();
      formData.append('audio', file);
      formData.append('outputLanguage', outputLanguage);
      formData.append('modelPreference', modelPreference);

      setProgress(30);

      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      });

      setProgress(70);

      if (!response.ok) {
        throw new Error(t('upload.processingFailed'));
      }

      const result = await response.json();
      setProgress(90);

      const nexusId = await createNexus(user.id, {
        title: file.name,
        duration: result.duration || '00:00',
        source: file.type.includes('zoom') ? 'Zoom Audio' : 'Uploaded',
        summary: result.summary || '',
        detailedInsights: result.detailedInsights || [],
        actionItems: result.actionItems || [],
        actionItemsData: result.actionItemsData || [],
        transcript: result.transcript || '',
        reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
        status: 'completed',
      });

      setProgress(100);
      router.push(`/nexus/${nexusId}`);
    } catch (error) {
      console.error('Upload failed:', error);
      setUploading(false);
      setProgress(0);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-slate-900">{t('upload.title')}</h3>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 transition-colors">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {!uploading ? (
          <>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 rounded-xl p-12 text-center cursor-pointer hover:border-primary-workspace transition-colors"
            >
              <span className="material-symbols-outlined text-4xl text-slate-400 mb-4 block">
                cloud_upload
              </span>
              <p className="font-bold text-slate-700 mb-1">
                {file ? file.name : t('upload.dropTitle')}
              </p>
              <p className="text-sm text-slate-500">
                {file
                  ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
                  : t('upload.maxSize')}
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileSelect}
              className="hidden"
            />
            <div className="mt-6 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <OutputLanguageMenu value={outputLanguage} onChange={setOutputLanguage} />
                <ExperimentalModelMenu
                  value={modelPreference}
                  onChange={setModelPreference}
                  showExperimentalOptions={canUseExperimentalModels}
                />
              </div>
              <button
                onClick={handleUpload}
                disabled={!file}
                className="inline-flex items-center gap-2 rounded-full bg-primary-workspace px-5 py-3 text-sm font-bold text-white shadow-lg shadow-primary-workspace/20 transition-all hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t('upload.processWithAi')}
              </button>
            </div>
          </>
        ) : (
          <div className="text-center py-8">
            <div className="size-16 mx-auto mb-6 relative">
              <div className="absolute inset-0 border-4 border-slate-200 rounded-full" />
              <div
                className="absolute inset-0 border-4 border-primary-workspace rounded-full transition-all duration-500"
                style={{
                  clipPath: `polygon(50% 50%, 50% 0%, ${
                    progress > 25 ? '100% 0%' : `${50 + progress * 2}% 0%`
                  }, ${progress > 50 ? '100% 100%' : '100% 0%'}, ${
                    progress > 75 ? '0% 100%' : '100% 100%'
                  }, ${progress === 100 ? '0% 0%' : '0% 100%'}, 50% 0%)`,
                }}
              />
            </div>
            <p className="font-bold text-slate-900 text-lg">{progress}%</p>
            <p className="text-sm text-slate-500 mt-2">
              {progress < 30
                ? t('upload.uploading')
                : progress < 70
                  ? t('upload.transcribing')
                  : progress < 90
                    ? t('upload.generating')
                    : t('upload.finalizing')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
