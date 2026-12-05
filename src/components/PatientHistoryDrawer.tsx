import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  Clock,
  FileDown,
  History,
  MessageCircle,
  Printer,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { triggerHaptic } from '../lib/haptics';
import {
  downloadPrescriptionPdf,
  sharePrescriptionPdfOnWhatsApp,
  type PdfWhatsAppResult,
} from '../lib/pdfPrescription';
import { buildWhatsAppPrescriptionUrl, formatDisplayDate } from '../lib/whatsapp';
import type { ClinicProfile, PatientVisit } from '../types/clinic';

interface PatientHistoryDrawerProps {
  clinic: ClinicProfile;
  targetVisit: PatientVisit | null;
  allVisits: PatientVisit[];
  onClose: () => void;
  onPrintPrescription: (visit: PatientVisit) => void;
  onBookFollowUp?: (visit: PatientVisit) => void;
}

export function PatientHistoryDrawer({
  clinic,
  targetVisit,
  allVisits,
  onClose,
  onPrintPrescription,
  onBookFollowUp,
}: PatientHistoryDrawerProps) {
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [pdfNotice, setPdfNotice] = useState<PdfWhatsAppResult | null>(null);

  const patientVisits = useMemo(() => {
    if (!targetVisit) return [];

    const targetName = targetVisit.patientName.trim().toLowerCase();
    const targetPhone = `${targetVisit.countryCode}${targetVisit.whatsappNumber}`;

    const matched = allVisits.filter((v) => {
      const sameName = v.patientName.trim().toLowerCase() === targetName;
      const samePhone = `${v.countryCode}${v.whatsappNumber}` === targetPhone;
      return (samePhone && sameName) || sameName;
    });

    return matched.sort((a, b) => {
      const dateCmp = a.visitDate.localeCompare(b.visitDate);
      const tokenCmp = a.tokenNumber - b.tokenNumber;
      const asc = dateCmp !== 0 ? dateCmp : tokenCmp;
      return sortOrder === 'oldest' ? asc : -asc;
    });
  }, [targetVisit, allVisits, sortOrder]);

  return (
    <AnimatePresence>
      {targetVisit && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Visit history for ${targetVisit.patientName}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
                  <History className="w-4 h-4 shrink-0" />
                  <span>Patient Visit History</span>
                </div>
                <h2 className="mt-1 font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                  {targetVisit.patientName}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {targetVisit.age} yrs · {targetVisit.gender} ·{' '}
                  <span className="font-mono-tabular">
                    {targetVisit.countryCode} {targetVisit.whatsappNumber}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close patient history"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sub-bar with total visits & chronological sort toggle */}
            <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600">
                <span className="font-mono-tabular font-bold text-slate-900">
                  {patientVisits.length}
                </span>{' '}
                {patientVisits.length === 1 ? 'visit recorded' : 'visits recorded'}
              </p>
              <div className="flex items-center gap-2">
                {onBookFollowUp && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('medium');
                      onBookFollowUp(targetVisit);
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Book Follow-Up</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <ArrowDownUp className="w-3.5 h-3.5 text-sky-700" />
                  <span>{sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}</span>
                </button>
              </div>
            </div>

            {pdfNotice && pdfNotice.mode === 'downloaded' && (
              <div className="px-5 sm:px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-xs text-emerald-900">
                <span className="truncate">
                  PDF downloaded: {pdfNotice.fileName}
                </span>
                <a
                  href={pdfNotice.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline shrink-0"
                >
                  Open WhatsApp
                </a>
              </div>
            )}

            {/* Chronological Visit List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {patientVisits.map((visit) => {
                const isCurrent = visit.id === targetVisit.id;
                return (
                  <article key={visit.id} className="p-5 sm:px-6 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-slate-900">
                            {formatDisplayDate(visit.visitDate)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono-tabular text-xs font-semibold text-sky-700">
                            {visit.tokenFormatted}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono-tabular text-[11px] text-slate-500">
                            {visit.visitId}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-sky-700">
                              (Selected)
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                          visit.status === 'completed'
                            ? 'text-emerald-700'
                            : 'text-sky-700'
                        }`}
                      >
                        {visit.status === 'completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {visit.status === 'completed' ? 'Completed' : 'Waiting'}
                        </span>
                      </span>
                    </div>

                    <div className="text-xs sm:text-sm space-y-2">
                      {(visit.vitals?.bp ||
                        visit.vitals?.temp ||
                        visit.vitals?.weight ||
                        visit.vitals?.spo2 ||
                        typeof visit.consultationFee === 'number') && (
                        <p className="text-xs font-mono-tabular text-slate-600">
                          {[
                            visit.vitals?.bp ? `BP ${visit.vitals.bp}` : '',
                            visit.vitals?.temp ? `Temp ${visit.vitals.temp}` : '',
                            visit.vitals?.weight ? `Wt ${visit.vitals.weight}` : '',
                            visit.vitals?.spo2 ? `SpO2 ${visit.vitals.spo2}` : '',
                            typeof visit.consultationFee === 'number'
                              ? `Fee ₹${visit.consultationFee} (${visit.paymentStatus || 'Paid'})`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}

                      <div>
                        <p className="text-[11px] font-semibold text-slate-500">
                          Chief Complaint
                        </p>
                        <p className="text-slate-800 mt-0.5">{visit.symptoms}</p>
                      </div>

                      {visit.status === 'completed' && (
                        <>
                          <div>
                            <p className="text-[11px] font-semibold text-emerald-700">
                              Diagnosis
                            </p>
                            <p className="font-semibold text-slate-900 mt-0.5">
                              {visit.diagnosis}
                            </p>
                          </div>

                          {visit.medicines.length > 0 && (
                            <div>
                              <p className="text-[11px] font-semibold text-slate-500 mb-1">
                                Prescribed Medicines ({visit.medicines.length})
                              </p>
                              <ul className="space-y-1.5 border border-slate-200 rounded-xl p-3 bg-slate-50/70">
                                {visit.medicines.map((med, idx) => (
                                  <li
                                    key={idx}
                                    className="text-xs flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"
                                  >
                                    <span className="font-semibold text-slate-900">
                                      {idx + 1}. {med.name}
                                    </span>
                                    <span className="font-mono-tabular text-slate-600">
                                      {med.dosage} · {med.duration}
                                      {med.instructions ? ` · ${med.instructions}` : ''}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {visit.doctorNotes.trim() && (
                            <div>
                              <p className="text-[11px] font-semibold text-slate-500">
                                Advice / Notes
                              </p>
                              <p className="text-xs text-slate-700 mt-0.5 whitespace-pre-line">
                                {visit.doctorNotes}
                              </p>
                            </div>
                          )}

                          {visit.followUpDate && (
                            <p className="text-xs font-semibold text-sky-800">
                              Next Follow-Up:{' '}
                              <span className="font-mono-tabular">
                                {formatDisplayDate(visit.followUpDate)}
                              </span>
                            </p>
                          )}

                          <div className="pt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                triggerHaptic('medium');
                                const res = await sharePrescriptionPdfOnWhatsApp(visit, clinic);
                                setPdfNotice(res);
                                triggerHaptic('success');
                              }}
                              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>PDF WhatsApp</span>
                            </button>
                            <a
                              href={buildWhatsAppPrescriptionUrl(visit, clinic)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Text WA</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => downloadPrescriptionPdf(visit, clinic)}
                              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <FileDown className="w-3.5 h-3.5 text-sky-700" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintPrescription(visit)}
                              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5 text-sky-700" />
                              <span>Print A4</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
