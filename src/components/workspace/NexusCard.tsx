'use client';

import Link from 'next/link';
import type { NexusDocument } from '@/types';

interface NexusCardProps {
  nexus: NexusDocument;
  onDelete: (id: string) => void;
}

const placeholderImages = [
  'https://lh3.googleusercontent.com/aida-public/AB6AXuA4vyVuabshHBA0pjYwlREm1fK6ObabCpBqOyMfEwiohuSkvp3ckbqQ4eIDoogQh2CNaspVfhRvsbTp5is6nH2gz5NEI_EIvNgsWrkZGfDu0oONexdjcIdKSp0UVL4Dno1d2xXHEozD6K15r2mDeDqH-TuNUK7ryr1-7fZHYWCdTMQE7zUR5QiTOHFdLeigeDbtgNllbJ5IuzGYnf-wGnuymVRJgsChQJ9pmIifpW5HggTiXYFleqr5fk2PhWi5vgZI8wzs2QttG2c',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuB1YD-JkLkx8C8mDujtV4kBl_XoTY56FZxeGFMqXOrZUPV_lDR6Fo3lAXM0om4bAFJM4Qsc9baupBCCs1c0ymT4jlecRdHvUNYQsho7pzhGz-PLVAWlVaOnUmeZH4bIM5EEvyus9TCYq-N_-TM8Ers1EkLH2RQWVE2rQBDjepwRKhSxD7c5Za7CzqG6u1BZj6ol3J4qD-Yk75Q0PP3wGhl97qz-XXvGVjpDkn67KYp7wtH4LJUELwje4hazJSJAr-G4NByhh7KlnzA',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDB35iU-Z7fd9XNdtH1KFGw1gw4tVRgP-bMfrBqsHeMiRAZaUEpHvwFYIBGpq4o2fFkX8SGnfP2HQ_bNCB80yvW4t9Dp-oJJuEmXAv-amU2kbBrNoBym2GJNI1bWE3Q9fFoyUiSVUyTCSr20YQ8X2STPo838BIdTzw843IfCUd6x4ytCvJHpfsBeJBn7b02N8mZML_QMakhkDMgnPZw5zK3JpCgoD8zKlcU52NAb_zuP_lgb8RMRpPdRZTGkYl9rpegyAjeejj2AM4',
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDCeGkoaXua4xh6CF1Q_OQ4vCiLfgTOZMbOoHQ3dzsDnH1cElJTfUEaQWr1riNM-WGpGK-rlgo5-Zk1W7jCSNTE8ePOu8EXe1zeTtaB1PYYejXzEihEAMfUhzf8JDYG0UT1OGcVNN27Fa0Gr1VZbLwu2g9OSM7LrIUzN1228eimtMGNel1QmkG3TuxKSeFqp3hkhf7dkbOXoFEmNGRoqVuzfKQU2qbP7op7rQn4xbpO-lwVIHoX_bsq4YlfLj0cA7zcDy_49NWDysA',
];

export default function NexusCard({ nexus, onDelete }: NexusCardProps) {
  const imgIndex = nexus.title.length % placeholderImages.length;
  const bgImage = nexus.thumbnailUrl || placeholderImages[imgIndex];
  const dateStr = nexus.createdAt instanceof Date
    ? nexus.createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Unknown';

  return (
    <div className="group bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-primary-workspace transition-all hover:shadow-xl hover:shadow-slate-200/50">
      <div className="aspect-video relative overflow-hidden bg-slate-100">
        <div
          className="absolute inset-0 bg-cover bg-center transition-transform group-hover:scale-105"
          style={{ backgroundImage: `url('${bgImage}')` }}
        />
        <div className="absolute top-2 right-2 px-2 py-1 bg-white/90 backdrop-blur-sm text-slate-900 text-[10px] font-bold rounded uppercase tracking-wider border border-slate-200">
          {nexus.source}
        </div>
      </div>
      <div className="p-5 flex flex-col gap-3">
        <div>
          <h4 className="font-bold text-slate-900 truncate">{nexus.title}</h4>
          <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">schedule</span>
              {nexus.duration}
            </span>
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">calendar_today</span>
              {dateStr}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-3 mt-2">
          <div className="flex gap-1">
            <Link
              href={`/nexus/${nexus.id}`}
              className="p-2 text-slate-400 hover:text-primary-workspace hover:bg-primary-workspace/10 rounded-lg transition-all"
              title="View Map"
            >
              <span className="material-symbols-outlined text-[20px]">visibility</span>
            </Link>
            <button
              className="p-2 text-slate-400 hover:text-primary-workspace hover:bg-primary-workspace/10 rounded-lg transition-all"
              title="Download"
            >
              <span className="material-symbols-outlined text-[20px]">download</span>
            </button>
          </div>
          <button
            onClick={() => onDelete(nexus.id)}
            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
            title="Delete"
          >
            <span className="material-symbols-outlined text-[20px]">delete</span>
          </button>
        </div>
      </div>
    </div>
  );
}
