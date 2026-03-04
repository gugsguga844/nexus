'use client';

import LandingHeader from '@/components/landing/Header';
import Footer from '@/components/landing/Footer';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';

export default function LandingPage() {
  const { user } = useAuth();
  const router = useRouter();

  const handleStart = () => {
    if (user) {
      router.push('/workspace');
    } else {
      router.push('/login');
    }
  };

  return (
    <div className="bg-surface font-display text-editorial-black selection:bg-primary/20">
      <LandingHeader />

      <main>
        {/* Hero Section */}
        <section className="pt-32 pb-16 px-6 lg:px-12 max-w-[1400px] mx-auto text-center">
          <div className="mb-8 flex justify-center">
            <span className="px-3 py-1 border border-primary text-primary text-[10px] font-black uppercase tracking-[0.2em]">
              Volume 02 — The Interactive Issue
            </span>
          </div>
          <h1 className="text-6xl md:text-8xl lg:text-[9rem] font-black editorial-tracking leading-[0.85] uppercase mb-12">
            Verbal <br /> <span className="text-primary italic">Intelligence</span>
          </h1>
          <p className="max-w-2xl mx-auto font-serif text-xl md:text-2xl italic text-slate-500 mb-12">
            Explore how we synthesize raw audio into multi-dimensional knowledge maps. Hover, toggle,
            and navigate through a live session below.
          </p>
        </section>

        {/* Demo Section */}
        <section className="px-6 lg:px-12 max-w-[1500px] mx-auto mb-32" id="demo">
          <div className="border-4 border-editorial-black relative overflow-hidden bg-white shadow-2xl">
            <div className="bg-editorial-black text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <span className="text-[10px] font-black uppercase tracking-widest border border-white/30 px-2 py-1">
                  Live Demo
                </span>
                <span className="text-[11px] font-bold italic opacity-70">
                  Executive Board Meeting.mp3 — Processing Complete
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-2 bg-green-500 rounded-full animate-pulse" />
                <span className="text-[10px] font-bold uppercase tracking-widest">Interactive Mode</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[700px]">
              {/* Key Topics */}
              <div className="lg:col-span-3 border-r border-slate-200 bg-slate-50 p-6 flex flex-col">
                <h3 className="text-[11px] font-black uppercase tracking-widest mb-6 pb-2 border-b border-slate-200">
                  Key Topics
                </h3>
                <div className="space-y-3 flex-1 overflow-y-auto">
                  {[
                    { num: '01', title: 'Revenue Projections Q4', active: true },
                    { num: '02', title: 'Market Expansion: EMEA', active: false },
                    { num: '03', title: 'Logistics Optimization', active: false },
                    { num: '04', title: 'Hiring Roadmap', active: false },
                  ].map((topic) => (
                    <button
                      key={topic.num}
                      className={`w-full text-left p-4 bg-white border ${
                        topic.active ? 'border-primary shadow-sm' : 'border-slate-200 hover:border-primary'
                      } transition-all group`}
                    >
                      <span
                        className={`block text-[10px] font-black uppercase mb-1 ${
                          topic.active ? 'text-primary' : 'text-slate-400'
                        }`}
                      >
                        Topic {topic.num}
                      </span>
                      <span className="text-sm font-bold">{topic.title}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-8 pt-6 border-t border-slate-200">
                  <button className="w-full bg-editorial-black text-white py-3 text-[10px] font-black uppercase tracking-widest hover:bg-primary transition-colors">
                    Export Map (SVG)
                  </button>
                </div>
              </div>

              {/* Mind Map Canvas */}
              <div className="lg:col-span-6 relative demo-canvas flex items-center justify-center p-8 border-r border-slate-200">
                <div className="absolute inset-0 overflow-hidden opacity-40">
                  <img
                    alt="Mind Map visualization backdrop"
                    className="w-full h-full object-cover"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuCPlnP2Z3onqzCOR2kY7mTk-Eq-0buSMFJoc_Ee5KtepatOgpzpbDhtVm2aoH9E3CxUgF6iBJDsdFKtCiiE_T9cwCX8deHGI1DX8s06_fL2V0hKXaGrR9q2hh3dWtiQjs1LAwRLsyz97WAL3TM3b9ECJfHQjMcqk4YCIwvTUdGhpHt2odZkT_pHWRycf6RG5bMsPOZ2ztK61Ot8vgvWeCiuCjNyCbM0edYDSOs-NIiHL2cvnsrdUHGfV2JOfGaNIsxzmy8JnqbQDOs"
                  />
                </div>
                <div className="relative z-10 w-full h-full">
                  <div className="absolute top-[40%] left-[50%] -translate-x-1/2 -translate-y-1/2">
                    <div className="size-32 rounded-full border-2 border-primary bg-white flex flex-col items-center justify-center text-center p-4 shadow-xl">
                      <span className="text-[8px] font-black uppercase text-primary">Core Node</span>
                      <span className="text-xs font-black uppercase mt-1 leading-tight">
                        Quarterly Strategy
                      </span>
                    </div>
                    <div className="absolute top-1/2 left-full w-24 h-[1px] bg-primary" />
                    <div className="absolute top-1/2 right-full w-24 h-[1px] bg-primary" />
                    <div className="absolute bottom-full left-1/2 w-[1px] h-24 bg-primary" />
                  </div>
                  <div className="absolute top-[20%] left-[20%] p-3 bg-white border border-slate-300 shadow-md">
                    <span className="text-[9px] font-bold text-slate-500 uppercase">Risk Assessment</span>
                  </div>
                  <div className="absolute bottom-[25%] right-[15%] p-3 bg-white border border-slate-300 shadow-md">
                    <span className="text-[9px] font-bold text-slate-500 uppercase">Budget Allocation</span>
                  </div>
                </div>
                <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between">
                  <div className="flex gap-2">
                    <button className="size-10 bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50">
                      <span className="material-symbols-outlined text-lg">add</span>
                    </button>
                    <button className="size-10 bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50">
                      <span className="material-symbols-outlined text-lg">remove</span>
                    </button>
                    <button className="size-10 bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50">
                      <span className="material-symbols-outlined text-lg">center_focus_strong</span>
                    </button>
                  </div>
                  <div className="bg-white/80 border border-slate-200 px-4 py-2 rounded-full backdrop-blur-md">
                    <span className="text-[10px] font-bold uppercase tracking-tighter">
                      Use scroll to zoom · Click to expand nodes
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Transcript */}
              <div className="lg:col-span-3 bg-white p-6 flex flex-col">
                <h3 className="text-[11px] font-black uppercase tracking-widest mb-6 pb-2 border-b border-slate-200">
                  Live Transcript
                </h3>
                <div className="space-y-6 flex-1 overflow-y-auto pr-2 custom-scrollbar">
                  <div className="opacity-40">
                    <span className="text-[9px] font-black text-primary">02:14</span>
                    <p className="text-[13px] leading-relaxed text-slate-600 mt-1">
                      Speaker 1: &ldquo;We need to look at the regional breakdown for the upcoming fiscal
                      cycle...&rdquo;
                    </p>
                  </div>
                  <div className="p-4 bg-primary/5 border-l-2 border-primary">
                    <span className="text-[9px] font-black text-primary">02:45</span>
                    <p className="text-[13px] leading-relaxed text-slate-900 font-bold mt-1">
                      Speaker 2: &ldquo;Exactly. The EMEA market is showing a 15% increase in lead
                      generation since August.&rdquo;
                    </p>
                    <div className="mt-2 flex gap-1">
                      <span className="px-2 py-0.5 bg-primary text-white text-[8px] font-black uppercase">
                        Mapped
                      </span>
                      <span className="px-2 py-0.5 bg-slate-200 text-slate-600 text-[8px] font-black uppercase">
                        Action Item
                      </span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[9px] font-black text-primary">03:12</span>
                    <p className="text-[13px] leading-relaxed text-slate-600 mt-1">
                      Speaker 1: &ldquo;Let&rsquo;s pivot to the logistics optimization plan then.&rdquo;
                    </p>
                  </div>
                  <div>
                    <span className="text-[9px] font-black text-primary">03:45</span>
                    <p className="text-[13px] leading-relaxed text-slate-600 mt-1">
                      Speaker 3: &ldquo;Our current supply chain nodes are operating at 85%
                      capacity...&rdquo;
                    </p>
                  </div>
                </div>
                <div className="mt-6">
                  <div className="h-1 w-full bg-slate-100 relative">
                    <div className="absolute top-0 left-0 h-full w-[45%] bg-primary" />
                  </div>
                  <div className="flex justify-between mt-2">
                    <span className="text-[9px] font-black uppercase text-slate-400">02:45 / 08:20</span>
                    <div className="flex gap-2">
                      <span className="material-symbols-outlined text-sm cursor-pointer">play_arrow</span>
                      <span className="material-symbols-outlined text-sm cursor-pointer">volume_up</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section className="py-32 border-t border-slate-200" id="features">
          <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-24">
              <div className="lg:col-span-4">
                <h2 className="text-4xl font-black uppercase editorial-tracking leading-tight mb-8">
                  Refined <br />
                  Extraction
                </h2>
                <p className="font-serif text-2xl text-slate-800 drop-cap leading-relaxed mb-12">
                  NexusMap doesn&rsquo;t just transcribe; it interprets. Our engine analyzes the tonal peaks,
                  the frequency of themes, and the hierarchical logic of natural speech.
                </p>
                <div className="space-y-12">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary block mb-4">
                      01 / Semantic Nodes
                    </span>
                    <p className="text-sm text-slate-500 leading-relaxed italic">
                      The AI extracts core concepts and clusters them based on relational relevance rather
                      than simple chronology.
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary block mb-4">
                      02 / Dynamic Hierarchy
                    </span>
                    <p className="text-sm text-slate-500 leading-relaxed italic">
                      Watch your conversation build its own tree. Supporting details naturally branch off
                      from executive directives.
                    </p>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-12">
                <div className="aspect-square bg-slate-100 magazine-border relative group overflow-hidden">
                  <img
                    alt="Visualizing complexity"
                    className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuCQwDiJbpUfuqz5ojIJmqyYGgCRQdjZuK8LC69YA9Ty-hFiWlO4GrPRtOsljXXJBY226G03T_cLlfsZMvPyxyBK6kwUBhZZv3e3s-_rhJu06JOFAC69rL7Gs2EXxHm6ZIOWsbecfVLzRaYWvY17-0Q3kC--gdhnQUycIFV140tw20Z3V7dSHOfDETKwa2_MCvKaKBfS-CSkpe-OOU9xHJNdIjCljn14XlKOKiuRDWic8zDiGKEYL9qoGQWvtqvVsKypzY7Evaq1LFg"
                  />
                  <div className="absolute inset-0 bg-editorial-black/20 group-hover:bg-transparent transition-all" />
                  <div className="absolute bottom-8 left-8 text-white">
                    <span className="text-[10px] font-bold uppercase tracking-widest block mb-1">
                      Observation A
                    </span>
                    <h4 className="text-xl font-black italic">Structural Clarity</h4>
                  </div>
                </div>
                <div className="aspect-square bg-slate-100 magazine-border relative group overflow-hidden mt-12 lg:mt-24">
                  <img
                    alt="Abstract synthesis"
                    className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuDvPZ66OUkHBMBI7hCd9JGAIHw8bOWscqmZGrZEzEhjmJPCDoyUz2cwxs5FfwfHLwT8SFnwoSLN9QsSnrdiAZ9eV4GK0I68Xumx_vZXg9bEPjHnFcHpVlI3jUDUs3-PPurOp7bnEzWG_px3XcHxCbOMIKOZYBtGUP-WFIyFgs-SRlXFplWe8RPH5tW3ZUERqNx963tKE-smVlbOYcQtL3zn4D73OT_6lqeMLDwpf4W0i7BYqn8GTkfBpYFhdNySXSTSmU7rJTTPS9A"
                  />
                  <div className="absolute inset-0 bg-editorial-black/20 group-hover:bg-transparent transition-all" />
                  <div className="absolute bottom-8 left-8 text-white">
                    <span className="text-[10px] font-bold uppercase tracking-widest block mb-1">
                      Observation B
                    </span>
                    <h4 className="text-xl font-black italic">Acoustic Logic</h4>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section className="py-32 bg-editorial-black text-white" id="pricing">
          <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
            <div className="flex flex-col lg:flex-row gap-20">
              <div className="lg:w-1/2">
                <h2 className="text-6xl md:text-8xl font-black uppercase editorial-tracking leading-none mb-10">
                  Own Your <br />
                  <span className="text-primary italic">Synthesis.</span>
                </h2>
                <p className="text-xl text-slate-400 font-serif mb-12 max-w-lg italic">
                  The ultimate tool for researchers, executives, and visionaries. Secure, precise, and
                  infinitely insightful.
                </p>
                <button
                  onClick={handleStart}
                  className="bg-primary text-white px-12 py-6 text-sm font-black uppercase tracking-widest hover:bg-white hover:text-editorial-black transition-all"
                >
                  Get Started Now
                </button>
              </div>
              <div className="lg:w-1/2 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-white/20 p-10 flex flex-col justify-between hover:border-primary transition-colors">
                  <div>
                    <span className="text-primary text-[10px] font-black uppercase tracking-widest">
                      Standard Issue
                    </span>
                    <div className="mt-6 flex items-baseline gap-2">
                      <span className="text-5xl font-black">$4.90</span>
                      <span className="text-xs uppercase font-bold text-slate-500 tracking-widest">
                        / mapping
                      </span>
                    </div>
                    <ul className="mt-12 space-y-6 text-[10px] font-bold uppercase tracking-widest text-slate-300">
                      <li className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                        Instant Mind Map
                      </li>
                      <li className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                        Full Transcript
                      </li>
                      <li className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                        3 Export Formats
                      </li>
                    </ul>
                  </div>
                </div>
                <div className="border border-white/20 p-10 flex flex-col justify-between bg-white/5">
                  <div>
                    <span className="text-slate-500 text-[10px] font-black uppercase tracking-widest">
                      Corporate Edition
                    </span>
                    <div className="mt-6">
                      <span className="text-4xl font-black">Enterprise</span>
                    </div>
                    <p className="mt-10 text-sm text-slate-400 font-serif italic leading-relaxed">
                      Custom API integration, white-label exports, and enterprise-grade security for global
                      teams.
                    </p>
                  </div>
                  <button className="mt-12 w-full border border-white text-white py-4 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-white hover:text-editorial-black transition-all">
                    Contact Sales
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
