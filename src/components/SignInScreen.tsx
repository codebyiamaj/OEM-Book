import { useState } from 'react';
import { ArrowRight, FileSpreadsheet, Search, ShieldCheck } from 'lucide-react';
import type { ThemeMode } from '../lib/theme';
import { BrandMark } from './BrandMark';
import { ThemeToggle } from './ThemeToggle';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  error: string | null;
  themeMode: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
}

const HERO_IMAGE = '/src/assets/images/oem_industrial_studio_1798799673328.jpg';

export function SignInScreen({
  onSignIn,
  signingIn,
  error,
  themeMode,
  onThemeChange,
}: SignInScreenProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] flex flex-col transition-colors duration-200">
      <header className="h-16 px-6 md:px-10 border-b border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] flex items-center justify-between gap-8 transition-colors duration-200">
        <span className="group inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-default">
          <BrandMark size="md" />
          <span>OEMBook</span>
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm text-[#475569] dark:text-[#94A3B8]">
          <a href="#workflow" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0">
            Workflow
          </a>
          <a href="#formats" className="hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0">
            Import Formats
          </a>
        </nav>
        <button
          type="button"
          onClick={onSignIn}
          disabled={signingIn}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          {signingIn ? 'Signing in...' : 'Sign in'}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10 md:py-16 bg-arch-grid ambient-aura">
        <div className="w-full max-w-[1160px] grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between py-2">
            <div className="animate-fade-up">
              <h1
                className="font-display text-[clamp(2.1rem,3.6vw,3.25rem)] font-bold leading-[1.1] tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
                style={{ textWrap: 'balance' }}
              >
                Every OEM contact detail, right in your pocket.
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#475569] dark:text-[#94A3B8] max-w-[54ch]">
                OEMBook keeps your entire supplier and manufacturer contact book organized — OEM
                name, phone number, company, and products sold. Search instantly, edit inline, and
                export clean CSV files whenever you need them.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F] dark:focus-visible:outline-[#60A5FA]"
                >
                  <span>{signingIn ? 'Connecting Google account...' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Private to your account · Saved to the cloud
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-5 max-w-lg px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/40 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg"
                >
                  {error}
                </div>
              )}
            </div>

            <div
              id="workflow"
              className="mt-12 pt-8 border-t border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-1 sm:grid-cols-3 gap-6 animate-fade-up"
              style={{ animationDelay: '90ms' }}
            >
              <div className="transition-transform duration-200 hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  <FileSpreadsheet className="w-4 h-4 text-[#1E3A5F] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                  <span>Single or bulk upload</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                  Add contacts one by one, drop a CSV file, or paste rows straight from Excel and Sheets.
                </p>
              </div>
              <div className="transition-transform duration-200 hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Search className="w-4 h-4 text-[#1E3A5F] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                  <span>Fast lookup & grouping</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                  Search right from your home page by company, product, or OEM name with instant copy.
                </p>
              </div>
              <div id="formats" className="transition-transform duration-200 hover:-translate-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  <ShieldCheck className="w-4 h-4 text-[#1E3A5F] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
                  <span>Private & persistent</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#64748B] dark:text-[#94A3B8]">
                  Every directory record is scoped strictly to your signed-in Google account.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 animate-fade-up" style={{ animationDelay: '120ms' }}>
            <div className="relative h-full min-h-[320px] lg:min-h-[480px] rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] group shadow-xs">
              {!imageFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Minimalist architectural atrium representing precision OEM manufacturing operations"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#EEF2F7] via-[#E2E8F0] to-[#CBD5E1] dark:from-[#0F172A] dark:via-[#1E293B] dark:to-[#0B1120] flex items-center justify-center p-8">
                  <div className="text-center flex flex-col items-center gap-3">
                    <BrandMark size="lg" animated />
                    <p className="font-display text-lg font-semibold text-[#1E3A5F] dark:text-[#60A5FA]">OEMBook</p>
                    <p className="text-sm text-[#475569] dark:text-[#94A3B8]">Name · Number · Company · Product</p>
                  </div>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/45 to-transparent p-6">
                <p className="text-sm font-medium text-white">
                  Built for procurement, sales, and engineering teams
                </p>
                <p className="mt-1 text-xs text-white/80">
                  Name · Phone Number · Company · Product
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="px-6 md:px-10 py-4 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B] dark:text-[#94A3B8] transition-colors duration-200">
        <span>OEMBook · Name · Number · Company · Product</span>
        <div className="w-full sm:w-[220px]">
          <ThemeToggle mode={themeMode} onChange={onThemeChange} compact />
        </div>
      </footer>
    </div>
  );
}
