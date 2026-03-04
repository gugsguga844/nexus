export default function Footer() {
  return (
    <footer className="bg-surface border-t border-slate-200 py-24">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
        <div className="flex flex-col md:flex-row justify-between items-start gap-16 border-b border-slate-200 pb-16">
          <div className="max-w-xs">
            <div className="flex items-center gap-2 mb-6">
              <div className="size-6 bg-primary flex items-center justify-center text-white">
                <span className="material-symbols-outlined text-sm">account_tree</span>
              </div>
              <span className="text-lg font-black tracking-tighter uppercase italic">NexusMap</span>
            </div>
            <p className="text-sm text-slate-500 font-serif italic leading-relaxed">
              Elevating conversation to architecture. Editorial AI for the next era of intellectual labor.
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-16">
            <div className="space-y-6">
              <h5 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">Sections</h5>
              <ul className="space-y-4 text-xs font-bold uppercase tracking-widest">
                <li><a className="hover:text-primary transition-colors" href="#">The Engine</a></li>
                <li><a className="hover:text-primary transition-colors" href="#">Gallery</a></li>
                <li><a className="hover:text-primary transition-colors" href="#">Journal</a></li>
              </ul>
            </div>
            <div className="space-y-6">
              <h5 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">Legal</h5>
              <ul className="space-y-4 text-xs font-bold uppercase tracking-widest">
                <li><a className="hover:text-primary transition-colors" href="#">Terms</a></li>
                <li><a className="hover:text-primary transition-colors" href="#">Privacy</a></li>
              </ul>
            </div>
            <div className="space-y-6">
              <h5 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">Network</h5>
              <div className="flex gap-4">
                <a className="size-10 border border-slate-200 flex items-center justify-center hover:border-editorial-black hover:text-primary transition-all" href="#">
                  <span className="material-symbols-outlined text-lg">alternate_email</span>
                </a>
                <a className="size-10 border border-slate-200 flex items-center justify-center hover:border-editorial-black hover:text-primary transition-all" href="#">
                  <span className="material-symbols-outlined text-lg">public</span>
                </a>
              </div>
            </div>
          </div>
        </div>
        <div className="pt-12 flex flex-col md:flex-row justify-between items-center gap-6">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">&copy; 2025 NexusMap Editorial Intelligence</p>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 italic underline decoration-primary">Design for Deep Thinking</p>
        </div>
      </div>
    </footer>
  );
}
