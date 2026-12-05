import { useState } from 'react';
import { FileDown, MessageCircle, Printer, Share2, X } from 'lucide-react';
import {
  downloadPrescriptionPdf,
  sharePrescriptionPdfOnWhatsApp,
  type PdfWhatsAppResult,
} from '../lib/pdfPrescription';
import { formatDisplayDate } from '../lib/whatsapp';
import type { ClinicProfile, PatientVisit } from '../types/clinic';

interface PrescriptionPrintSheetProps {
  clinic: ClinicProfile;
  visit: PatientVisit | null;
  onClose: () => void;
}

function PrescriptionPaper({
  clinic,
  visit,
}: {
  clinic: ClinicProfile;
  visit: PatientVisit;
}) {
  const vitalsItems = [
    visit.vitals?.bp ? `BP: ${visit.vitals.bp}` : '',
    visit.vitals?.temp ? `Temp: ${visit.vitals.temp}` : '',
    visit.vitals?.weight ? `Weight: ${visit.vitals.weight}` : '',
    visit.vitals?.spo2 ? `SpO2: ${visit.vitals.spo2}` : '',
  ].filter(Boolean);

  return (
    <article className="bg-white text-slate-900 w-full max-w-[210mm] mx-auto p-6 sm:p-10 border border-slate-300 print:border-none print:p-0 print:max-w-none flex flex-col justify-between min-h-[260mm]">
      <div>
        {/* Clinic & Doctor Header */}
        <header className="pb-5 border-b-2 border-slate-900 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              {clinic.clinicName}
            </h1>
            <p className="mt-1 text-xs text-slate-600 max-w-md leading-relaxed">
              {clinic.clinicAddress}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 font-mono-tabular">
              Helpline: {clinic.clinicPhone}
            </p>
          </div>
          <div className="sm:text-right shrink-0">
            <p className="font-display text-base font-bold text-slate-900">
              {clinic.doctorName}
            </p>
            <p className="text-xs font-medium text-slate-700 mt-0.5">
              {clinic.doctorQualifications}
            </p>
            <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
              Reg. No: {clinic.registrationNumber}
            </p>
          </div>
        </header>

        {/* Patient Bio Grid Box */}
        <section className="mt-5 border border-slate-300 rounded-lg overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-300">
            <div className="p-3 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-semibold text-slate-500">Patient Name</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{visit.patientName}</p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-slate-500">Age / Gender</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {visit.age} yrs / {visit.gender}
              </p>
            </div>
            <div className="p-3">
              <p className="text-[11px] font-semibold text-slate-500">Token Number</p>
              <p className="mt-0.5 text-sm font-bold font-mono-tabular text-slate-900">
                {visit.tokenFormatted}
              </p>
            </div>
            <div className="p-3 col-span-2 sm:col-span-1">
              <p className="text-[11px] font-semibold text-slate-500">Date &amp; Visit ID</p>
              <p className="mt-0.5 text-xs font-semibold text-slate-900">
                {formatDisplayDate(visit.visitDate)}
              </p>
              <p className="text-[11px] font-mono-tabular text-slate-600">{visit.visitId}</p>
            </div>
          </div>
          {vitalsItems.length > 0 && (
            <div className="px-3 py-2 bg-slate-50 border-t border-slate-300 text-xs font-mono-tabular text-slate-700">
              <span className="font-sans font-semibold text-slate-500 mr-2">Vitals:</span>
              {vitalsItems.join('   ·   ')}
            </div>
          )}
        </section>

        {/* Clinical Assessment & Diagnosis */}
        <section className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Chief Complaint</p>
            <p className="mt-1 text-xs sm:text-sm text-slate-800">{visit.symptoms}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Clinical Diagnosis</p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {visit.diagnosis || '—'}
            </p>
          </div>
        </section>

        {/* Rx Section */}
        <section className="mt-6">
          <div className="flex items-baseline gap-2.5 mb-3">
            <span className="font-serif text-3xl font-black italic text-slate-900 leading-none select-none">
              Rx
            </span>
            <h2 className="text-xs font-bold tracking-wide text-slate-600">
              Prescribed Medications
            </h2>
          </div>

          {visit.medicines.length === 0 ? (
            <p className="text-sm text-slate-500 italic py-4 border-y border-slate-200">
              No medications prescribed for this consultation.
            </p>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-[11px] font-bold text-slate-600">
                  <th className="py-2.5 px-3 w-10">#</th>
                  <th className="py-2.5 px-3">Medicine Name</th>
                  <th className="py-2.5 px-3">Dosage</th>
                  <th className="py-2.5 px-3">Duration</th>
                  <th className="py-2.5 px-3">Instructions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                {visit.medicines.map((med, idx) => (
                  <tr key={idx}>
                    <td className="py-3 px-3 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{med.name}</td>
                    <td className="py-3 px-3 font-mono-tabular font-medium text-slate-800">
                      {med.dosage}
                    </td>
                    <td className="py-3 px-3 text-slate-700">{med.duration}</td>
                    <td className="py-3 px-3 text-slate-600">{med.instructions || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Doctor Notes / Advice & Follow-up */}
        {(visit.doctorNotes.trim() || visit.followUpDate) && (
          <section className="mt-6 p-4 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2">
            {visit.doctorNotes.trim() && (
              <div>
                <p className="text-xs font-bold text-slate-700">Clinical Advice &amp; Notes</p>
                <p className="mt-1 text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  {visit.doctorNotes}
                </p>
              </div>
            )}
            {visit.followUpDate && (
              <p className="text-xs font-semibold text-slate-900 pt-1">
                Next Follow-Up Date:{' '}
                <span className="font-mono-tabular font-bold">
                  {formatDisplayDate(visit.followUpDate)}
                </span>
              </p>
            )}
          </section>
        )}
      </div>

      {/* Footer: Helpline / Timings, Fee Receipt & Doctor Signature Stamp */}
      <footer className="mt-12 pt-5 border-t-2 border-slate-900 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="text-xs text-slate-600 space-y-1">
          {typeof visit.consultationFee === 'number' && (
            <p className="font-mono-tabular font-semibold text-slate-900 pb-1">
              Fee Receipt: Rs. {visit.consultationFee} · {visit.paymentStatus || 'Paid'} (
              {visit.paymentMode || 'Cash'})
            </p>
          )}
          <p className="font-semibold text-slate-800">Clinic Timings &amp; Helpline</p>
          <p>{clinic.clinicTimings}</p>
          <p className="font-mono-tabular">Appointments &amp; Queries: {clinic.clinicPhone}</p>
        </div>

        <div className="sm:text-right">
          <div className="h-14 w-44 sm:ml-auto border-b border-dashed border-slate-400" />
          <p className="mt-1.5 text-xs font-bold text-slate-900">{clinic.doctorName}</p>
          <p className="text-[11px] text-slate-500">{clinic.doctorQualifications}</p>
        </div>
      </footer>
    </article>
  );
}

export function PrescriptionPrintSheet({
  clinic,
  visit,
  onClose,
}: PrescriptionPrintSheetProps) {
  const [sharingPdf, setSharingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<PdfWhatsAppResult | null>(null);

  if (!visit) return null;

  return (
    <>
      {/* Screen Preview Overlay (Hidden when printing) */}
      <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-3 sm:p-6">
        <div className="max-w-4xl mx-auto">
          <div className="sticky top-0 z-10 mb-4 bg-white border border-slate-200 rounded-2xl px-4 py-3 space-y-2 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  A4 Prescription Preview · {visit.tokenFormatted}
                </h2>
                <p className="text-xs text-slate-500">
                  {visit.patientName} · {visit.visitId}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={sharingPdf}
                  onClick={async () => {
                    setSharingPdf(true);
                    try {
                      const res = await sharePrescriptionPdfOnWhatsApp(visit, clinic);
                      setPdfNotice(res);
                    } finally {
                      setSharingPdf(false);
                    }
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{sharingPdf ? 'Preparing PDF...' : 'PDF WhatsApp'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadPrescriptionPdf(visit, clinic)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileDown className="w-4 h-4 text-sky-700" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print A4</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close print preview"
                  className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {pdfNotice && pdfNotice.mode === 'downloaded' && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <span>
                  PDF downloaded ({pdfNotice.fileName}) — open WhatsApp to attach.
                </span>
                <a
                  href={pdfNotice.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-emerald-800 underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Open WhatsApp</span>
                </a>
              </div>
            )}
          </div>

          <div className="shadow-xl rounded-xl overflow-hidden">
            <PrescriptionPaper clinic={clinic} visit={visit} />
          </div>
        </div>
      </div>

      {/* Dedicated Print-Only A4 Target */}
      <div className="hidden print-only-sheet">
        <PrescriptionPaper clinic={clinic} visit={visit} />
      </div>
    </>
  );
}
