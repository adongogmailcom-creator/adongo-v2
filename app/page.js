'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Home,
  ShieldCheck,
  Building2,
  UserCheck,
  UserPlus,
  Download,
  Mail,
  Phone,
  Clock,
  CalendarOff,
  Radio,
  MapPin,
} from 'lucide-react';

function AdongoMonogram({ className = 'w-10 h-10' }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-label="ADONGO Logo">
      <rect width="64" height="64" rx="14" fill="#0f172a" stroke="#10b981" strokeWidth="2.5" />
      {/* City Map Grid */}
      <path d="M16 12V52M32 12V52M48 12V52M12 20H52M12 36H52" stroke="#1e293b" strokeWidth="1.5" />
      {/* Rising Growth Path */}
      <path
        d="M12 46L26 34L36 38L50 18"
        stroke="#10b981"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Moving Digital LED Ad Screen */}
      <rect x="27" y="25" width="14" height="9" rx="2" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
      {/* Radiating GPS Geo-Trigger Waves */}
      <circle cx="50" cy="18" r="3.5" fill="#f59e0b" />
      <path d="M44 12C48 10 54 12 56 17" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
      <path d="M42 8C48 5 57 9 60 16" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

export default function HomePage() {
  const [inGeoFence, setInGeoFence] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setInGeoFence((prev) => !prev);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleDownloadApk = () => {
    const link = document.createElement('a');
    link.href = '/ADONGO-Kiosk-Player.apk';
    link.setAttribute('download', 'ADONGO-Kiosk-Player.apk');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Header with ADONGO Monogram + 6 Exact Buttons */}
      <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <AdongoMonogram className="w-10 h-10" />
            <div className="leading-tight">
              <span className="text-lg font-extrabold tracking-wide text-white block">ADONGO</span>
              <span className="text-[10px] text-emerald-400 font-medium tracking-wider uppercase">
                adongo.store
              </span>
            </div>
          </Link>

          <nav className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-white hover:bg-slate-700 transition"
            >
              <Home className="w-4 h-4 text-emerald-400" />
              Home
            </Link>
            <Link
              href="/admin-login"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/80 text-amber-300 hover:bg-slate-700 transition"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin Login
            </Link>
            <Link
              href="/franchise-login"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/80 text-sky-300 hover:bg-slate-700 transition"
            >
              <Building2 className="w-4 h-4" />
              Franchise Login
            </Link>
            <Link
              href="/client-login"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800/80 text-emerald-300 hover:bg-slate-700 transition"
            >
              <UserCheck className="w-4 h-4" />
              Client Login
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold transition"
            >
              <UserPlus className="w-4 h-4" />
              New Registration / Sign Up
            </Link>
            <button
              onClick={handleDownloadApk}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-slate-950 font-semibold transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download App
            </button>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-12 text-center">
        <AdongoMonogram className="w-20 h-20 mb-4 shadow-lg shadow-emerald-500/20 rounded-2xl" />
        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          ADONGO Digital Advertisement
        </h1>
        <p className="mt-3 text-lg sm:text-2xl font-semibold text-emerald-400">
          &ldquo;Grow Up Your Business With Us&rdquo;
        </p>

        {/* Interactive Animated City Map & Geo-Fence Visual */}
        <div className="mt-10 w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <MapPin className="w-4 h-4 text-emerald-400" />
              Live City Map Geo-Fence Simulation
            </span>
            <span
              className={`px-2.5 py-1 rounded-full font-semibold ${
                inGeoFence
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {inGeoFence ? 'Geo-Fence Triggered: Playing Local Ad' : 'Standard Playlist Loop'}
            </span>
          </div>

          <div className="relative h-52 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
            {/* Map Grid Background */}
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
                backgroundSize: '32px 32px',
              }}
            />
            {/* Road */}
            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-8 bg-slate-800/80 border-y border-dashed border-slate-600" />

            {/* Geo-Fence Radius Circle */}
            <div
              className={`absolute right-10 sm:right-20 w-36 h-36 rounded-full border-2 flex items-center justify-center transition-all duration-700 ${
                inGeoFence
                  ? 'border-emerald-400 bg-emerald-500/15 scale-105'
                  : 'border-amber-500/50 bg-amber-500/5'
              }`}
            >
              <span className="text-[11px] font-semibold text-amber-300 mt-20">
                Geo-Fence Zone (200m–1km)
              </span>
            </div>

            {/* Moving E-Rickshaw Digital Screen */}
            <div
              className={`relative z-10 flex items-center gap-2 px-3 py-2 rounded-lg border shadow-lg transition-all duration-1000 ${
                inGeoFence
                  ? 'translate-x-20 sm:translate-x-36 bg-emerald-500 text-slate-950 border-white font-bold'
                  : '-translate-x-20 sm:-translate-x-36 bg-sky-500 text-slate-950 border-sky-200 font-bold'
              }`}
            >
              <Radio className="w-4 h-4 animate-pulse" />
              <span className="text-xs">
                {inGeoFence ? 'LIVE AD: 20% OFF NEARBY!' : 'ADONGO LED Screen'}
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Footer / Help Desk */}
      <footer className="border-t border-slate-800 bg-slate-900/80 py-8 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-base font-bold text-white mb-4 text-center sm:text-left">
            Help Desk &amp; Contact Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="flex items-start gap-2.5">
              <Mail className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-400">Email</p>
                <a
                  href="mailto:info@adongo.store"
                  className="font-semibold text-white hover:text-emerald-400"
                >
                  info@adongo.store
                </a>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Phone className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-400">Contact (Click-to-WhatsApp)</p>
                <a
                  href="https://wa.me/919419050327"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-white hover:text-sky-400"
                >
                  9419050327
                </a>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-400">Working Hours</p>
                <p className="font-semibold text-white">9:00 AM - 5:00 PM</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <CalendarOff className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-400">Holiday Note</p>
                <p className="font-semibold text-white">
                  Saturday &amp; Sunday Off. All Government and Festival Holidays Applicable.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-slate-800 text-center text-xs text-slate-500 "suppressHydrationWarning={true}>
           © 2026 ADONGO Digital Advertisement (adongo.store)
          </div>
        </div>
      </footer>
    </div>
  );
}