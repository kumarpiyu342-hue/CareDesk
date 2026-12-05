import { useMemo, useState } from 'react';
import {
  FileDown,
  FileText,
  History,
  MessageCircle,
  Printer,
  RotateCcw,
  Search,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';
import {
  downloadPrescriptionPdf,
  sharePrescriptionPdfOnWhatsApp,
  type PdfWhatsAppResult,
} from '../lib/pdfPrescription';
import { buildWhatsAppPrescriptionUrl, formatDisplayDate } from '../lib/whatsapp';
import type { ClinicProfile, PatientVisit } from '../types/clinic';

interface PuranaParchaViewProps {
  clinic: ClinicProfile;
  visits: PatientVisit[];
  visitsLoading: boolean;
  onPrintPrescription: (visit: PatientVisit) => void;
  onOpenPatientHistory: (visit: PatientVisit) => void;
  onBookFollowUp: (visit: PatientVisit) => void;
  onRepeatRxInDoctorPad: (visit: PatientVisit) => void;
}

export function PuranaParchaView({
  clinic,
  visits,
  visitsLoading,
  onPrintPrescription,
  onOpenPatientHistory,
  onBookFollowUp,
  onRepeatRxInDoctorPad,
}: PuranaParchaViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'completed' | 'all'>('completed');
  const [pdfBanner, setPdfBanner] = useState<PdfWhatsAppResult | null>(null);
  const [sharingVisitId, setSharingVisitId] = useState<string | null>(null);

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digitsOnlyQuery = q.replace(/\D/g, '');
    return visits
      .filter((v) => {
        if (statusFilter === 'completed' && v.status !== 'completed') return false;
        if (dateFilter && v.visitDate !== dateFilter) return false;
        if (!q) return true;
        const normalizedPhone = `${v.countryCode || ''}${v.whatsappNumber || ''}`.replace(
          /\D/g,
          ''
        );
        const matchesDigits =
          digitsOnlyQuery.length >= 2 &&
          (v.whatsappNumber.includes(digitsOnlyQuery) ||
            normalizedPhone.includes(digitsOnlyQuery));
        return (
          v.patientName.toLowerCase().includes(q) ||
          v.whatsappNumber.includes(q) ||
          matchesDigits ||
          v.visitId.toLowerCase().includes(q) ||
          v.diagnosis.toLowerCase().includes(q) ||
          v.symptoms.toLowerCase().includes(q) ||
          v.tokenFormatted.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const d = b.visitDate.localeCompare(a.visitDate);
        if (d !== 0) return d;
        return b.tokenNumber - a.tokenNumber;
      });
  }, [visits, searchQuery, dateFilter, statusFilter]);

  async function handlePdfWhatsApp(visit: PatientVisit) {
    triggerHaptic('medium');
    setSharingVisitId(visit.id);
    try {
      const res = await sharePrescriptionPdfOnWhatsApp(visit, clinic);
      setPdfBanner(res);
      triggerHaptic('success');
    } finally {
      setSharingVisitId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
              Past Prescriptions Archive
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Search any past patient by name, mobile, visit ID, or diagnosis across all dates
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setStatusFilter('completed')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                statusFilter === 'completed'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Completed Rx
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Visits
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search past prescriptions by patient name or phone number"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by patient name or phone number (e.g. Aarav, 9876543210)..."
              className="w-full min-h-[44px] pl-10 pr-10 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-4 flex items-center gap-2">
            <input
              type="date"
              aria-label="Filter by visit date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                All Dates
              </button>
            )}
          </div>
        </div>

        {pdfBanner && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-900">
                {pdfBanner.mode === 'shared'
                  ? `Shared PDF: ${pdfBanner.fileName}`
                  : `PDF Downloaded (${pdfBanner.fileName}) — attach it in WhatsApp`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {pdfBanner.mode === 'downloaded' && (
                <a
                  href={pdfBanner.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Open WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setPdfBanner(null)}
                className="p-1.5 text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {visitsLoading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredVisits.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {searchQuery.trim()
                ? `No prescriptions found for "${searchQuery.trim()}"`
                : 'No past prescriptions found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try another patient name or phone number, or clear the filters.
            </p>
            {(searchQuery.trim() || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDateFilter('');
                }}
                className="mt-4 min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Clear Search &amp; Filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredVisits.slice(0, 80).map((visit) => (
              <article
                key={visit.id}
                className="p-4 sm:px-6 sm:py-5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-tabular font-bold text-sky-800">
                        {formatDisplayDate(visit.visitDate)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-bold text-slate-700">
                        {visit.tokenFormatted}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{visit.visitId}</span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenPatientHistory(visit)}
                        className="text-left text-base font-bold text-slate-900 hover:text-sky-700 hover:underline cursor-pointer"
                      >
                        {visit.patientName}
                      </button>
                      <span className="text-xs text-slate-500">
                        {visit.age}y · {visit.gender} ·{' '}
                        <span className="font-mono-tabular">
                          {visit.countryCode} {visit.whatsappNumber}
                        </span>
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700">
                      <span className="font-semibold text-emerald-700">
                        {visit.status === 'completed' ? 'Diagnosis: ' : 'Complaint: '}
                      </span>
                      {visit.status === 'completed' ? visit.diagnosis : visit.symptoms}
                    </p>

                    {visit.medicines.length > 0 && (
                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">Rx: </span>
                        {visit.medicines
                          .map((m) => `${m.name} (${m.dosage}, ${m.duration})`)
                          .join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onBookFollowUp(visit)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Book Follow-Up</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenPatientHistory(visit)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-sky-700" />
                      <span>All History</span>
                    </button>

                    {visit.status === 'completed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onRepeatRxInDoctorPad(visit)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Repeat Rx</span>
                        </button>
                        <button
                          type="button"
                          disabled={sharingVisitId === visit.id}
                          onClick={() => void handlePdfWhatsApp(visit)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>
                            {sharingVisitId === visit.id ? 'Preparing PDF...' : 'PDF WhatsApp'}
                          </span>
                        </button>
                        <a
                          href={buildWhatsAppPrescriptionUrl(visit, clinic)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Text WA</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('light');
                            downloadPrescriptionPdf(visit, clinic);
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5 text-sky-700" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintPrescription(visit)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-sky-700" />
                          <span>Print A4</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
