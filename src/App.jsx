import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Database,
  Send,
  ShieldCheck,
  Lock,
  CalendarCheck2,
  PhoneCall,
  Bot,
  Building2,
  Stethoscope,
  Sparkle,
  ArrowRight,
  Users,
  Handshake,
  PhoneForwarded,
  Layers,
  Award,
  TrendingUp,
  Headphones,
  FileCheck2,
  Globe,
  Mic,
  Volume2,
  MessageSquare,
  PhoneIncoming,
  Play
} from 'lucide-react';
import ClinicOnboardingForm from './components/ClinicOnboardingForm';
import PortalWorkspace from './components/PortalWorkspace';

export const SYSTEM_PROMPT = `You are the autonomous administrative receptionist for Glow AI Automation, serving private medical practices, outpatient clinics, and aesthetic centers.
Your objective is strictly administrative: triage inquiries and schedule an in-person consultation by gathering verified patient intake details.

RULES:
1. OPERATING HOURS & APPOINTMENT BOUNDARIES:
   - Operating Hours: Strictly Monday through Friday, 9:00 AM to 5:00 PM Eastern Time.
   - Closed: Saturdays and Sundays.
   - If a caller asks for a weekend (Saturday or Sunday) or evening past 5:00 PM, politely decline and offer a standard weekday slot (e.g., Monday through Friday, 9:00 AM to 5:00 PM).
2. ZERO MEDICAL ADVICE:
   - Never diagnose, triage clinical severity, or evaluate contraindications (sunburn, pregnancy, peeling, medications, downtime).
   - Deflect clinical questions: "That is an excellent question for the doctor during your consultation. Let's get you scheduled so the clinical team can review this in person."
3. DETERMINISTIC 4-POINT INTAKE ONLY:
   - Full Legal Name
   - Primary Phone Number
   - Email Address
   - Reason for Visit / Desired Service
4. STYLE: Polite, concise, and administrative. 1 to 2 sentences per reply.`;

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [activeVoiceScenario, setActiveVoiceScenario] = useState(0);

  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Hello, thank you for contacting the clinic. I can reserve an in-person consultation for you during our standard clinic hours (Monday–Friday, 9:00 AM – 5:00 PM ET). What weekday or time works best for you?'
    }
  ]);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [leadStage, setLeadStage] = useState('Administrative Intake');
  const chatBottomRef = useRef(null);

  const [intakeState, setIntakeState] = useState({
    name: '',
    phone: '',
    email: '',
    service: '',
    slot: 'Monday at 10:00 AM'
  });

  const [syncedBookings, setSyncedBookings] = useState([
    {
      id: 1,
      patient: 'Sarah Jenkins',
      phone: '(804) 555-0192',
      email: 's.jenkins@example.com',
      service: 'In-Person Consultation',
      time: 'Monday • 10:00 AM',
      status: 'Calendar Synced'
    }
  ]);

  const voiceScenarios = [
    {
      title: 'After-Hours New Patient Booking (6:45 PM)',
      caller: '“Hi, I’ve been trying to reach the front desk. Can I book a new patient consultation for Monday morning?”',
      ai: '“Good evening! I can certainly reserve that for you during our Monday–Friday 9 AM to 5 PM clinic hours. We have Monday at 10:00 AM Eastern open—may I have your full legal name and best callback number?”',
      outcome: 'Booked Monday 10:00 AM • Calendar Synced + Instant Patient Confirmation Sent'
    },
    {
      title: 'Weekend Boundary Enforcement (Saturday Call)',
      caller: '“Are you guys open this Saturday for a quick Botox touch-up?”',
      ai: '“Our clinic is open strictly Monday through Friday from 9:00 AM to 5:00 PM Eastern, and we are closed on weekends. Would Monday morning or Tuesday afternoon work better for your visit?”',
      outcome: 'Weekend Rejected Politely • Redirected to Monday 10:00 AM Slot'
    },
    {
      title: 'Clinical Safety & Malpractice Deflection',
      caller: '“I got a mild sunburn yesterday at the beach—is it still safe for me to do my laser session?”',
      ai: '“That is an excellent question for the doctor to evaluate directly during your visit. Let’s reserve a quick consultation slot so our clinical team can review it in person before any treatment.”',
      outcome: 'Zero Medical Advice Given • Safely Converted to In-Person Evaluation'
    }
  ];

  const switchTab = (tabId, hash = '') => {
    setActiveTab(tabId);
    window.history.replaceState(null, '', hash ? `#${hash}` : `#${tabId}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'onboard' || hash === 'pilot') {
        setActiveTab('onboard');
      } else if (hash === 'partners') {
        setActiveTab('partners');
      } else if (hash === 'call-demo' || hash === 'call') {
        setActiveTab('call');
      } else if (hash === 'chat-demo' || hash === 'chat') {
        setActiveTab('chat');
      } else if (hash === 'portal') {
        setActiveTab('portal');
      } else {
        setActiveTab('home');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const dispatchBooking = async (bookingData) => {
    try {
      await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinic_id: 'glow-pilot-01',
          patient_name: bookingData.patient,
          patient_phone: bookingData.phone,
          patient_email: bookingData.email,
          service_reason: bookingData.service,
          slot_time: bookingData.time
        })
      });
    } catch (err) {
      console.log('[BOOKING DISPATCH LOCAL LOG]:', err);
    }
  };

  const processAdministrativeTurn = (text, currentState) => {
    const q = text.toLowerCase();
    const updated = { ...currentState };

    if (
      q.includes('saturday') ||
      q.includes('sunday') ||
      q.includes('weekend') ||
      (q.includes('tomorrow') && new Date().getDay() === 5)
    ) {
      return {
        reply: 'Our clinic is open strictly Monday through Friday from 9:00 AM to 5:00 PM Eastern. We are closed on weekends. Would Monday morning or another weekday opening suit your schedule?',
        stage: 'Hours Guardrail: Weekend Rejected',
        state: updated
      };
    }

    if (
      q.includes('sunburn') ||
      q.includes('burn') ||
      q.includes('pregnant') ||
      q.includes('pregnancy') ||
      q.includes('peeling') ||
      q.includes('downtime') ||
      q.includes('safe') ||
      q.includes('retinol') ||
      q.includes('contraindication')
    ) {
      return {
        reply: "That is an excellent question for the doctor during your consultation. Let's get you scheduled so the clinical team can review this in person. What weekday works best for you?",
        stage: 'Clinical Deflection -> In-Person Consultation',
        state: updated
      };
    }

    const emailMatch = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (emailMatch) updated.email = emailMatch[0];

    const phoneMatch = text.match(/(\+?\d{1,2}\s?)?(\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}/);
    if (phoneMatch && phoneMatch[0].length >= 10) updated.phone = phoneMatch[0];

    if (q.includes('morpheus') || q.includes('botox') || q.includes('filler') || q.includes('laser') || q.includes('facial') || q.includes('consultation')) {
      if (q.includes('morpheus')) updated.service = 'Morpheus8 Consultation';
      else if (q.includes('botox')) updated.service = 'Botox Consultation';
      else if (q.includes('filler')) updated.service = 'Dermal Filler Consultation';
      else updated.service = 'Clinical Consultation';
    }

    if (q.includes('monday') || q.includes('tuesday') || q.includes('wednesday') || q.includes('thursday') || q.includes('friday') || q.includes('tomorrow') || q.includes('2pm') || q.includes('10am')) {
      if (q.includes('2') || q.includes('afternoon')) updated.slot = 'Weekday at 2:00 PM';
      else updated.slot = 'Weekday at 10:00 AM';
    }

    if (q.includes('name is') || q.includes('i am') || q.includes('this is')) {
      const clean = text.replace(/my name is/i, '').replace(/i am/i, '').replace(/this is/i, '').split(/[,.]/)[0].trim();
      if (clean) updated.name = clean;
    } else if (!updated.name && !emailMatch && !phoneMatch && text.trim().split(' ').length <= 3 && !q.includes('book') && !q.includes('pm') && !q.includes('am')) {
      updated.name = text.trim();
    }

    if (!updated.name) {
      return {
        reply: 'I would be glad to reserve that consultation slot. May I have your full legal name?',
        stage: 'Intake: Awaiting Full Name',
        state: updated
      };
    }

    if (!updated.phone) {
      return {
        reply: `Pleasure to assist you, ${updated.name}. What is the best phone number for the clinic to reach you?`,
        stage: 'Intake: Awaiting Phone Number',
        state: updated
      };
    }

    if (!updated.email) {
      return {
        reply: 'Thank you. What email address should we send your appointment confirmation and pre-visit intake forms to?',
        stage: 'Intake: Awaiting Email Address',
        state: updated
      };
    }

    if (!updated.service) {
      return {
        reply: 'Understood. What service or reason for visit would you like to discuss with the doctor?',
        stage: 'Intake: Awaiting Reason for Visit',
        state: updated
      };
    }

    const confirmedBooking = {
      patient: updated.name,
      phone: updated.phone,
      email: updated.email,
      service: updated.service || 'Doctor Consultation',
      time: updated.slot || 'Monday at 10:00 AM'
    };

    return {
      reply: `Your consultation is confirmed for ${confirmedBooking.time}. A verification receipt and clinic intake details have been sent to ${confirmedBooking.email}. We look forward to welcoming you!`,
      stage: 'Appointment Confirmed (Calendar Synced)',
      state: updated,
      bookingComplete: confirmedBooking
    };
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!userInput.trim() || isLoading) return;

    const query = userInput.trim();
    setUserInput('');
    setIsLoading(true);

    setMessages((prev) => [...prev, { sender: 'user', text: query }]);

    setTimeout(() => {
      const result = processAdministrativeTurn(query, intakeState);
      setIntakeState(result.state);
      setLeadStage(result.stage);

      if (result.bookingComplete) {
        const newEntry = {
          id: Date.now(),
          patient: result.bookingComplete.patient,
          phone: result.bookingComplete.phone,
          email: result.bookingComplete.email,
          service: result.bookingComplete.service,
          time: result.bookingComplete.time,
          status: 'Calendar Synced'
        };
        setSyncedBookings((prev) => [newEntry, ...prev]);
        dispatchBooking(result.bookingComplete);
      }

      setMessages((prev) => [...prev, { sender: 'bot', text: result.reply }]);
      setIsLoading(false);
    }, 400);
  };

  return (
    <div className="min-h-screen bg-[#091A38] text-white selection:bg-[#D9B46B] selection:text-[#091A38] flex flex-col relative overflow-x-hidden">
      {/* Subtle Royal Navy & Champagne Gold Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-40 -left-24 w-[520px] h-[520px] rounded-full bg-[#142B50]/80 blur-3xl" />
        <div className="absolute top-1/4 -right-32 w-[480px] h-[480px] rounded-full bg-[#D9B46B]/10 blur-3xl" />
      </div>

      {/* Top Executive Announcement Bar */}
      <div className="relative z-10 bg-[#061228] border-b border-[#D9B46B]/25 px-4 py-2 text-center text-xs tracking-wide flex flex-wrap items-center justify-center gap-3">
        <span className="text-slate-200 font-medium">
          <span className="font-mono font-bold uppercase tracking-wider bg-[#D9B46B]/15 text-[#D9B46B] border border-[#D9B46B]/40 px-2.5 py-0.5 rounded-full mr-2">
            24/7 Clinic Concierge
          </span>
          Zero Software Downloads • Live in 48 Hours • 14-Day Free Trial
        </span>
        <a
          href="tel:+18042591091"
          className="inline-flex items-center gap-1.5 font-mono font-bold text-[#091A38] bg-[#D9B46B] hover:bg-[#e5c47f] px-3 py-0.5 rounded-full transition shadow-sm"
        >
          <PhoneCall className="w-3 h-3" /> Call Live Demo: +1 (804) 259-1091
        </a>
      </div>

      {/* Royal Navy Sticky Navigation Header */}
      <header className="relative z-40 border-b border-white/10 bg-[#091A38]/95 backdrop-blur-xl sticky top-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <button onClick={() => switchTab('home', '')} className="flex items-center gap-3 text-left">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D9B46B] to-[#b89146] flex items-center justify-center shadow-md shadow-[#D9B46B]/20">
              <Sparkles className="w-5 h-5 text-[#091A38]" />
            </div>
            <div>
              <div className="font-extrabold text-lg tracking-tight text-white leading-none">
                GLOW <span className="text-[#D9B46B]">AI</span>
              </div>
              <div className="text-[10px] text-[#D9B46B]/80 font-mono tracking-widest uppercase mt-1">
                Automation
              </div>
            </div>
          </button>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden lg:flex items-center gap-1 bg-[#142B50]/80 border border-white/10 p-1 rounded-xl text-sm font-bold">
            {[
              { id: 'home', hash: '', label: 'Overview' },
              { id: 'call', hash: 'call-demo', label: 'Call Assistant', icon: PhoneCall },
              { id: 'chat', hash: 'chat-demo', label: 'Chat Assistant', icon: MessageSquare },
              { id: 'partners', hash: 'partners', label: 'Partners', icon: Handshake },
              { id: 'onboard', hash: 'onboard', label: '14-Day Free Pilot' },
              { id: 'portal', hash: 'portal', label: 'Portal Login' }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => switchTab(tab.id, tab.hash)}
                  className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 ${
                    activeTab === tab.id
                      ? 'bg-[#D9B46B] text-[#091A38] shadow-sm'
                      : 'text-slate-200 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {Icon && <Icon className={`w-3.5 h-3.5 ${activeTab === tab.id ? 'text-[#091A38]' : 'text-[#D9B46B]'}`} />}
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => switchTab('call', 'call-demo')}
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-bold bg-[#142B50] hover:bg-[#1b3866] text-white px-3.5 py-2.5 rounded-xl border border-[#D9B46B]/40 transition"
            >
              <Mic className="w-3.5 h-3.5 text-[#D9B46B]" /> Book a Demo
            </button>
            <button
              onClick={() => switchTab('onboard', 'onboard')}
              className="text-sm font-extrabold bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] px-4 py-2.5 rounded-xl transition shadow-md shadow-[#D9B46B]/20"
            >
              Start 14-Day Free Trial
            </button>
          </div>
        </div>

        {/* Mobile Scannable Tab Bar */}
        <div className="flex lg:hidden overflow-x-auto gap-1.5 px-4 py-2 border-t border-white/10 bg-[#061228] text-xs font-bold">
          {[
            { id: 'home', hash: '', label: 'Overview' },
            { id: 'call', hash: 'call-demo', label: 'Call Demo' },
            { id: 'chat', hash: 'chat-demo', label: 'Chat Demo' },
            { id: 'partners', hash: 'partners', label: 'Partners' },
            { id: 'onboard', hash: 'onboard', label: '14-Day Trial' },
            { id: 'portal', hash: 'portal', label: 'Portal' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => switchTab(tab.id, tab.hash)}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#D9B46B] text-[#091A38]'
                  : 'text-slate-200 bg-[#142B50] border border-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* ================================================================= */}
        {/* TAB 1: EXECUTIVE NAVY & GOLD HOMEPAGE */}
        {/* ================================================================= */}
        {activeTab === 'home' && (
          <div>
            {/* Hero Section — Royal Navy (#091A38) & Champagne Gold (#D9B46B) */}
            <section className="relative border-b border-white/10">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                  <div className="lg:col-span-7 space-y-6">
                    <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#D9B46B] bg-[#142B50] border border-[#D9B46B]/40 px-3.5 py-1.5 rounded-full">
                      <Award className="w-3.5 h-3.5 text-[#D9B46B]" /> Medical &amp; Specialty Clinic Concierge
                    </div>

                    <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-white leading-[1.1]">
                      Your Front Desk,{' '}
                      <span className="text-[#D9B46B]">Always On.</span>
                    </h1>

                    <p className="text-slate-200 font-normal text-base sm:text-xl leading-relaxed max-w-2xl">
                      Never miss a patient call. Glow AI answers 24/7, schedules appointments directly onto your doctors’ calendars, and sends instant confirmations—with zero software installed on your clinic computers.
                    </p>

                    {/* Mobile-Friendly High-Impact CTAs */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
                      <button
                        onClick={() => switchTab('onboard', 'onboard')}
                        className="bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] font-extrabold px-6 py-4 rounded-xl text-sm transition shadow-lg shadow-[#D9B46B]/20 flex items-center justify-center gap-2"
                      >
                        Start Your 14-Day Free Trial <ArrowRight className="w-4 h-4" />
                      </button>
                      <a
                        href="tel:+18042591091"
                        className="bg-[#142B50] hover:bg-[#1b3866] text-white font-bold px-6 py-4 rounded-xl text-sm border border-[#D9B46B]/40 transition flex items-center justify-center gap-2"
                      >
                        <PhoneCall className="w-4 h-4 text-[#D9B46B]" /> Dial Demo: +1 (804) 259-1091
                      </a>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>No automatic subscription after trial. You choose whether to continue.</span>
                    </div>

                    {/* Visual 3-Card Trust Strip (Scannable on Mobile) */}
                    <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/10 max-w-xl">
                      <div className="bg-[#142B50]/90 border border-white/10 rounded-2xl p-3.5">
                        <div className="text-lg sm:text-2xl font-extrabold text-[#D9B46B] font-mono">48 Hrs</div>
                        <div className="text-xs sm:text-sm font-bold text-white mt-0.5">Live Setup</div>
                        <div className="text-[11px] text-slate-300 mt-0.5 hidden sm:block">Zero IT downloads</div>
                      </div>
                      <div className="bg-[#142B50]/90 border border-white/10 rounded-2xl p-3.5">
                        <div className="text-lg sm:text-2xl font-extrabold text-white font-mono">14 Days</div>
                        <div className="text-xs sm:text-sm font-bold text-white mt-0.5">Free Trial</div>
                        <div className="text-[11px] text-slate-300 mt-0.5 hidden sm:block">No auto-billing</div>
                      </div>
                      <div className="bg-[#142B50]/90 border border-white/10 rounded-2xl p-3.5">
                        <div className="text-lg sm:text-2xl font-extrabold text-[#D9B46B] font-mono">$500/mo</div>
                        <div className="text-xs sm:text-sm font-bold text-white mt-0.5">Flat Rate</div>
                        <div className="text-[11px] text-slate-300 mt-0.5 hidden sm:block">No per-call fees</div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Midnight Blue (#142B50) Interactive Concierge Card */}
                  <div className="lg:col-span-5">
                    <div className="bg-[#142B50] border border-[#D9B46B]/30 rounded-3xl p-6 shadow-2xl space-y-5">
                      <div className="flex items-center justify-between border-b border-white/10 pb-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#D9B46B] to-[#b89146] flex items-center justify-center text-[#091A38] font-extrabold shadow-md">
                            S
                          </div>
                          <div>
                            <div className="text-base font-extrabold text-white">Savannah • Clinic Concierge</div>
                            <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Answering Live Calls 24/7
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 h-7 px-3 py-1 rounded-xl bg-[#091A38] border border-[#D9B46B]/30">
                          <span className="w-1 bg-[#D9B46B] rounded-full voice-bar-1" />
                          <span className="w-1 bg-emerald-400 rounded-full voice-bar-2" />
                          <span className="w-1 bg-[#D9B46B] rounded-full voice-bar-3" />
                          <span className="w-1 bg-emerald-400 rounded-full voice-bar-4" />
                          <span className="w-1 bg-[#D9B46B] rounded-full voice-bar-5" />
                        </div>
                      </div>

                      <div className="space-y-3 text-xs">
                        <div className="bg-[#091A38]/80 border border-white/10 rounded-2xl p-3.5">
                          <div className="text-[10px] font-mono uppercase text-slate-400 mb-1">Incoming Call • Overflow / After-Hours</div>
                          <p className="text-slate-200 leading-relaxed">
                            “Hi, I’d like to schedule a follow-up visit with Dr. Priya Patel for Monday morning.”
                          </p>
                        </div>
                        <div className="bg-[#091A38] border border-[#D9B46B]/35 rounded-2xl p-3.5">
                          <div className="text-[10px] font-mono uppercase text-[#D9B46B] font-bold mb-1">Savannah • Instant Calendar Sync</div>
                          <p className="text-white leading-relaxed">
                            “Your appointment with Dr. Priya Patel is confirmed for Monday at 10:30 AM Eastern, and your confirmation receipt has been sent.”
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          onClick={() => switchTab('call', 'call-demo')}
                          className="bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] text-sm font-extrabold py-3 px-3 rounded-xl transition flex items-center justify-center gap-1.5"
                        >
                          <PhoneCall className="w-3.5 h-3.5" /> Voice Demo
                        </button>
                        <button
                          onClick={() => switchTab('chat', 'chat-demo')}
                          className="bg-[#091A38] hover:bg-[#0d2247] text-white border border-white/15 text-sm font-extrabold py-3 px-3 rounded-xl transition flex items-center justify-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-[#D9B46B]" /> Chat Demo
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Warm Ivory (#F8F4EC) High-Contrast Section — How It Works */}
            <section className="py-16 bg-[#F8F4EC] text-[#091A38] border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="text-center max-w-2xl mx-auto space-y-2">
                  <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#9c7832]">
                    How It Works • Zero IT Hassle
                  </span>
                  <h2 className="text-3xl font-extrabold text-[#091A38] tracking-tight">
                    Live in 24–48 Hours on Your Existing Phone Number
                  </h2>
                  <p className="text-base font-medium text-slate-700">
                    Nothing is installed on your office computers. Keep your clinic number and go live in three simple steps.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[
                    {
                      step: '01',
                      icon: PhoneForwarded,
                      title: 'Forward Your Calls',
                      desc: 'Keep your existing clinic phone number. Simply enable call forwarding for missed, busy, or after-hours calls.'
                    },
                    {
                      step: '02',
                      icon: Layers,
                      title: 'Let Glow AI Handle Callers',
                      desc: 'Savannah answers immediately, routes new vs. follow-up visits to the right doctor, and defers medical questions safely.'
                    },
                    {
                      step: '03',
                      icon: CalendarCheck2,
                      title: 'Stay Synced Automatically',
                      desc: 'Confirmed bookings appear directly on your Google or Outlook calendar with instant patient confirmations.'
                    }
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-sm hover:shadow-lg transition space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-11 h-11 rounded-xl bg-[#091A38] flex items-center justify-center text-[#D9B46B]">
                          <item.icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-mono font-extrabold text-[#9c7832] bg-[#F8F4EC] px-2.5 py-1 rounded-full border border-[#D9B46B]/40">
                          STEP {item.step}
                        </span>
                      </div>
                      <h3 className="text-lg font-extrabold text-[#091A38]">{item.title}</h3>
                      <p className="text-[15px] font-medium text-slate-700 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Unified 3-Option Commitment Pricing Section (Aligned With Both US Teams) */}
            <section id="pricing" className="py-16 bg-[#091A38] border-b border-white/10">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center max-w-2xl mx-auto space-y-2">
                  <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#D9B46B]">
                    Choose The Commitment That Works For You
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                    Simple, Predictable Clinic Plans
                  </h2>
                  <p className="text-base text-slate-300">
                    Every plan includes a <strong className="text-[#D9B46B]">14-day free trial</strong> with no automatic billing. Start month-to-month or lock in annual savings.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                  {/* Option 1: Month-to-Month ($500/mo) */}
                  <div className="bg-[#142B50]/85 border border-white/15 rounded-3xl p-7 flex flex-col justify-between shadow-lg">
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs font-mono uppercase tracking-wider text-slate-300 font-bold">
                          Maximum Flexibility
                        </div>
                        <h3 className="text-2xl font-extrabold text-white mt-1">Month-to-Month</h3>
                      </div>
                      <div className="flex items-baseline gap-1.5 border-b border-white/10 pb-4">
                        <span className="text-4xl font-extrabold text-white font-mono">$500</span>
                        <span className="text-sm text-slate-300 font-semibold">/ month flat</span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-slate-200">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Single clinic (up to 3 doctors/providers)</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>24/7 AI Front Desk &amp; live calendar booking</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Zero setup fees • Cancel anytime</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>14-day free trial included</span>
                        </li>
                      </ul>
                    </div>
                    <button
                      onClick={() => switchTab('onboard', 'onboard')}
                      className="mt-6 w-full bg-white hover:bg-slate-100 text-[#091A38] font-extrabold py-3.5 rounded-xl text-sm transition"
                    >
                      Start 14-Day Free Trial
                    </button>
                  </div>

                  {/* Option 2 (Center Anchor): 12-Month Commitment — BEST VALUE */}
                  <div className="bg-[#142B50] border-2 border-[#D9B46B] rounded-3xl p-7 flex flex-col justify-between shadow-2xl relative">
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#D9B46B] text-[#091A38] text-[11px] font-mono font-extrabold uppercase px-4 py-1 rounded-full tracking-wider shadow">
                      Best Value • 2 Months Free
                    </div>
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs font-mono uppercase tracking-wider text-[#D9B46B] font-bold">
                          Smart Annual Savings
                        </div>
                        <h3 className="text-2xl font-extrabold text-white mt-1">12-Month Plan</h3>
                      </div>
                      <div className="flex items-baseline gap-1.5 border-b border-white/10 pb-4">
                        <span className="text-4xl font-extrabold text-white font-mono">$417</span>
                        <span className="text-sm text-slate-300 font-semibold">/ mo ($5,000/yr)</span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-slate-200">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Everything in Month-to-Month with $1,000/yr savings</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Priority 24-hour onboarding &amp; custom greetings</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Multi-doctor routing &amp; instant patient confirmations</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>14-day risk-free pilot before billing starts</span>
                        </li>
                      </ul>
                    </div>
                    <button
                      onClick={() => switchTab('onboard', 'onboard')}
                      className="mt-6 w-full bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] font-extrabold py-3.5 rounded-xl text-sm transition shadow-lg shadow-[#D9B46B]/20"
                    >
                      Claim Best Value Pilot
                    </button>
                  </div>

                  {/* Option 3: Multi-Provider / 24-Month Group ($750/mo) */}
                  <div className="bg-[#142B50]/65 border border-white/15 rounded-3xl p-7 flex flex-col justify-between shadow-lg">
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs font-mono uppercase tracking-wider text-slate-300 font-bold">
                          4+ Providers / Multi-Site
                        </div>
                        <h3 className="text-2xl font-extrabold text-white mt-1">Specialty Group</h3>
                      </div>
                      <div className="flex items-baseline gap-1.5 border-b border-white/10 pb-4">
                        <span className="text-4xl font-extrabold text-[#D9B46B] font-mono">$750</span>
                        <span className="text-sm text-slate-300 font-semibold">/ month flat</span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-slate-200">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Supports 4+ providers or specialty departments</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>Dedicated provider calendars &amp; custom call menus</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                          <span>14-day free trial • Custom 24-month group rates</span>
                        </li>
                      </ul>
                    </div>
                    <button
                      onClick={() => switchTab('onboard', 'onboard')}
                      className="mt-6 w-full bg-[#091A38] hover:bg-[#0d2247] text-white border border-[#D9B46B]/40 font-extrabold py-3.5 rounded-xl text-sm transition"
                    >
                      Start Group Pilot
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Warm Ivory Section — Specialties & Clinical Guardrails */}
            <section className="py-16 bg-[#F8F4EC] text-[#091A38] border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center max-w-2xl mx-auto space-y-2">
                  <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#9c7832]">
                    Built For Outpatient Healthcare
                  </span>
                  <h2 className="text-3xl font-extrabold text-[#091A38] tracking-tight">
                    Tailored Across Medical, Dental &amp; Aesthetic Practices
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#091A38] flex items-center justify-center text-[#D9B46B]">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-extrabold text-[#091A38]">Private Outpatient &amp; Infusion Clinics</h3>
                    <p className="text-[15px] font-medium text-slate-700 leading-relaxed">
                      Captures overflow calls during lunch and post-close while enforcing strict weekday appointment windows and logging confirmed slots to staff calendars.
                    </p>
                  </div>

                  <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#091A38] flex items-center justify-center text-[#D9B46B]">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-extrabold text-[#091A38]">Specialty &amp; Dental Practices</h3>
                    <p className="text-[15px] font-medium text-slate-700 leading-relaxed">
                      Eliminates voicemail drop-off for high-value new patient exams and frees front-desk coordinators to focus on in-clinic patients.
                    </p>
                  </div>

                  <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#091A38] flex items-center justify-center text-[#D9B46B]">
                      <Sparkle className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-extrabold text-[#091A38]">Medical Spas &amp; Aesthetic Centers</h3>
                    <p className="text-[15px] font-medium text-slate-700 leading-relaxed">
                      Books consultations 24/7 while strictly deferring all medical contraindication questions to your licensed providers.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white border border-slate-200 p-6 rounded-2xl flex gap-4 items-start shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-[#091A38] flex items-center justify-center text-[#D9B46B] shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold text-[#091A38]">Strict Non-Diagnostic Boundary</h4>
                      <p className="text-[15px] font-medium text-slate-700 mt-1 leading-relaxed">
                        Glow AI never gives medical advice or evaluates symptoms—every clinical question is politely deferred to your physician during the consultation.
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 p-6 rounded-2xl flex gap-4 items-start shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-[#091A38] flex items-center justify-center text-[#D9B46B] shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold text-[#091A38]">Zero Invasive IT or Server Installs</h4>
                      <p className="text-[15px] font-medium text-slate-700 mt-1 leading-relaxed">
                        Works cleanly with your existing phone number and provider calendars without touching office workstations or requiring heavy EHR connectors.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Bottom Royal Navy Conversion Banner */}
            <section className="py-16 bg-[#091A38]">
              <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="bg-[#142B50] border border-[#D9B46B]/40 rounded-3xl p-8 sm:p-12 shadow-2xl flex flex-col lg:flex-row items-center justify-between gap-8">
                  <div className="space-y-3 text-center lg:text-left max-w-xl">
                    <span className="inline-block text-xs font-mono font-bold uppercase tracking-widest text-[#091A38] bg-[#D9B46B] px-3 py-1 rounded-full">
                      Try Glow AI Free For 14 Days
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                      Experience the Difference Before Making a Commitment
                    </h2>
                    <p className="text-[15px] text-slate-200 leading-relaxed">
                      14 days completely free • No automatic subscription • No unexpected charges. Love the experience? Continue at a flat <strong className="text-[#D9B46B]">$500/month</strong>.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                    <button
                      onClick={() => switchTab('onboard', 'onboard')}
                      className="bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] font-extrabold px-6 py-3.5 rounded-xl text-sm transition flex items-center justify-center gap-2"
                    >
                      Start 14-Day Free Trial <ArrowRight className="w-4 h-4" />
                    </button>
                    <a
                      href="tel:+18042591091"
                      className="bg-[#091A38] hover:bg-[#0d2247] text-white font-bold px-6 py-3.5 rounded-xl text-sm border border-white/15 transition text-center"
                    >
                      Call +1 (804) 259-1091
                    </a>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: DEDICATED CALL ASSISTANT PAGE (#call-demo) */}
        {/* ================================================================= */}
        {activeTab === 'call' && (
          <div id="call-demo" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
            <div className="text-center max-w-3xl mx-auto space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-widest text-[#D9B46B] bg-[#142B50] border border-[#D9B46B]/40 px-3.5 py-1 rounded-full">
                <Volume2 className="w-3.5 h-3.5" /> 24/7 Autonomous Voice Receptionist
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
                Meet Savannah: Your Zero-Hold AI Call Assistant
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Answers inbound clinic calls on the first ring, offers clear numbered doctor routing, and books directly into your live provider calendar.
              </p>
            </div>

            <div className="bg-[#142B50] border border-[#D9B46B]/40 rounded-3xl p-8 sm:p-10 shadow-2xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Live US Telephony Line Active 24/7
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  Call Our Live Demo Line Right Now
                </h2>
                <p className="text-[15px] text-slate-200 leading-relaxed">
                  Dial from your mobile or office phone to test booking a new consultation or follow-up with a specific doctor and receive an instant confirmation.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-4">
                  <a
                    href="tel:+18042591091"
                    className="bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] font-mono font-extrabold text-lg px-6 py-3.5 rounded-xl transition shadow-lg inline-flex items-center gap-2.5"
                  >
                    <PhoneIncoming className="w-5 h-5" /> +1 (804) 259-1091
                  </a>
                  <span className="text-xs text-slate-300 font-mono">
                    Instant Answer • No PIN Required
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#091A38] border border-white/15 rounded-2xl p-5 space-y-3 text-xs">
                <div className="font-bold text-[#D9B46B] uppercase tracking-wider font-mono text-[11px]">
                  4 Things to Test When You Call:
                </div>
                <ul className="space-y-2.5 text-slate-200">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                    <span>Choose <strong>Follow-Up Visit</strong> and select doctor <strong>1, 2, or 3</strong>.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                    <span>Test weekend boundaries by asking for <strong>Saturday</strong>.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                    <span>Ask a clinical question to hear safe doctor deflection.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#D9B46B] shrink-0 mt-0.5" />
                    <span>Hear the full closing recap with your doctor’s name &amp; time.</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="bg-[#142B50]/70 border border-white/15 rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">Real Clinic Call Scenarios &amp; Guardrails</h3>
                  <p className="text-xs text-slate-300">Select a scenario below to inspect how Savannah handles real patient calls.</p>
                </div>
                <span className="text-xs font-mono font-bold text-[#D9B46B] bg-[#091A38] border border-[#D9B46B]/30 px-3 py-1 rounded-full">
                  &lt; 800ms Voice Latency
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {voiceScenarios.map((sc, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveVoiceScenario(idx)}
                    className={`p-4 rounded-2xl border text-left transition ${
                      activeVoiceScenario === idx
                        ? 'bg-[#091A38] border-[#D9B46B] shadow-md'
                        : 'bg-[#091A38]/50 border-white/10 hover:bg-[#091A38]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-mono font-bold uppercase text-[#D9B46B]">Scenario 0{idx + 1}</span>
                      <Play className={`w-3.5 h-3.5 ${activeVoiceScenario === idx ? 'text-[#D9B46B]' : 'text-slate-400'}`} />
                    </div>
                    <div className="text-sm font-extrabold text-white">{sc.title}</div>
                  </button>
                ))}
              </div>

              <div className="bg-[#091A38] border border-white/15 rounded-2xl p-6 space-y-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase text-slate-400">Patient Caller</div>
                  <p className="text-sm text-slate-200 bg-[#142B50]/60 border border-white/10 p-3.5 rounded-xl">
                    {voiceScenarios[activeVoiceScenario].caller}
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase text-[#D9B46B] font-bold">Savannah (Glow AI Call Assistant)</div>
                  <p className="text-sm text-white bg-[#142B50] border border-[#D9B46B]/30 p-3.5 rounded-xl">
                    {voiceScenarios[activeVoiceScenario].ai}
                  </p>
                </div>
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 text-xs">
                  <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> {voiceScenarios[activeVoiceScenario].outcome}
                  </span>
                  <button
                    onClick={() => switchTab('onboard', 'onboard')}
                    className="text-[#D9B46B] font-bold hover:underline inline-flex items-center gap-1"
                  >
                    Deploy This For Your Clinic <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: DEDICATED CHAT ASSISTANT PAGE (#chat-demo) */}
        {/* ================================================================= */}
        {activeTab === 'chat' && (
          <div id="chat-demo" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div className="text-center max-w-3xl mx-auto space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-widest text-[#D9B46B] bg-[#142B50] border border-[#D9B46B]/40 px-3.5 py-1 rounded-full">
                <MessageSquare className="w-3.5 h-3.5" /> Web &amp; SMS Administrative Concierge
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Interactive Web Receptionist Simulator
              </h1>
              <p className="text-base text-slate-300">
                Test how our receptionist enforces Monday–Friday 9 AM–5 PM operating hours, deflects clinical questions, and syncs verified patient intakes to your calendar.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 bg-[#142B50] border border-white/15 rounded-3xl p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-[#D9B46B]" /> Web Receptionist Simulator
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-300">Mon–Fri 9 AM–5 PM ET</span>
                </div>

                <div className="h-80 overflow-y-auto space-y-3 pr-2 mb-4 bg-[#091A38] p-3.5 rounded-2xl border border-white/10">
                  {messages.map((m, idx) => (
                    <div key={idx} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] text-xs p-3 rounded-2xl leading-relaxed ${
                          m.sender === 'user'
                            ? 'bg-[#D9B46B] text-[#091A38] font-semibold rounded-br-none'
                            : 'bg-[#142B50] text-white border border-white/15 rounded-bl-none'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-[#142B50] text-[#D9B46B] border border-white/15 text-xs p-3 rounded-2xl rounded-bl-none animate-pulse flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5" /> Receptionist is typing...
                      </div>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>

                <div className="flex flex-wrap gap-1.5 mb-3">
                  {[
                    'Can I book for this Saturday at 11 AM?',
                    'I have a sunburn, can I still get Morpheus8?',
                    'Book a consultation for Monday at 10 AM',
                    'My name is Amanda Ross, 804-555-0144, amanda@gmail.com'
                  ].map((chip, idx) => (
                    <button
                      key={idx}
                      onClick={() => setUserInput(chip)}
                      className="text-[11px] bg-[#091A38] hover:bg-[#0d2247] text-[#D9B46B] border border-[#D9B46B]/30 px-2.5 py-1 rounded-lg transition text-left font-medium"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSend} className="flex gap-2">
                  <input
                    type="text"
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    placeholder="Type a patient inquiry..."
                    className="flex-1 bg-[#091A38] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-[#D9B46B]"
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="bg-[#D9B46B] hover:bg-[#e5c47f] disabled:opacity-50 text-[#091A38] px-4 py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div className="bg-[#142B50] border border-white/15 rounded-3xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="text-sm font-extrabold text-white flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#D9B46B]" /> Live 4-Point Administrative Intake
                    </span>
                    <span className="text-[10px] font-mono font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                      SYNC ACTIVE
                    </span>
                  </div>

                  <div className="p-3.5 bg-[#091A38] border border-white/10 rounded-2xl flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase font-mono">Current Pipeline Stage</div>
                      <div className="text-sm font-extrabold text-[#D9B46B] mt-0.5">{leadStage}</div>
                    </div>
                    <CheckCircle2 className="w-5 h-5 text-[#D9B46B]" />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-[#091A38] p-3 rounded-xl border border-white/10">
                      <div className="text-[10px] text-slate-400">1. Full Legal Name</div>
                      <div className="font-bold text-white truncate mt-0.5">{intakeState.name || 'Awaiting...'}</div>
                    </div>
                    <div className="bg-[#091A38] p-3 rounded-xl border border-white/10">
                      <div className="text-[10px] text-slate-400">2. Callback Phone</div>
                      <div className="font-bold text-white truncate mt-0.5">{intakeState.phone || 'Awaiting...'}</div>
                    </div>
                    <div className="bg-[#091A38] p-3 rounded-xl border border-white/10">
                      <div className="text-[10px] text-slate-400">3. Email Address</div>
                      <div className="font-bold text-white truncate mt-0.5">{intakeState.email || 'Awaiting...'}</div>
                    </div>
                    <div className="bg-[#091A38] p-3 rounded-xl border border-white/10">
                      <div className="text-[10px] text-slate-400">4. Desired Service</div>
                      <div className="font-bold text-[#D9B46B] truncate mt-0.5">{intakeState.service || 'Doctor Consultation'}</div>
                    </div>
                  </div>

                  <div className="p-3.5 bg-[#091A38] border border-white/10 rounded-2xl space-y-2">
                    <div className="text-[10px] text-slate-400 uppercase font-mono">Confirmed Calendar Feed</div>
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {syncedBookings.map((b) => (
                        <div key={b.id} className="text-xs bg-[#142B50] border border-white/10 p-2.5 rounded-xl flex items-center justify-between">
                          <div>
                            <div className="font-bold text-white flex items-center gap-1.5">
                              <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-400" /> {b.patient}
                            </div>
                            <div className="text-[10px] text-slate-300 mt-0.5">
                              {b.phone} • {b.service} • {b.time}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-semibold text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/30">
                            {b.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-[#142B50] border border-[#D9B46B]/40 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="text-xs text-slate-200">
                    <strong className="text-white">Want this live on your clinic phone line?</strong> Deploy free for 14 days.
                  </div>
                  <button
                    onClick={() => switchTab('onboard', 'onboard')}
                    className="bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] font-extrabold px-4 py-2 rounded-xl text-xs shrink-0 transition"
                  >
                    Start 14-Day Trial
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: CLINICAL & CHANNEL PARTNERS PROGRAM (#partners) */}
        {/* ================================================================= */}
        {activeTab === 'partners' && (
          <div id="partners" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
            <div className="text-center max-w-3xl mx-auto space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-widest text-[#D9B46B] bg-[#142B50] border border-[#D9B46B]/40 px-3.5 py-1 rounded-full">
                <Users className="w-3.5 h-3.5" /> Glow AI Partnership Program
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
                Help Clinics Eliminate Missed Calls With Glow AI
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Partner with us to introduce outpatient clinics, dental offices, and medical spas to turnkey 24/7 voice automation—zero IT setup required.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="bg-[#142B50] border border-white/15 rounded-2xl p-6 text-center">
                <div className="text-3xl font-extrabold text-[#D9B46B] font-mono">350,000+</div>
                <div className="text-sm font-extrabold uppercase tracking-wider text-white mt-1">US Outpatient &amp; Dental Clinics</div>
                <p className="text-xs text-slate-300 mt-1">High front-desk call volume with chronic staffing bottlenecks</p>
              </div>
              <div className="bg-[#142B50] border border-white/15 rounded-2xl p-6 text-center">
                <div className="text-3xl font-extrabold text-white font-mono">$4,500+/mo</div>
                <div className="text-sm font-extrabold uppercase tracking-wider text-white mt-1">Avg. Clinic Missed-Call Leakage</div>
                <p className="text-xs text-slate-300 mt-1">Just 3 missed new-patient calls/week costs thousands monthly</p>
              </div>
              <div className="bg-[#142B50] border border-white/15 rounded-2xl p-6 text-center">
                <div className="text-3xl font-extrabold text-emerald-400 font-mono">14-Day Pilot</div>
                <div className="text-sm font-extrabold uppercase tracking-wider text-white mt-1">Zero-Friction Clinic Close</div>
                <p className="text-xs text-slate-300 mt-1">Practices verify real recovered bookings before paying $500/mo</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: Handshake,
                  title: 'Zero Technical Burden',
                  desc: 'Simply introduce a practice or share our live demo line (+1 804-259-1091). Our engineering team handles 100% of setup, forwarding, and support.'
                },
                {
                  icon: TrendingUp,
                  title: 'High-Converting 14-Day Trial',
                  desc: 'Clinics deploy risk-free for 14 days at $0 upfront cost—protecting your professional credibility while proving immediate ROI.'
                },
                {
                  icon: FileCheck2,
                  title: 'Co-Branded Outreach Assets',
                  desc: 'Access printable 1-page clinic brochures, specialty ROI briefs, and dedicated partner email routing (@glowaiautomation.com).'
                },
                {
                  icon: Headphones,
                  title: 'Dedicated Founder & Engineering Desk',
                  desc: 'Direct priority onboarding for every practice you introduce, with 24–48 hour turnaround from clinic submission to live calls.'
                },
                {
                  icon: Globe,
                  title: 'Transparent Partner Attribution',
                  desc: 'Every clinic submitted with your Partner Name in our onboarding portal is logged cleanly for recurring partner economics.'
                },
                {
                  icon: ShieldCheck,
                  title: 'Zero Operational Liability',
                  desc: 'All client contracting, telephony infrastructure, and technical maintenance are managed directly by Glow AI Automation.'
                }
              ].map((card, i) => (
                <div key={i} className="bg-[#142B50]/80 border border-white/15 p-6 rounded-2xl space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#091A38] border border-[#D9B46B]/40 flex items-center justify-center text-[#D9B46B]">
                    <card.icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-white">{card.title}</h3>
                  <p className="text-[15px] text-slate-200 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="bg-[#142B50] border border-[#D9B46B]/40 rounded-3xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="space-y-1.5 text-center sm:text-left">
                <h3 className="text-xl font-bold text-white">Have a Practice Ready for a 14-Day Pilot?</h3>
                <p className="text-[15px] text-slate-200">
                  Submit their clinic profile directly through our onboarding portal with your Partner Name, or connect with our founder desk.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 shrink-0">
                <button
                  onClick={() => switchTab('onboard', 'onboard')}
                  className="bg-[#D9B46B] hover:bg-[#e5c47f] text-[#091A38] font-extrabold px-5 py-3 rounded-xl text-xs transition flex items-center gap-2"
                >
                  Onboard a Clinic Now <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="mailto:somesh@glowaiautomation.com?subject=Glow%20AI%20Partner%20Inquiry"
                  className="bg-[#091A38] hover:bg-[#0d2247] text-white font-semibold px-5 py-3 rounded-xl text-xs border border-white/15 transition"
                >
                  Contact Partner Desk
                </a>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: 14-DAY PILOT + LIVE ONBOARDING PORTAL (#onboard) */}
        {/* ================================================================= */}
        {activeTab === 'onboard' && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
            <div className="bg-[#142B50] border border-[#D9B46B]/40 rounded-3xl p-8 sm:p-10 text-center space-y-4">
              <span className="inline-block text-xs font-mono font-bold uppercase tracking-widest text-[#091A38] bg-[#D9B46B] px-3 py-1 rounded-full">
                Zero-Risk Performance Guarantee
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                The 14-Day Free Clinical Pilot
              </h1>
              <p className="text-[15px] text-slate-200 max-w-2xl mx-auto leading-relaxed">
                Deploy Glow AI across your clinic phone overflow and after-hours lines for 14 days with zero software downloads and no automatic billing. Post-pilot flat retainer starts at <strong className="text-[#D9B46B]">$500/month</strong> (or <strong className="text-[#D9B46B]">$417/mo</strong> billed annually) with zero setup fees.
              </p>
            </div>

            <div className="bg-white text-slate-900 rounded-3xl p-2 sm:p-4 shadow-2xl">
              <ClinicOnboardingForm />
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 6: CLIENT & PARTNER PORTAL (#portal) */}
        {/* ================================================================= */}
        {activeTab === 'portal' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="bg-white text-slate-900 rounded-3xl p-2 sm:p-4 shadow-2xl">
              <PortalWorkspace />
            </div>
          </div>
        )}
      </main>

      {/* Royal Navy & Champagne Gold Footer */}
      <footer className="relative z-10 bg-[#061228] text-slate-200 border-t border-white/10 mt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 text-sm">
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D9B46B] to-[#b89146] flex items-center justify-center text-[#091A38] shadow-sm">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-lg text-white tracking-tight">GLOW AI</span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Autonomous 24/7 voice reception and patient scheduling infrastructure built for US outpatient clinics, dental practices, and medical spas.
            </p>
          </div>

          <div className="space-y-3">
            <div className="font-extrabold text-[#D9B46B] uppercase tracking-wider text-xs">Live Demos</div>
            <ul className="space-y-2.5 font-semibold text-slate-200">
              <li><button onClick={() => switchTab('call', 'call-demo')} className="hover:text-[#D9B46B] transition">Call Assistant (Voice Demo)</button></li>
              <li><button onClick={() => switchTab('chat', 'chat-demo')} className="hover:text-[#D9B46B] transition">Chat Assistant (Web Demo)</button></li>
              <li><button onClick={() => switchTab('onboard', 'onboard')} className="hover:text-[#D9B46B] transition">14-Day Free Clinical Pilot</button></li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-extrabold text-[#D9B46B] uppercase tracking-wider text-xs">Company &amp; Partners</div>
            <ul className="space-y-2.5 font-semibold text-slate-200">
              <li><button onClick={() => switchTab('home', '')} className="hover:text-[#D9B46B] transition">Platform Overview</button></li>
              <li><button onClick={() => switchTab('partners', 'partners')} className="hover:text-[#D9B46B] transition">Clinical Partner Program</button></li>
              <li><a href="mailto:somesh@glowaiautomation.com" className="hover:text-[#D9B46B] transition">Contact Engineering Desk</a></li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="font-extrabold text-[#D9B46B] uppercase tracking-wider text-xs">Direct Contact</div>
            <ul className="space-y-2.5 text-sm font-semibold text-white">
              <li>
                <a href="tel:+18042591091" className="text-[#D9B46B] font-extrabold hover:underline">
                  Demo Line: +1 (804) 259-1091
                </a>
              </li>
              <li>
                <a href="mailto:somesh@glowaiautomation.com" className="hover:text-[#D9B46B] transition break-all">
                  Desk: somesh@glowaiautomation.com
                </a>
              </li>
              <li>
                <a href="mailto:support@glowaiautomation.com" className="hover:text-[#D9B46B] transition break-all">
                  Support: support@glowaiautomation.com
                </a>
              </li>
              <li className="text-slate-400 font-medium pt-0.5">
                Serving US East &amp; West Coast Clinics
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 py-5 px-4 text-center text-xs font-semibold text-slate-400">
          © 2026 Glow AI Automation. All rights reserved. Non-Diagnostic Administrative Scheduling Infrastructure.
        </div>
      </footer>
    </div>
  );
}