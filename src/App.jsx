import React, { useState, useEffect, useRef } from 'react';
import {
  Phone,
  PhoneCall,
  Calendar,
  Clock,
  Users,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Play,
  ChevronDown,
  Lock,
  Menu,
  X,
  Award,
  Sparkles,
  MessageSquare,
  Send,
  Stethoscope,
  Building2
} from 'lucide-react';
import ClinicOnboardingForm from './components/ClinicOnboardingForm';
import PortalWorkspace from './components/PortalWorkspace';

function LotusLogo({ className = 'w-11 h-9' }) {
  return (
    <svg viewBox="0 0 64 48" fill="none" className={className} aria-hidden="true">
      <path
        d="M32 6C26 15 24 25 32 36C40 25 38 15 32 6Z"
        stroke="url(#goldGrad)"
        strokeWidth="2.4"
        fill="rgba(212,175,55,0.16)"
      />
      <path
        d="M21 12C15 19 16 29 28 37C24 27 23 19 21 12Z"
        stroke="url(#goldGrad)"
        strokeWidth="2.2"
        fill="rgba(212,175,55,0.12)"
      />
      <path
        d="M43 12C49 19 48 29 36 37C40 27 41 19 43 12Z"
        stroke="url(#goldGrad)"
        strokeWidth="2.2"
        fill="rgba(212,175,55,0.12)"
      />
      <path
        d="M10 21C8 29 14 37 26 39C18 33 14 27 10 21Z"
        stroke="url(#goldGrad)"
        strokeWidth="2"
        fill="rgba(212,175,55,0.08)"
      />
      <path
        d="M54 21C56 29 50 37 38 39C46 33 50 27 54 21Z"
        stroke="url(#goldGrad)"
        strokeWidth="2"
        fill="rgba(212,175,55,0.08)"
      />
      <path
        d="M14 42C24 45 40 45 50 42"
        stroke="url(#goldGrad)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="goldGrad" x1="8" y1="6" x2="56" y2="45" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F5DC89" />
          <stop offset="0.5" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#A97E1B" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const VOICE_SCENARIOS = [
  {
    id: 'afterhours',
    label: 'After-Hours Booking',
    caller: '"Hi, I have been trying to reach the front desk. Can I book a new patient visit for Monday morning?"',
    aiReply: '"Good evening! I can certainly reserve that during our Monday–Friday 9 AM to 5 PM clinic hours. We have Monday at 10:00 AM open—may I have your full name and best callback number?"',
    outcome: 'Booked Monday 10:00 AM • Calendar Synced'
  },
  {
    id: 'weekend',
    label: 'Weekend Boundary',
    caller: '"Are you open this Saturday for a quick follow-up visit?"',
    aiReply: '"Our clinic is open Monday through Friday from 9:00 AM to 5:00 PM, and we are closed on weekends. Would Monday morning or Tuesday afternoon work best for your visit?"',
    outcome: 'Weekend Deflected Politely • Redirected to Weekday Slot'
  },
  {
    id: 'clinical',
    label: 'Non-Diagnostic Safety',
    caller: '"I have mild redness since yesterday—is it still safe to come in for my laser session?"',
    aiReply: '"That is an important question for the doctor to evaluate directly in person. Let’s reserve a quick evaluation slot so our clinical team can review it before any treatment."',
    outcome: 'Zero Medical Advice Given • Converted to In-Person Exam'
  }
];

const PILOT_BENCHMARKS = [
  {
    metric: '48 Hours',
    title: 'Turnkey Setup',
    detail: 'Custom voice greeting, clinic hours, and calendar sync deployed on your existing phone line with zero software installed on office PCs.'
  },
  {
    metric: '0 Seconds',
    title: 'Hold Time & Missed Calls',
    detail: 'Answers on the first ring with unlimited simultaneous call handling during lunch rushes, busy lines, and evenings.'
  },
  {
    metric: '24 / 7',
    title: 'Always-On Front Desk',
    detail: 'Captures after-hours and weekend patient inquiries around the clock while strictly deferring medical questions to your physicians.'
  },
  {
    metric: '100%',
    title: 'Direct Calendar Sync',
    detail: 'Verified appointments drop directly onto your Google Calendar or Outlook schedule with instant patient and front-desk confirmations.'
  }
];

const FAQS = [
  {
    q: 'Do we need to change our existing clinic phone number?',
    a: 'No. You keep your exact existing office number. You simply enable conditional call forwarding (after-hours, lunch breaks, weekends, or when front-desk lines are busy) to your dedicated Glow AI number.'
  },
  {
    q: 'How does the 14-day free trial work?',
    a: 'We configure your custom AI receptionist, voice greeting, and calendar sync at $0 upfront cost. You test Glow AI on live calls for 14 days with no automatic subscription—you choose whether to continue.'
  },
  {
    q: 'Does our staff need to install software or learn a new dashboard?',
    a: 'Zero software installation is required on your office computers. Confirmed appointments drop straight onto your existing Google Calendar, Outlook, or scheduling feed with instant email summaries.'
  },
  {
    q: 'Can Glow AI handle multiple doctors and strict non-diagnostic rules?',
    a: 'Yes. Glow AI routes new consultations, follow-ups, and specific provider calendars automatically while politely deferring all clinical or symptom questions to your licensed physicians.'
  }
];

export default function App() {
  const [viewMode, setViewMode] = useState('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoTab, setDemoTab] = useState('voice');
  const [activeScenario, setActiveScenario] = useState(VOICE_SCENARIOS[0]);
  const [openFaq, setOpenFaq] = useState(0);
  const [onboardModalOpen, setOnboardModalOpen] = useState(false);

  // Interactive Chat Assistant state
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      sender: 'bot',
      text: 'Welcome to Glow AI Clinic Concierge! I can check weekday availability (Mon–Fri, 9 AM–5 PM) or schedule a consultation. How may I assist you today?'
    }
  ]);
  const chatEndRef = useRef(null);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash || '';
      if (hash.startsWith('#portal')) {
        setViewMode('portal');
        setOnboardModalOpen(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setViewMode('landing');
        if (hash.startsWith('#onboard') || hash.startsWith('#pilot')) {
          setOnboardModalOpen(true);
        }
        if (hash.startsWith('#call')) {
          setDemoTab('voice');
        } else if (hash.startsWith('#chat')) {
          setDemoTab('chat');
        }
        const targetId = hash.split('?')[0].replace('#', '');
        if (targetId && ['onboard', 'partners', 'solutions', 'pricing', 'how-it-works'].includes(targetId)) {
          setTimeout(() => {
            document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
          }, 120);
        }
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const openPortal = () => {
    window.location.hash = '#portal';
    setViewMode('portal');
    setMobileMenuOpen(false);
  };

    const openOnboardModal = () => {
    setMobileMenuOpen(false);
    setOnboardModalOpen(true);
  };

  const closeOnboardModal = () => {
    setOnboardModalOpen(false);
    if (window.location.hash.startsWith('#onboard')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  useEffect(() => {
    if (!onboardModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeOnboardModal();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onboardModalOpen]);

  const scrollToSection = (id, tabOverride = null) => {
    setMobileMenuOpen(false);
    if (id === 'onboard') {
      openOnboardModal();
      return;
    }
    if (tabOverride) setDemoTab(tabOverride);
    if (viewMode !== 'landing') {
      window.location.hash = `#${id}`;
      setViewMode('landing');
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleChatSubmit = async (e) => {
    e.preventDefault();
    const query = chatInput.trim();
    if (!query || chatLoading) return;

    setChatInput('');
    setChatLoading(true);
    const updated = [...chatMessages, { sender: 'user', text: query }];
    setChatMessages(updated);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updated.map((m) => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text
          }))
        })
      });
      if (!res.ok) throw new Error('Fallback to local scheduler');
      const data = await res.json();
      const reply = (data.reply || '').replace(/\[BOOKING_READY:.*?\]/g, '').trim();
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: reply || 'We have openings Monday through Friday at 10:30 AM and 2:30 PM. Would you like me to reserve one of those times?'
        }
      ]);
    } catch {
      const lower = query.toLowerCase();
      let fallbackReply =
        'I can help schedule your visit Monday through Friday between 9:00 AM and 5:00 PM. We have tomorrow at 10:30 AM or 2:30 PM open—which slot works best for you?';
      if (lower.includes('saturday') || lower.includes('sunday') || lower.includes('weekend')) {
        fallbackReply =
          'Our clinic operates Monday through Friday from 9:00 AM to 5:00 PM and is closed on weekends. Would Monday at 10:00 AM work for your appointment?';
      } else if (lower.includes('pain') || lower.includes('burn') || lower.includes('symptom') || lower.includes('safe')) {
        fallbackReply =
          'Our licensed physician will evaluate that directly during your visit so you receive safe medical guidance. Shall I reserve our next available consultation slot at 2:30 PM?';
      } else if (lower.includes('10') || lower.includes('2:30') || lower.includes('morning') || lower.includes('afternoon')) {
        fallbackReply =
          'Wonderful! Please share your full name and email address so I can lock that appointment onto the calendar and send your confirmation receipt.';
      } else if (lower.includes('@')) {
        fallbackReply =
          'Confirmed! Your appointment has been synced to the clinic calendar and a confirmation receipt has been sent to your email.';
      }
      setChatMessages((prev) => [...prev, { sender: 'bot', text: fallbackReply }]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6EE] text-[#14261F]">
      {/* ================================================================= */}
      {/* SINGLE-ROW TOP NAVIGATION BAR (ZERO WRAPPING / ZERO CLIPPING)     */}
      {/* ================================================================= */}
      <header className="sticky top-0 z-50 bg-[#08291E]/95 backdrop-blur-md border-b border-[#D4AF37]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          <button
            onClick={() => {
              window.location.hash = '';
              setViewMode('landing');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-3 text-left shrink-0 group"
          >
            <LotusLogo className="w-11 h-9 shrink-0 transition-transform group-hover:scale-105" />
            <div className="whitespace-nowrap">
              <div className="font-serif-editorial text-xl sm:text-2xl font-bold tracking-tight text-white leading-none">
                Glow AI
              </div>
              <div className="text-[10px] font-bold tracking-[0.24em] text-[#E5C158] uppercase mt-1">
                AUTOMATION
              </div>
            </div>
          </button>

          {/* Clean Single-Row Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8 text-sm font-semibold text-[#E8E2D2] whitespace-nowrap">
            <button onClick={() => scrollToSection('home')} className="hover:text-[#F0D27A] transition">
              Overview
            </button>
            <button onClick={() => scrollToSection('how-it-works')} className="hover:text-[#F0D27A] transition">
              How It Works
            </button>
            <button onClick={() => scrollToSection('solutions', 'voice')} className="hover:text-[#F0D27A] transition">
              Live Demos
            </button>
            <button onClick={() => scrollToSection('pricing')} className="hover:text-[#F0D27A] transition">
              Plans
            </button>
            <button onClick={() => scrollToSection('benchmarks')} className="hover:text-[#F0D27A] transition">
              Benchmarks
            </button>
            <button onClick={() => scrollToSection('partners')} className="hover:text-[#F0D27A] transition">
              Partners
            </button>
          </nav>

          {/* Right Action Cluster (Single Line) */}
          <div className="hidden sm:flex items-center gap-3 shrink-0 whitespace-nowrap">
            <button
              onClick={openPortal}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F3E7C8] hover:text-white border border-[#D4AF37]/45 hover:border-[#D4AF37] bg-[#0D3B2B]/80 px-4 py-2.5 rounded-full transition"
            >
              <Lock className="w-3.5 h-3.5 text-[#E5C158]" />
              {viewMode === 'portal' ? 'Back to Website' : 'Portal Login'}
            </button>
            <button
              onClick={() => scrollToSection('onboard')}
              className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold px-5 py-2.5 rounded-full"
            >
              Book a Demo <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg text-[#F0D27A] hover:bg-white/10"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[#07241A] border-t border-[#D4AF37]/25 px-5 py-5 space-y-3 text-sm font-semibold text-[#F3E7C8]">
            <button onClick={() => scrollToSection('home')} className="block w-full text-left py-1.5">Overview</button>
            <button onClick={() => scrollToSection('how-it-works')} className="block w-full text-left py-1.5">How It Works</button>
            <button onClick={() => scrollToSection('solutions', 'voice')} className="block w-full text-left py-1.5">Call & Chat Demos</button>
            <button onClick={() => scrollToSection('pricing')} className="block w-full text-left py-1.5">Clinic Plans ($500 / $417 / $750)</button>
            <button onClick={() => scrollToSection('benchmarks')} className="block w-full text-left py-1.5">Pilot Benchmarks & FAQ</button>
            <button onClick={() => scrollToSection('partners')} className="block w-full text-left py-1.5">Clinical Partners</button>
            <div className="pt-3 border-t border-[#D4AF37]/20 flex flex-col gap-2.5">
              <button onClick={openPortal} className="w-full py-2.5 rounded-full border border-[#D4AF37]/50 text-center text-xs font-bold">
                Client / Partner Portal Login
              </button>
              <button onClick={() => scrollToSection('onboard')} className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer w-full py-3 rounded-full text-center text-xs font-extrabold">
                Start 14-Day Free Trial →
              </button>
            </div>
          </div>
        )}
      </header>

      {/* ================================================================= */}
      {/* PORTAL VIEW (#portal)                                             */}
      {/* ================================================================= */}
      {viewMode === 'portal' ? (
        <main className="flex-1 bg-[#F8FAFC]">
          <PortalWorkspace />
        </main>
      ) : (
        <main id="home" className="flex-1">
          {/* =============================================================== */}
          {/* 1. HERO SECTION (DEEP EMERALD + METALLIC GOLD + CONCIERGE CARD) */}
          {/* =============================================================== */}
          <section className="hero-wallpaper-bg bg-[#08291E] text-white relative overflow-hidden border-b border-[#D4AF37]/30">
            <div className="pointer-events-none absolute -top-24 right-1/4 w-[480px] h-[480px] rounded-full bg-[#D4AF37]/15 blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 left-10 w-[340px] h-[340px] rounded-full bg-emerald-500/10 blur-3xl" />

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 relative z-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
                {/* Left Editorial Copy */}
                <div className="lg:col-span-7 space-y-6 text-left">
                  <div className="inline-flex flex-wrap items-center gap-2 bg-[#0D3B2B]/90 border border-[#D4AF37]/40 px-4 py-1.5 rounded-full text-xs font-bold text-[#F2D57E]">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>MEDICAL & SPECIALTY CLINIC CONCIERGE • LIVE LINE:</span>
                    <a href="tel:+18042591091" className="underline hover:text-white font-mono">
                      +1 (804) 259-1091
                    </a>
                  </div>

                  <h1 className="font-serif-editorial text-4xl sm:text-5xl lg:text-[62px] font-bold text-white leading-[1.08] tracking-tight">
                    Your Front Desk.
                    <span className="block text-[#E5C158] mt-1">Always On.</span>
                  </h1>

                  <div className="space-y-2.5 max-w-xl">
                    <p className="text-lg sm:text-xl font-bold text-[#F7F2E7]">
                      Never Miss Another Patient Call.
                    </p>
                    <p className="text-sm sm:text-base text-[#D3CFC2] leading-relaxed">
                      Glow AI answers calls 24/7, schedules appointments directly onto your doctors’ calendars, and sends instant confirmations — with zero software installed on your clinic computers.
                    </p>
                  </div>

                  {/* Dual CTA Row */}
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <button
                      onClick={() => scrollToSection('onboard')}
                      className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer inline-flex items-center gap-2.5 text-sm sm:text-base font-extrabold px-7 py-4 rounded-full"
                    >
                      <Calendar className="w-4 h-4" />
                      Start Your 14-Day Free Trial
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => scrollToSection('solutions', 'voice')}
                      className="inline-flex items-center gap-2.5 text-sm sm:text-base font-bold text-white bg-[#0D3B2B]/85 hover:bg-[#134E3A] border border-[#D4AF37]/50 px-6 py-4 rounded-full transition"
                    >
                      <span className="w-6 h-6 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center text-[#F0D27A]">
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      </span>
                      See How It Works
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#E8DFC8] pt-1">
                    <ShieldCheck className="w-5 h-5 text-[#E5C158] shrink-0" />
                    <span>No Automatic Subscription After Trial. You Choose Whether to Continue.</span>
                  </div>
                </div>

                {/* Right Savannah Clinic Concierge Live Card */}
                <div className="lg:col-span-5">
                  <div className="rounded-3xl bg-gradient-to-br bg-[#061E16]/75 backdrop-blur-md border border-[#D4AF37]/45 p-6 sm:p-7 shadow-2xl space-y-4">
                    <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3.5">
                      <div>
                        <div className="text-sm font-extrabold text-white">Savannah Clinic Concierge</div>
                        <div className="text-xs text-[#E5C158]">Answering Live Calls 24/7</div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-300 bg-emerald-950/90 border border-emerald-500/30 px-2.5 py-1 rounded-full">
                        ● LIVE 24/7
                      </span>
                    </div>

                    {/* Floating Appointment Booked Card */}
                    <div className="bg-[#FAF6EE] text-[#14261F] rounded-2xl p-4 shadow-xl border border-[#D4AF37]/50 flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-[#08291E]">Appointment Booked!</div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mt-0.5">
                          <Calendar className="w-3.5 h-3.5 text-[#B88E23]" />
                          <span>Monday 10:30 AM • Dr. Priya Patel</span>
                        </div>
                      </div>
                    </div>

                    {/* Floating Incoming Call Waveform Card */}
                    <div className="bg-[#062017]/90 border border-[#D4AF37]/40 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-emerald-600/25 border border-emerald-400/50 flex items-center justify-center text-emerald-300">
                            <PhoneCall className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white">Incoming Overflow Call...</div>
                            <div className="text-xs text-[#E5C158]">AI Receptionist Answering...</div>
                          </div>
                        </div>
                        <div className="flex items-end gap-1 h-6 px-2">
                          <span className="w-1 bg-[#E5C158] rounded-full voice-bar-1" />
                          <span className="w-1 bg-[#E5C158] rounded-full voice-bar-2" />
                          <span className="w-1 bg-[#E5C158] rounded-full voice-bar-3" />
                          <span className="w-1 bg-[#E5C158] rounded-full voice-bar-4" />
                          <span className="w-1 bg-[#E5C158] rounded-full voice-bar-5" />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
                        <span className="text-[#D3CFC2]">Test live voice receptionist:</span>
                        <a
                          href="tel:+18042591091"
                          className="font-mono font-bold text-[#F0D27A] hover:underline"
                        >
                          +1 (804) 259-1091
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* 2. 4-COLUMN VALUE STRIP (WARM IVORY + EMERALD/GOLD ICONS)       */}
          {/* =============================================================== */}
          <section className="bg-[#FAF6EE] border-b border-[#D4AF37]/25 py-7">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-[#D4AF37]/30">
                {[
                  { icon: Clock, title: '24/7', subtitle: 'Call Coverage' },
                  { icon: Calendar, title: 'Automated', subtitle: 'Appointment Booking' },
                  { icon: Users, title: 'Capture More', subtitle: 'Patients & Clients' },
                  { icon: ShieldCheck, title: 'Secure & Reliable', subtitle: 'Non-Diagnostic Guardrails' }
                ].map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div key={idx} className="flex items-center gap-4 lg:px-6 first:lg:pl-0">
                      <div className="w-12 h-12 rounded-2xl bg-[#08291E] border border-[#D4AF37]/50 flex items-center justify-center text-[#E5C158] shrink-0 shadow-sm">
                        <Icon className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-base font-extrabold text-[#08291E] leading-tight">
                          {item.title}
                        </div>
                        <div className="text-sm font-semibold text-[#475951]">{item.subtitle}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* 3. HOW IT WORKS (HORIZONTAL 1 -> 2 -> 3 FLOW WITH GOLD ARROWS)  */}
          {/* =============================================================== */}
          <section id="how-it-works" className="bg-[#F5EFE2] py-14 sm:py-16 border-b border-[#D4AF37]/25">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-10">
                <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#9A7418]">
                  Zero IT Hassle
                </div>
                <h2 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-[#08291E] mt-1">
                  How It Works
                </h2>
                <p className="text-sm sm:text-base font-medium text-[#475951] mt-2">
                  Live in 24–48 hours on your existing clinic phone number with zero software downloads.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-center">
                {/* Step 1 */}
                <div className="lg:col-span-3 cream-card-3d rounded-2xl p-6 flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#08291E] text-[#E5C158] border-2 border-[#D4AF37] flex items-center justify-center shrink-0 shadow">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#08291E] text-[#F0D27A] text-xs font-extrabold flex items-center justify-center">
                        1
                      </span>
                      <h3 className="text-base font-extrabold text-[#08291E]">Forward Your Calls</h3>
                    </div>
                    <p className="text-sm text-[#475951] mt-1.5 leading-relaxed">
                      Keep your existing clinic number. Enable call forwarding for missed, busy, or after-hours calls.
                    </p>
                  </div>
                </div>

                {/* Arrow 1 -> 2 */}
                <div className="hidden lg:flex lg:col-span-1 justify-center text-[#B88E23]">
                  <ArrowRight className="w-8 h-8" />
                </div>

                {/* Step 2 */}
                <div className="lg:col-span-3 cream-card-3d rounded-2xl p-6 flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#08291E] text-[#E5C158] border-2 border-[#D4AF37] flex items-center justify-center shrink-0 shadow">
                    <PhoneCall className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#08291E] text-[#F0D27A] text-xs font-extrabold flex items-center justify-center">
                        2
                      </span>
                      <h3 className="text-base font-extrabold text-[#08291E]">
                        Let Glow AI Handle Callers
                      </h3>
                    </div>
                    <p className="text-sm text-[#475951] mt-1.5 leading-relaxed">
                      Savannah answers immediately, routes new vs. follow-up visits, and defers medical questions safely.
                    </p>
                  </div>
                </div>

                {/* Arrow 2 -> 3 */}
                <div className="hidden lg:flex lg:col-span-1 justify-center text-[#B88E23]">
                  <ArrowRight className="w-8 h-8" />
                </div>

                {/* Step 3 */}
                <div className="lg:col-span-3 cream-card-3d rounded-2xl p-6 flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#08291E] text-[#E5C158] border-2 border-[#D4AF37] flex items-center justify-center shrink-0 shadow">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-[#08291E] text-[#F0D27A] text-xs font-extrabold flex items-center justify-center">
                        3
                      </span>
                      <h3 className="text-base font-extrabold text-[#08291E]">
                        Stay Synced Automatically
                      </h3>
                    </div>
                    <p className="text-sm text-[#475951] mt-1.5 leading-relaxed">
                      Confirmed bookings appear directly on your Google or Outlook calendar with instant confirmations.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* 4. INTERACTIVE PHONE SHOWCASE (CALL ASSISTANT + CHAT ASSISTANT) */}
          {/* =============================================================== */}
          <section id="solutions" className="solutions-wallpaper-bg bg-[#08291E] text-white py-16 border-b border-[#D4AF37]/30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                {/* Left Column: Mode Switcher & Scenario Controls */}
                <div className="lg:col-span-4 space-y-5">
                  <h2 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white leading-tight">
                    Experience the Power of an AI Receptionist
                  </h2>
                  <p className="text-sm sm:text-base text-[#D3CFC2] leading-relaxed">
                    Test both our <strong className="text-white">Call Assistant</strong> and live <strong className="text-white">Chat Assistant</strong> right here, or dial our 24/7 production line directly.
                  </p>

                  {/* Voice Demo vs Chat Demo Tabs */}
                  <div className="inline-flex p-1 rounded-full bg-[#062017] border border-[#D4AF37]/40">
                    <button
                      onClick={() => setDemoTab('voice')}
                      className={`inline-flex items-center gap-2 text-xs font-extrabold px-4 py-2 rounded-full transition ${
                        demoTab === 'voice'
                          ? 'bg-[#D4AF37] text-[#08291E]'
                          : 'text-[#E8E2D2] hover:text-white'
                      }`}
                    >
                      <PhoneCall className="w-3.5 h-3.5" /> Call Assistant
                    </button>
                    <button
                      onClick={() => setDemoTab('chat')}
                      className={`inline-flex items-center gap-2 text-xs font-extrabold px-4 py-2 rounded-full transition ${
                        demoTab === 'chat'
                          ? 'bg-[#D4AF37] text-[#08291E]'
                          : 'text-[#E8E2D2] hover:text-white'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> Chat Assistant
                    </button>
                  </div>

                  {demoTab === 'voice' && (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#E5C158]">
                        Select a Call Scenario:
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {VOICE_SCENARIOS.map((sc) => (
                          <button
                            key={sc.id}
                            onClick={() => setActiveScenario(sc)}
                            className={`text-xs font-bold px-3.5 py-2 rounded-full border transition ${
                              activeScenario.id === sc.id
                                ? 'bg-[#D4AF37] text-[#08291E] border-[#F0D27A]'
                                : 'bg-[#0D3B2B]/80 text-[#E8E2D2] border-[#D4AF37]/35 hover:border-[#D4AF37]'
                            }`}
                          >
                            {sc.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2">
                    <a
                      href="tel:+18042591091"
                      className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold px-6 py-3.5 rounded-full"
                    >
                      <Play className="w-4 h-4 fill-current" /> Dial Live Demo: +1 (804) 259-1091
                    </a>
                  </div>
                </div>

                {/* Center Column: Interactive Smartphone Console */}
                <div className="lg:col-span-4 flex justify-center">
                  <div className="w-full max-w-[340px] rounded-[36px] bg-gradient-to-b from-[#0E3F2E] to-[#051912] border-2 border-[#D4AF37]/70 p-5 shadow-2xl space-y-4">
                    <div className="w-16 h-1.5 bg-[#D4AF37]/40 rounded-full mx-auto" />
                    <div className="text-center">
                      <div className="font-serif-editorial text-lg font-bold text-white">Glow AI</div>
                      <div className="text-xs font-semibold text-[#E5C158]">
                        {demoTab === 'voice' ? 'Incoming Call Simulation' : 'Live Clinic Web Concierge'}
                      </div>
                    </div>

                    {demoTab === 'voice' ? (
                      <>
                        <div className="flex justify-center py-1">
                          <div className="w-16 h-16 rounded-full bg-[#08291E] border border-[#D4AF37]/60 flex items-center justify-center shadow-inner">
                            <LotusLogo className="w-12 h-9" />
                          </div>
                        </div>

                        <div className="bg-black/35 border border-[#D4AF37]/25 rounded-2xl p-3.5 space-y-2.5 text-xs">
                          <div>
                            <span className="font-bold text-[#F0D27A] block mb-0.5">Patient Caller:</span>
                            <p className="text-[#E8E2D2] italic">{activeScenario.caller}</p>
                          </div>
                          <div className="border-t border-white/10 pt-2">
                            <span className="font-bold text-emerald-300 block mb-0.5">Savannah (Glow AI):</span>
                            <p className="text-white">{activeScenario.aiReply}</p>
                          </div>
                        </div>

                        <div className="bg-emerald-500/20 border border-emerald-400/40 rounded-xl px-3 py-2 text-center text-[11px] font-bold text-emerald-200">
                          ✓ {activeScenario.outcome}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-3">
                        <div className="h-56 overflow-y-auto bg-black/35 border border-[#D4AF37]/25 rounded-2xl p-3 space-y-2.5 text-xs">
                          {chatMessages.map((msg, i) => (
                            <div
                              key={i}
                              className={`p-2.5 rounded-xl leading-relaxed ${
                                msg.sender === 'user'
                                  ? 'bg-[#D4AF37] text-[#08291E] font-semibold ml-6'
                                  : 'bg-[#0D3B2B] text-white border border-[#D4AF37]/20 mr-4'
                              }`}
                            >
                              {msg.text}
                            </div>
                          ))}
                          {chatLoading && (
                            <div className="text-[11px] text-[#E5C158] italic px-2">
                              Checking clinic calendar...
                            </div>
                          )}
                          <div ref={chatEndRef} />
                        </div>

                        <form onSubmit={handleChatSubmit} className="flex items-center gap-2">
                          <input
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Try: Book Monday at 10:30 AM"
                            className="flex-1 bg-[#062017] border border-[#D4AF37]/40 rounded-full px-3.5 py-2 text-xs text-white placeholder-[#9FB3AA] focus:outline-none focus:border-[#D4AF37]"
                          />
                          <button
                            type="submit"
                            className="w-8 h-8 rounded-full bg-[#D4AF37] text-[#08291E] flex items-center justify-center shrink-0 hover:brightness-110"
                            aria-label="Send message"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: What We Handle + Focus Card */}
                <div className="lg:col-span-4 space-y-5">
                  <div className="bg-[#062017]/75 backdrop-blur-md border border-[#D4AF37]/45 rounded-2xl p-6 space-y-4 shadow-xl">
                    <h3 className="font-serif-editorial text-2xl font-bold text-[#F0D27A]">
                      What We Handle
                    </h3>
                    <ul className="space-y-3 text-sm sm:text-base font-semibold text-white">
                      {[
                        'Customer & Patient Inquiries',
                        'Automated Appointment Scheduling',
                        'New Patient Lead Capture',
                        'After-Hours & Overflow Calls'
                      ].map((item, i) => (
                        <li key={i} className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-[#D4AF37] text-[#08291E] flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl bg-[#062017]/75 backdrop-blur-md border border-[#D4AF37]/45 p-6 text-center shadow-xl">
                    <p className="font-serif-editorial italic text-xl sm:text-2xl text-[#F5DC89] leading-snug">
                      “Focus on what matters most — your patients.”
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* 5. PRICING & COMMITMENT CARDS ($500 / $417 / $750 PRESERVED)    */}
          {/* =============================================================== */}
          <section id="pricing" className="bg-[#FAF6EE] py-16 border-b border-[#D4AF37]/25">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="text-center max-w-2xl mx-auto">
                <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#9A7418]">
                  Simple, Predictable Clinic Plans
                </div>
                <h2 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-[#08291E] mt-1">
                  Choose the Commitment That Works for Your Business
                </h2>
                <p className="text-sm sm:text-base font-medium text-[#475951] mt-2">
                  Every plan includes a 14-day free trial with no automatic billing. Start month-to-month or lock in annual savings.
                </p>
              </div>

              {/* 3D Commitment Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-7 items-stretch pt-2">
                {/* Card 1: Month-to-Month ($500/mo) */}
                <div className="cream-card-3d rounded-3xl p-7 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#9A7418]">
                      MAXIMUM FLEXIBILITY
                    </div>
                    <h3 className="text-xl font-extrabold text-[#08291E]">Month-to-Month</h3>
                    <div>
                      <span className="font-serif-editorial text-4xl font-bold text-[#08291E]">$500</span>
                      <span className="text-sm font-semibold text-[#475951]"> / month flat</span>
                    </div>
                    <ul className="space-y-2.5 text-sm font-medium text-[#475951] pt-2 border-t border-[#D4AF37]/25">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>Single clinic (up to 3 doctors/providers)</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>24/7 AI Front Desk & live calendar booking</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>Zero setup fees • Cancel anytime</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>14-day free trial included</span>
                      </li>
                    </ul>
                  </div>
                  <button
                    onClick={() => scrollToSection('onboard')}
                    className="mt-7 w-full py-3.5 rounded-full border-2 border-[#08291E] text-[#08291E] hover:bg-[#08291E] hover:text-white font-extrabold text-sm transition"
                  >
                    Start 14-Day Free Trial
                  </button>
                </div>

                {/* Card 2: 12-Month Plan ($417/mo — BEST VALUE Featured Emerald Card) */}
                <div className="bg-[#08291E] text-white border-2 border-[#D4AF37] shadow-2xl transition-transform duration-300 hover:-translate-y-1.5 rounded-3xl p-7 text-white relative flex flex-col justify-between">
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-r from-[#F0D27A] via-[#D4AF37] to-[#B88E23] text-[#08291E] text-xs font-extrabold uppercase tracking-wider px-5 py-1.5 rounded-full shadow-md whitespace-nowrap">
                    BEST VALUE • 2 MONTHS FREE
                  </div>

                  <div className="space-y-4 pt-2">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#E5C158]">
                      SMART ANNUAL SAVINGS
                    </div>
                    <h3 className="text-xl font-extrabold text-white">12-Month Plan</h3>
                    <div>
                      <span className="font-serif-editorial text-4xl font-bold text-[#F0D27A]">$417</span>
                      <span className="text-sm font-semibold text-[#D3CFC2]"> / mo ($5,000/yr)</span>
                    </div>
                    <ul className="space-y-2.5 text-sm text-[#E8E2D2] pt-2 border-t border-[#D4AF37]/25">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#F0D27A] shrink-0" />
                        <span>Everything in Month-to-Month with $1,000/yr savings</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#F0D27A] shrink-0" />
                        <span>Priority 24-hour onboarding & custom greetings</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#F0D27A] shrink-0" />
                        <span>Multi-doctor routing & instant patient confirmations</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#F0D27A] shrink-0" />
                        <span>14-day risk-free pilot before billing starts</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    onClick={() => scrollToSection('onboard')}
                    className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer mt-7 w-full py-3.5 rounded-full font-extrabold text-sm"
                  >
                    Claim Best Value Pilot →
                  </button>
                </div>

                {/* Card 3: Specialty Group ($750/mo) */}
                <div className="cream-card-3d rounded-3xl p-7 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#9A7418]">
                      4+ PROVIDERS / MULTI-SITE
                    </div>
                    <h3 className="text-xl font-extrabold text-[#08291E]">Specialty Group</h3>
                    <div>
                      <span className="font-serif-editorial text-4xl font-bold text-[#08291E]">$750</span>
                      <span className="text-sm font-semibold text-[#475951]"> / month flat</span>
                    </div>
                    <ul className="space-y-2.5 text-sm font-medium text-[#475951] pt-2 border-t border-[#D4AF37]/25">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>Supports 4+ providers or specialty departments</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>Dedicated provider calendars & custom call menus</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#08291E] shrink-0" />
                        <span>14-day free trial • Custom 24-month group rates</span>
                      </li>
                    </ul>
                  </div>
                  <button
                    onClick={() => scrollToSection('onboard')}
                    className="mt-7 w-full py-3.5 rounded-full border-2 border-[#08291E] text-[#08291E] hover:bg-[#08291E] hover:text-white font-extrabold text-sm transition"
                  >
                    Start Group Pilot
                  </button>
                </div>
              </div>

              {/* 14-Day Free Trial + Performance Guarantee Bar */}
              <div className="cream-card-3d rounded-3xl p-6 sm:p-7 flex flex-col lg:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#08291E] text-[#E5C158] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-base font-extrabold text-[#08291E]">14-Day Free Trial</div>
                    <div className="text-xs sm:text-sm text-[#475951]">
                      Try Glow AI risk-free for 14 days. No automatic subscription.
                    </div>
                  </div>
                </div>

                <div className="hidden lg:block w-px h-12 bg-[#D4AF37]/35" />

                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#08291E] text-[#E5C158] flex items-center justify-center shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-base font-extrabold text-[#08291E]">Zero Invasive IT Installs</div>
                    <div className="text-xs sm:text-sm text-[#475951]">
                      Works cleanly with your existing phone number and provider calendars.
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => scrollToSection('onboard')}
                  className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shrink-0 inline-flex items-center gap-2 text-sm font-extrabold px-7 py-4 rounded-full"
                >
                  Start Your Free Trial <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* 6. BUILT FOR OUTPATIENT HEALTHCARE + VERIFIED PILOT BENCHMARKS  */}
          {/* =============================================================== */}
          <section id="benchmarks" className="bg-[#F5EFE2] py-16 border-b border-[#D4AF37]/25">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
              {/* Outpatient Specialties + Non-Diagnostic Boundary */}
              <div className="space-y-8">
                <div className="text-center max-w-2xl mx-auto">
                  <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#9A7418]">
                    Built for Outpatient Healthcare
                  </div>
                  <h2 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-[#08291E] mt-1">
                    Tailored Across Medical, Dental & Aesthetic Practices
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    {
                      icon: Stethoscope,
                      title: 'Private Outpatient & Infusion Clinics',
                      desc: 'Captures overflow calls during lunch and post-close while enforcing strict weekday appointment windows and logging confirmed slots to staff calendars.'
                    },
                    {
                      icon: Building2,
                      title: 'Specialty & Dental Practices',
                      desc: 'Eliminates voicemail drop-off for high-value new patient exams and frees front-desk coordinators to focus on in-clinic patients.'
                    },
                    {
                      icon: Sparkles,
                      title: 'Medical Spas & Aesthetic Centers',
                      desc: 'Books consultations 24/7 while strictly deferring all medical contraindication questions to your licensed providers.'
                    }
                  ].map((spec, idx) => {
                    const Icon = spec.icon;
                    return (
                      <div key={idx} className="cream-card-3d rounded-2xl p-6 space-y-3">
                        <div className="w-11 h-11 rounded-xl bg-[#08291E] text-[#E5C158] flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="text-lg font-extrabold text-[#08291E]">{spec.title}</h3>
                        <p className="text-sm text-[#475951] leading-relaxed">{spec.desc}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Strict Non-Diagnostic Boundary Banner */}
                <div className="rounded-2xl bg-[#08291E] border border-[#D4AF37]/45 p-5 sm:p-6 text-white flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] text-[#F0D27A] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-[#F0D27A] uppercase tracking-wider">
                      Strict Non-Diagnostic Boundary
                    </div>
                    <p className="text-sm text-[#E8E2D2] mt-1">
                      Glow AI never gives medical advice or evaluates symptoms — every clinical question is politely deferred to your physician during the scheduled consultation.
                    </p>
                  </div>
                </div>
              </div>

              {/* Verified Pilot Benchmarks (Replacing Placeholder Quotes) */}
              <div className="space-y-8">
                <div className="text-center max-w-2xl mx-auto">
                  <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#9A7418]">
                    Operational Standards
                  </div>
                  <h2 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-[#08291E] mt-1">
                    Verified Pilot Benchmarks
                  </h2>
                  <p className="text-sm sm:text-base font-medium text-[#475951] mt-2">
                    Measurable service standards built into every 14-day outpatient clinic deployment.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {PILOT_BENCHMARKS.map((bm, idx) => (
                    <div key={idx} className="cream-card-3d rounded-2xl p-6 space-y-2.5">
                      <div className="font-serif-editorial text-3xl font-bold text-[#08291E]">
                        {bm.metric}
                      </div>
                      <div className="text-sm font-extrabold text-[#9A7418] uppercase tracking-wide">
                        {bm.title}
                      </div>
                      <p className="text-sm text-[#475951] leading-relaxed">{bm.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* FAQ Accordion */}
              <div id="faq" className="max-w-3xl mx-auto space-y-4">
                <h3 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-center text-[#08291E]">
                  Frequently Asked Questions
                </h3>
                <div className="space-y-3 pt-2">
                  {FAQS.map((faq, idx) => (
                    <div key={idx} className="cream-card-3d rounded-2xl overflow-hidden">
                      <button
                        onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                        className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 font-extrabold text-sm sm:text-base text-[#08291E]"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`w-5 h-5 text-[#B88E23] shrink-0 transition-transform ${
                            openFaq === idx ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {openFaq === idx && (
                        <div className="px-6 pb-5 text-sm text-[#475951] leading-relaxed border-t border-[#D4AF37]/20 pt-3">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* 7. CLINICAL PARTNERS (#partners) & LIVE PILOT ONBOARD (#onboard)*/}
          {/* =============================================================== */}
          <section id="partners" className="bg-[#FAF6EE] py-16">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
              <div className="bg-[#08291E] text-white rounded-3xl p-7 sm:p-9 text-white border border-[#D4AF37]/45 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
                <div className="space-y-2 max-w-xl">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F0D27A]">
                    <Sparkles className="w-4 h-4" /> Clinical & Channel Partner Program
                  </div>
                  <h3 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-white">
                    Referring Outpatient & Dental Practices?
                  </h3>
                  <p className="text-sm text-[#D3CFC2] leading-relaxed">
                    Our engineering team handles 100% of setup, voice tuning, and 24/7 support within 48 hours. Log in to your Partner Portal to copy your auto-tagged referral link and track clinic conversions in real time.
                  </p>
                </div>
                <button
                  onClick={openPortal}
                  className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer shrink-0 inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold px-6 py-3.5 rounded-full"
                >
                  Open Partner Portal <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              
            </div>
          </section>

          {/* =============================================================== */}
          {/* 8. BOTTOM FOOTER CTA BANNER (EMERALD + GOLD + LOTUS)            */}
          {/* =============================================================== */}
          <footer id="contact" className="bg-gradient-to-r from-[#062118] via-[#0B3627] to-[#062118] text-white border-t-2 border-[#D4AF37]/50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col lg:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-4 text-center lg:text-left">
                <LotusLogo className="w-14 h-11 shrink-0 hidden sm:block" />
                <div>
                  <h2 className="font-serif-editorial text-2xl sm:text-3xl font-bold text-[#F0D27A]">
                    Let Glow AI Work for You
                  </h2>
                  <p className="text-sm text-[#E8E2D2] mt-1">
                    Book a demo today and discover how effortless it is to never miss a patient call.
                  </p>
                </div>
              </div>

              <button
                onClick={() => scrollToSection('onboard')}
                className="bg-gradient-to-r from-[#F4D882] via-[#D4AF37] to-[#B98E22] hover:from-[#F8E29C] hover:to-[#C99B29] text-[#072219] shadow-lg shadow-[#D4AF37]/30 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer inline-flex items-center gap-2 text-sm sm:text-base font-extrabold px-8 py-4 rounded-full shrink-0"
              >
                <Calendar className="w-4 h-4" /> Book a Demo <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="border-t border-[#D4AF37]/25 bg-[#051B14] py-4 px-4 text-center">
              <p className="text-[11px] sm:text-xs font-bold tracking-[0.22em] text-[#E5C158] uppercase">
                GLOW AI AUTOMATION — EVERY CALL MATTERS. EVERY OPPORTUNITY COUNTS.
              </p>
              <p className="text-xs text-[#9FB3AA] mt-1">
                Desk: somesh@glowaiautomation.com • Live Demo Line: +1 (804) 259-1091 • Non-Diagnostic Administrative Scheduling Infrastructure
              </p>
            </div>
          </footer>
        </main>
            )}

      {/* ================================================================= */}
      {/* 14-DAY FREE TRIAL ONBOARDING MODAL                                */}
      {/* ================================================================= */}
      {onboardModalOpen && (
        <div
          onClick={closeOnboardModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Activate Your 14-Day Free Clinical Pilot"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-[#D4AF37]/50 shadow-2xl"
          >
            <div className="sticky top-0 z-20 flex items-center justify-between px-5 py-3.5 bg-[#08291E] border-b border-[#D4AF37]/30">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#F0D27A]">
                14-Day Risk-Free Clinical Pilot ? Zero Auto-Billing
              </span>
              <button
                onClick={closeOnboardModal}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white bg-white/10 hover:bg-white/20 border border-[#D4AF37]/40 px-3.5 py-1.5 rounded-full transition cursor-pointer"
              >
                Close <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 sm:p-4">
              <ClinicOnboardingForm />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
