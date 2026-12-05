import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';

interface ClinicAuthGateProps {
  onSignIn: () => Promise<void>;
  authError: string | null;
}

export function ClinicAuthGate({ onSignIn, authError }: ClinicAuthGateProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <span className="font-display text-xl font-bold tracking-tight text-slate-900">
          CareDesk
        </span>
        <span className="text-xs font-medium text-slate-500">
          Paperless OPD Workflow
        </span>
      </header>

      <main className="max-w-5xl w-full mx-auto my-auto py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-semibold tracking-wide text-sky-700">
            Outpatient Clinic Operating System
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Zero-paper patient flow from front desk to digital prescription.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Register walk-in patients in seconds, sync live token queues straight to the
            doctor&apos;s consultation pad, and deliver WhatsApp summaries or A4 prescriptions immediately.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-3 border-t border-slate-200">
            <div>
              <p className="font-mono-tabular text-xs font-semibold text-sky-700">01. Reception</p>
              <p className="mt-1 text-sm font-medium text-slate-900">Instant Token Queue</p>
              <p className="mt-0.5 text-xs text-slate-500">Daily #001 sequencing &amp; triage</p>
            </div>
            <div>
              <p className="font-mono-tabular text-xs font-semibold text-sky-700">02. Doctor Pad</p>
              <p className="mt-1 text-sm font-medium text-slate-900">Mobile Rx Builder</p>
              <p className="mt-0.5 text-xs text-slate-500">Diagnosis, dosages &amp; notes</p>
            </div>
            <div>
              <p className="font-mono-tabular text-xs font-semibold text-emerald-700">03. Dispatch</p>
              <p className="mt-1 text-sm font-medium text-slate-900">WhatsApp &amp; A4 Print</p>
              <p className="mt-0.5 text-xs text-slate-500">1-tap patient delivery</p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-100 text-sky-700 flex items-center justify-center mb-5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Sign in to Clinic Workspace
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Use your clinic Google account to sync the live patient queue across reception
              desks and doctor tablets in real time.
            </p>

            {authError && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void onSignIn()}
              className="mt-6 w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 active:scale-[0.99] text-white text-sm font-semibold transition-all cursor-pointer"
            >
              <span>Continue with Google</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Real-time Firestore sync enabled. Sign in with the same account on multiple
                devices or add staff UIDs in Clinic Settings.
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-slate-400">
        CareDesk Clinical Queue &amp; Prescription System
      </footer>
    </div>
  );
}
