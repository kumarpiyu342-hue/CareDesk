import { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Volume2, X } from 'lucide-react';
import { ringClinicGhanti } from '../lib/ghanti';
import { formatDisplayDate, getTodayDateKey } from '../lib/whatsapp';
import type { ClinicProfile, PatientVisit } from '../types/clinic';

interface WaitingRoomTvDisplayProps {
  clinic: ClinicProfile;
  visits: PatientVisit[];
  open: boolean;
  onClose: () => void;
}

export function WaitingRoomTvDisplay({
  clinic,
  visits,
  open,
  onClose,
}: WaitingRoomTvDisplayProps) {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    })
  );
  const lastAnnouncedAtRef = useRef<number | undefined>(clinic.lastCalledAt);

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    }, 15000);
    return () => clearInterval(timer);
  }, [open]);

  const todayKey = getTodayDateKey();

  const { nowServing, upNext, recentlyCompleted } = useMemo(() => {
    const todayVisits = visits
      .filter((v) => v.visitDate === todayKey)
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    const waiting = todayVisits.filter((v) => v.status === 'waiting');
    const calledWaiting = clinic.lastCalledVisitId
      ? waiting.find((v) => v.id === clinic.lastCalledVisitId)
      : undefined;
    const spotlight = calledWaiting || waiting[0] || null;
    const restWaiting = spotlight
      ? waiting.filter((v) => v.id !== spotlight.id).slice(0, 6)
      : waiting.slice(1, 7);
    const completed = todayVisits.filter((v) => v.status === 'completed').slice().reverse();

    return {
      nowServing: spotlight,
      upNext: restWaiting,
      recentlyCompleted: completed.slice(0, 4),
    };
  }, [visits, todayKey, clinic.lastCalledVisitId]);

  // Auto-ring reception ghanti on TV Display when a token is called
  useEffect(() => {
    if (!open) return;
    if (
      clinic.lastCalledAt &&
      clinic.lastCalledAt !== lastAnnouncedAtRef.current &&
      nowServing
    ) {
      lastAnnouncedAtRef.current = clinic.lastCalledAt;
      ringClinicGhanti({
        tokenNumber: nowServing.tokenNumber,
        patientName: nowServing.patientName,
        doctorName: clinic.doctorName,
        speak: true,
      });
    }
  }, [open, clinic.lastCalledAt, clinic.doctorName, nowServing]);

  if (!open) return null;

  function announceCurrentToken() {
    if (!nowServing) return;
    ringClinicGhanti({
      tokenNumber: nowServing.tokenNumber,
      patientName: nowServing.patientName,
      doctorName: clinic.doctorName,
      speak: true,
    });
  }

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10 overflow-y-auto">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <p className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            {clinic.clinicName}
          </p>
          <p className="text-sm text-slate-400 mt-1">
            {clinic.doctorName} · {clinic.doctorQualifications}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="font-mono-tabular text-2xl sm:text-3xl font-bold text-sky-400">
              {clockText}
            </p>
            <p className="text-xs text-slate-400 font-mono-tabular">
              {formatDisplayDate(todayKey)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit TV Display"
            className="min-h-[48px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold cursor-pointer"
          >
            <X className="w-5 h-5" />
            <span>Exit TV</span>
          </button>
        </div>
      </header>

      {/* Center Display Grid */}
      <main className="my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Now Serving Spotlight */}
        <section className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-8 sm:p-12 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm sm:text-base font-semibold tracking-wide text-emerald-400 inline-flex items-center gap-2">
              <BellRing className="w-4 h-4" />
              <span>Now Serving / Next in Cabin</span>
            </p>
            {nowServing && (
              <button
                type="button"
                onClick={announceCurrentToken}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>Ring Bell &amp; Announce</span>
              </button>
            )}
          </div>

          {nowServing ? (
            <div className="my-10">
              <p className="font-mono-tabular text-7xl sm:text-8xl font-extrabold tracking-tight text-white">
                {nowServing.tokenFormatted}
              </p>
              <p className="mt-4 font-display text-3xl sm:text-4xl font-bold text-sky-300">
                {nowServing.patientName}
              </p>
              <p className="mt-2 text-base text-slate-400">
                Please proceed to {clinic.doctorName}&apos;s consultation room
              </p>
            </div>
          ) : (
            <div className="my-12">
              <p className="font-display text-3xl sm:text-4xl font-bold text-slate-300">
                No Patients Waiting
              </p>
              <p className="mt-2 text-base text-slate-500">
                New registrations from the front desk will appear here automatically.
              </p>
            </div>
          )}

          <p className="text-xs text-slate-500">{clinic.clinicTimings}</p>
        </section>

        {/* Up Next Queue + Recently Completed */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex-1">
            <h2 className="font-display text-lg font-bold text-slate-200 pb-4 border-b border-slate-800">
              Up Next in Queue ({upNext.length})
            </h2>
            {upNext.length === 0 ? (
              <p className="py-8 text-sm text-slate-500">No additional patients waiting.</p>
            ) : (
              <div className="divide-y divide-slate-800">
                {upNext.map((visit) => (
                  <div
                    key={visit.id}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <span className="font-display text-lg font-semibold text-white truncate">
                      {visit.patientName}
                    </span>
                    <span className="font-mono-tabular text-xl font-bold text-sky-400 shrink-0">
                      {visit.tokenFormatted}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {recentlyCompleted.length > 0 && (
            <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6">
              <h2 className="font-display text-sm font-bold text-slate-400 pb-3 border-b border-slate-800">
                Recently Completed
              </h2>
              <div className="mt-3 flex flex-wrap gap-3">
                {recentlyCompleted.map((v) => (
                  <span
                    key={v.id}
                    className="font-mono-tabular text-sm font-semibold text-emerald-400"
                  >
                    {v.tokenFormatted} · {v.patientName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>

      <footer className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>{clinic.clinicAddress}</span>
        <span className="font-mono-tabular">Helpline: {clinic.clinicPhone}</span>
      </footer>
    </div>
  );
}
