import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  ChevronRight,
  FileDown,
  History,
  MessageCircle,
  Pill,
  Plus,
  Printer,
  Share2,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import { playNewPatientArrivalBell } from '../lib/ghanti';
import { triggerHaptic } from '../lib/haptics';
import {
  downloadPrescriptionPdf,
  sharePrescriptionPdfOnWhatsApp,
  type PdfWhatsAppResult,
} from '../lib/pdfPrescription';
import { buildWhatsAppPrescriptionUrl } from '../lib/whatsapp';
import {
  BUILT_IN_RX_TEMPLATES,
  EMPTY_VITALS,
  VALIDATION_LIMITS,
  type ClinicMedicine,
  type ClinicProfile,
  type ConsultationInput,
  type MedicineItem,
  type PatientVisit,
  type PatientVitals,
  type RxTemplate,
} from '../types/clinic';

interface DoctorConsultationPadProps {
  clinic: ClinicProfile;
  visits: PatientVisit[];
  visitsLoading: boolean;
  rxTemplates: RxTemplate[];
  clinicMedicines: ClinicMedicine[];
  selectedDate: string;
  onCompleteConsultation: (visitId: string, input: ConsultationInput) => Promise<void>;
  onCallPatientToken: (visit: PatientVisit, speak?: boolean) => Promise<void>;
  onSaveRxTemplate: (input: {
    name: string;
    diagnosis: string;
    medicines: MedicineItem[];
    doctorNotes: string;
  }) => Promise<void>;
  onDeleteRxTemplate: (templateId: string) => Promise<void>;
  onPrintPrescription: (visit: PatientVisit) => void;
  onSelectPatientHistory: (visit: PatientVisit) => void;
  onOpenMedicineList?: () => void;
  prefillRxDraft?: {
    diagnosis: string;
    medicines: MedicineItem[];
    doctorNotes: string;
  } | null;
  onClearPrefillRxDraft?: () => void;
}

const EMPTY_MEDICINE: MedicineItem = {
  name: '',
  dosage: '1-0-1',
  duration: '5 days',
  instructions: 'After food',
};

const COMMON_MEDICINES = [
  'Tab. Paracetamol 500mg',
  'Tab. Paracetamol 650mg',
  'Cap. Amoxicillin 500mg',
  'Tab. Azithromycin 500mg',
  'Tab. Pantoprazole 40mg',
  'Tab. Cetirizine 10mg',
  'Tab. Montelukast + Levocetirizine',
  'Tab. Ibuprofen 400mg',
  'Tab. Aceclofenac 100mg + Paracetamol 325mg',
  'Syp. Ambroxol 15mg/5ml',
  'Cap. Vitamin D3 60000 IU',
  'Tab. Metformin 500mg',
];

const DOSAGE_PRESETS = ['1-0-1', '1-0-0', '0-0-1', '1-1-1', '0-1-0', 'SOS'];

function addDaysToDateKey(days: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DoctorConsultationPad({
  clinic,
  visits,
  visitsLoading,
  rxTemplates,
  clinicMedicines,
  selectedDate,
  onCompleteConsultation,
  onCallPatientToken,
  onSaveRxTemplate,
  onDeleteRxTemplate,
  onPrintPrescription,
  onSelectPatientHistory,
  onOpenMedicineList,
  prefillRxDraft,
  onClearPrefillRxDraft,
}: DoctorConsultationPadProps) {
  const waitingQueue = useMemo(() => {
    return visits
      .filter((v) => v.visitDate === selectedDate && v.status === 'waiting')
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
  }, [visits, selectedDate]);

  const allTemplates = useMemo(
    () => [...rxTemplates, ...BUILT_IN_RX_TEMPLATES],
    [rxTemplates]
  );

  const [activeVisitId, setActiveVisitId] = useState<string | null>(null);
  const [mobilePadOpen, setMobilePadOpen] = useState(false);

  const [diagnosis, setDiagnosis] = useState('');
  const [medicines, setMedicines] = useState<MedicineItem[]>([{ ...EMPTY_MEDICINE }]);
  const [doctorNotes, setDoctorNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [vitals, setVitals] = useState<PatientVitals>({ ...EMPTY_VITALS });

  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [justCompletedVisit, setJustCompletedVisit] = useState<PatientVisit | null>(null);
  const [pdfNotice, setPdfNotice] = useState<PdfWhatsAppResult | null>(null);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [arrivalBellEnabled, setArrivalBellEnabled] = useState(true);
  const prevWaitingCountRef = useRef<number | null>(null);

  // Ring soft arrival ghanti when a new patient enters the waiting queue
  useEffect(() => {
    if (visitsLoading) return;
    if (prevWaitingCountRef.current === null) {
      prevWaitingCountRef.current = waitingQueue.length;
      return;
    }
    if (arrivalBellEnabled && waitingQueue.length > prevWaitingCountRef.current) {
      playNewPatientArrivalBell();
    }
    prevWaitingCountRef.current = waitingQueue.length;
  }, [waitingQueue.length, visitsLoading, arrivalBellEnabled]);

  const activeVisit = useMemo(
    () => waitingQueue.find((v) => v.id === activeVisitId) || null,
    [waitingQueue, activeVisitId]
  );

  useEffect(() => {
    if (!activeVisitId && waitingQueue.length > 0) {
      setActiveVisitId(waitingQueue[0].id);
    } else if (activeVisitId && !waitingQueue.some((v) => v.id === activeVisitId)) {
      setActiveVisitId(waitingQueue[0]?.id || null);
    }
  }, [waitingQueue, activeVisitId]);

  useEffect(() => {
    if (activeVisit) {
      setVitals({
        bp: activeVisit.vitals?.bp || '',
        temp: activeVisit.vitals?.temp || '',
        weight: activeVisit.vitals?.weight || '',
        spo2: activeVisit.vitals?.spo2 || '',
      });
    }
  }, [activeVisit?.id]);

  useEffect(() => {
    if (!prefillRxDraft) return;
    setDiagnosis(prefillRxDraft.diagnosis || '');
    setMedicines(
      prefillRxDraft.medicines.length > 0
        ? prefillRxDraft.medicines.map((m) => ({ ...m }))
        : [{ ...EMPTY_MEDICINE }]
    );
    setDoctorNotes(prefillRxDraft.doctorNotes || '');
    setFormError(null);
    setMobilePadOpen(true);
    triggerHaptic('medium');
    onClearPrefillRxDraft?.();
  }, [prefillRxDraft, onClearPrefillRxDraft]);

  function resetPadForm() {
    setDiagnosis('');
    setMedicines([{ ...EMPTY_MEDICINE }]);
    setDoctorNotes('');
    setFollowUpDate('');
    setSaveTplOpen(false);
    setNewTemplateName('');
    setFormError(null);
  }

  function handleSelectPatient(visit: PatientVisit) {
    setActiveVisitId(visit.id);
    setJustCompletedVisit(null);
    resetPadForm();
    setMobilePadOpen(true);
  }

  function handleApplyTemplate(tpl: RxTemplate) {
    setDiagnosis(tpl.diagnosis);
    setMedicines(
      tpl.medicines.length > 0
        ? tpl.medicines.map((m) => ({ ...m }))
        : [{ ...EMPTY_MEDICINE }]
    );
    setDoctorNotes(tpl.doctorNotes);
    setFormError(null);
  }

  async function handleSaveCustomTemplate() {
    setFormError(null);
    if (!newTemplateName.trim() || newTemplateName.trim().length < 2) {
      setFormError('Enter a template name (at least 2 characters).');
      return;
    }
    if (!diagnosis.trim()) {
      setFormError('Enter a diagnosis before saving this Rx as a template.');
      return;
    }
    setSavingTemplate(true);
    try {
      await onSaveRxTemplate({
        name: newTemplateName.trim(),
        diagnosis: diagnosis.trim(),
        medicines,
        doctorNotes: doctorNotes.trim(),
      });
      setSaveTplOpen(false);
      setNewTemplateName('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save Rx template.');
    } finally {
      setSavingTemplate(false);
    }
  }

  function handleAddMedicineRow() {
    if (medicines.length >= VALIDATION_LIMITS.medicinesMax) return;
    setMedicines((prev) => [...prev, { ...EMPTY_MEDICINE }]);
  }

  function handleQuickPickFromDawaiList(med: ClinicMedicine) {
    const picked: MedicineItem = {
      name: med.name,
      dosage: med.defaultDosage || '1-0-1',
      duration: med.defaultDuration || '5 days',
      instructions: med.defaultInstructions || 'After food',
    };
    setMedicines((prev) => {
      if (prev.length === 1 && !prev[0].name.trim()) {
        return [picked];
      }
      if (prev.length >= VALIDATION_LIMITS.medicinesMax) return prev;
      return [...prev, picked];
    });
  }

  function handleRemoveMedicineRow(index: number) {
    setMedicines((prev) => {
      if (prev.length === 1) return [{ ...EMPTY_MEDICINE }];
      return prev.filter((_, idx) => idx !== index);
    });
  }

  function handleMedicineChange(
    index: number,
    field: keyof MedicineItem,
    value: string
  ) {
    setMedicines((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  async function handleCompleteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVisit) return;
    setFormError(null);

    if (!diagnosis.trim()) {
      setFormError('Please enter a clinical diagnosis before completing consultation.');
      return;
    }

    const filledMedicines = medicines.filter((m) => m.name.trim().length > 0);
    setSubmitting(true);
    try {
      const payload: ConsultationInput = {
        diagnosis: diagnosis.trim(),
        medicines: filledMedicines.map((m) => ({
          name: m.name.trim(),
          dosage: m.dosage.trim() || '1-0-1',
          duration: m.duration.trim() || '5 days',
          instructions: m.instructions.trim(),
        })),
        doctorNotes: doctorNotes.trim(),
        followUpDate,
        vitals,
      };

      await onCompleteConsultation(activeVisit.id, payload);
      triggerHaptic('success');

      const completedSnapshot: PatientVisit = {
        ...activeVisit,
        status: 'completed',
        diagnosis: payload.diagnosis,
        medicines: payload.medicines,
        doctorNotes: payload.doctorNotes,
        followUpDate: payload.followUpDate,
        vitals: payload.vitals,
      };
      setJustCompletedVisit(completedSnapshot);
      resetPadForm();
      setMobilePadOpen(false);
    } catch (err) {
      triggerHaptic('warning');
      setFormError(err instanceof Error ? err.message : 'Failed to complete consultation.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {justCompletedVisit && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-900">
                  Consultation Completed · {justCompletedVisit.tokenFormatted}{' '}
                  {justCompletedVisit.patientName}
                </p>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Synced to Receptionist Desk. Ready for PDF WhatsApp or A4 print.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={sharingPdf}
                onClick={async () => {
                  setSharingPdf(true);
                  try {
                    const res = await sharePrescriptionPdfOnWhatsApp(justCompletedVisit, clinic);
                    setPdfNotice(res);
                  } finally {
                    setSharingPdf(false);
                  }
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{sharingPdf ? 'Generating PDF...' : 'PDF WhatsApp'}</span>
              </button>
              <a
                href={buildWhatsAppPrescriptionUrl(justCompletedVisit, clinic)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-100/60 text-emerald-900 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Text WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => downloadPrescriptionPdf(justCompletedVisit, clinic)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-100/50 text-emerald-900 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() => onPrintPrescription(justCompletedVisit)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-100/50 text-emerald-900 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print A4</span>
              </button>
            </div>
          </div>

          {pdfNotice && pdfNotice.mode === 'downloaded' && (
            <div className="p-2.5 rounded-xl bg-white border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                PDF saved ({pdfNotice.fileName}) — attach it in WhatsApp chat.
              </span>
              <a
                href={pdfNotice.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold underline text-emerald-800"
              >
                Open WhatsApp Chat
              </a>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Waiting Queue Column */}
        <aside
          className={`lg:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden ${
            mobilePadOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Waiting Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap a patient to open prescription pad
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setArrivalBellEnabled((prev) => !prev)}
                title={
                  arrivalBellEnabled
                    ? 'New patient arrival bell ON'
                    : 'New patient arrival bell muted'
                }
                aria-label="Toggle arrival bell"
                className={`min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border text-xs cursor-pointer ${
                  arrivalBellEnabled
                    ? 'bg-sky-50 border-sky-200 text-sky-700'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                {arrivalBellEnabled ? (
                  <Bell className="w-4 h-4" />
                ) : (
                  <BellOff className="w-4 h-4" />
                )}
              </button>
              <span className="font-mono-tabular text-sm font-bold text-sky-700">
                {waitingQueue.length}
              </span>
            </div>
          </div>

          {visitsLoading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : waitingQueue.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Stethoscope className="w-7 h-7 text-slate-300 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-800">Queue is clear</p>
              <p className="mt-1 text-xs text-slate-500">
                New patients registered at the Reception Desk will appear here immediately.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {waitingQueue.map((visit) => {
                const isSelected = activeVisit?.id === visit.id;
                return (
                  <div
                    key={visit.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectPatient(visit)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectPatient(visit);
                      }
                    }}
                    className={`w-full text-left p-4 sm:px-5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-sky-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`shrink-0 px-2.5 py-1.5 rounded-xl font-mono-tabular text-xs font-bold border ${
                          isSelected
                            ? 'bg-sky-700 text-white border-sky-700'
                            : 'bg-sky-50 text-sky-800 border-sky-200'
                        }`}
                      >
                        {visit.tokenFormatted}
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPatientHistory(visit);
                          }}
                          title="View previous visit summaries"
                          className="text-left text-sm font-semibold text-slate-900 hover:text-sky-700 hover:underline underline-offset-2 truncate max-w-full block cursor-pointer"
                        >
                          {visit.patientName}
                        </button>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {visit.age} yrs · {visit.gender}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                          {visit.symptoms}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Prescription Pad */}
        <section
          className={`lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden ${
            mobilePadOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {!activeVisit ? (
            <div className="px-6 py-16 text-center">
              <Stethoscope className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <h3 className="font-display text-base font-bold text-slate-900">
                No Active Patient Selected
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                Select a waiting patient from the queue to record diagnosis, prescribed
                medicines, and clinical advice.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleCompleteSubmit(e)}>
              {/* Mobile Back Bar + Patient Banner */}
              <div className="p-4 sm:p-6 bg-slate-50/70 border-b border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setMobilePadOpen(false)}
                    className="lg:hidden min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Queue ({waitingQueue.length})</span>
                  </button>
                  <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                    {activeVisit.visitId}
                  </span>
                </div>

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-1 rounded-lg bg-sky-700 text-white font-mono-tabular text-sm font-bold">
                        {activeVisit.tokenFormatted}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectPatientHistory(activeVisit)}
                        title="View previous visit summaries"
                        className="font-display text-lg sm:text-xl font-bold text-slate-900 hover:text-sky-700 hover:underline underline-offset-4 text-left cursor-pointer"
                      >
                        {activeVisit.patientName}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
                      {activeVisit.age} years · {activeVisit.gender} ·{' '}
                      <span className="font-mono-tabular">
                        {activeVisit.countryCode} {activeVisit.whatsappNumber}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('medium');
                        void onCallPatientToken(activeVisit, true);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <BellRing className="w-4 h-4" />
                      <span>Call Bell</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectPatientHistory(activeVisit)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                    >
                      <History className="w-4 h-4 text-sky-700" />
                      <span>Past Visits</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80">
                  <p className="text-xs font-semibold text-slate-500">
                    Chief Complaint &amp; Symptoms
                  </p>
                  <p className="mt-1 text-sm text-slate-900">{activeVisit.symptoms}</p>
                </div>

                {/* Vitals Check / Update Bar */}
                <div className="pt-2 border-t border-slate-200/80">
                  <p className="text-xs font-semibold text-slate-500 mb-2 inline-flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-sky-700" />
                    <span>Vitals (Editable)</span>
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      aria-label="Blood Pressure"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.bp}
                      onChange={(e) => setVitals((v) => ({ ...v, bp: e.target.value }))}
                      placeholder="BP (120/80)"
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      aria-label="Temperature"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.temp}
                      onChange={(e) => setVitals((v) => ({ ...v, temp: e.target.value }))}
                      placeholder="Temp (98.6 °F)"
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      aria-label="Weight"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.weight}
                      onChange={(e) => setVitals((v) => ({ ...v, weight: e.target.value }))}
                      placeholder="Weight (kg)"
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      aria-label="SpO2"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.spo2}
                      onChange={(e) => setVitals((v) => ({ ...v, spo2: e.target.value }))}
                      placeholder="SpO2 (99%)"
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-6">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {formError}
                  </div>
                )}

                {/* 1-Click Rx Templates Bar */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Rx Templates (1-Click Fill)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSaveTplOpen((prev) => !prev)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-sky-700" />
                      <span>Save Current as Template</span>
                    </button>
                  </div>

                  {saveTplOpen && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.templateName.max}
                        value={newTemplateName}
                        onChange={(e) => setNewTemplateName(e.target.value)}
                        placeholder="Template name (e.g. Pediatric Cough)"
                        className="flex-1 min-h-[40px] px-3 py-1.5 text-xs bg-white border border-sky-200 rounded-lg"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingTemplate}
                          onClick={() => void handleSaveCustomTemplate()}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingTemplate ? 'Saving...' : 'Save Preset'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSaveTplOpen(false)}
                          aria-label="Cancel saving template"
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {allTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-sky-50 hover:text-sky-800 transition-colors cursor-pointer"
                        >
                          {tpl.name}
                        </button>
                        {!tpl.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => void onDeleteRxTemplate(tpl.id)}
                            aria-label={`Delete template ${tpl.name}`}
                            className="min-h-[36px] px-2 text-slate-400 hover:text-rose-600 border-l border-slate-200 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Diagnosis */}
                <div>
                  <label
                    htmlFor="doc-diagnosis"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Clinical Diagnosis
                  </label>
                  <input
                    id="doc-diagnosis"
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.diagnosis.max}
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Viral Upper Respiratory Tract Infection"
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors"
                  />
                </div>

                {/* Dynamic Rx Medicine Builder */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Rx Prescribed Medicines
                      </h3>
                      <p className="text-xs text-slate-500">
                        Add medicines with dosage schedule (e.g. 1-0-1), duration, and instructions
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {onOpenMedicineList && (
                        <button
                          type="button"
                          onClick={onOpenMedicineList}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pill className="w-3.5 h-3.5 text-sky-700" />
                          <span>Medicine List</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleAddMedicineRow}
                        disabled={medicines.length >= VALIDATION_LIMITS.medicinesMax}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Medicine</span>
                      </button>
                    </div>
                  </div>

                  {/* 1-Tap Medicine List Quick Add */}
                  <div className="mb-3 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {(clinicMedicines.length > 0
                      ? clinicMedicines
                      : COMMON_MEDICINES.map((n, i) => ({
                          id: `cm_${i}`,
                          name: n,
                          category: 'General',
                          defaultDosage: '1-0-1',
                          defaultDuration: '5 days',
                          defaultInstructions: 'After food',
                        }))
                    ).map((med) => (
                      <button
                        key={med.id}
                        type="button"
                        onClick={() => handleQuickPickFromDawaiList(med)}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 hover:border-sky-300 hover:bg-sky-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                      >
                        + {med.name}
                      </button>
                    ))}
                  </div>

                  <datalist id="cliniq-common-medicines">
                    {(clinicMedicines.length > 0
                      ? clinicMedicines.map((m) => m.name)
                      : COMMON_MEDICINES
                    ).map((med) => (
                      <option key={med} value={med} />
                    ))}
                  </datalist>
                  <datalist id="cliniq-dosage-presets">
                    {DOSAGE_PRESETS.map((dose) => (
                      <option key={dose} value={dose} />
                    ))}
                  </datalist>

                  <div className="space-y-3">
                    {medicines.map((med, index) => (
                      <div
                        key={index}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                            #{index + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveMedicineRow(index)}
                            aria-label={`Remove medicine row ${index + 1}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Medicine Name
                            </label>
                            <input
                              type="text"
                              list="cliniq-common-medicines"
                              maxLength={VALIDATION_LIMITS.medicineNameMax}
                              value={med.name}
                              onChange={(e) =>
                                handleMedicineChange(index, 'name', e.target.value)
                              }
                              placeholder="e.g. Tab. Paracetamol 500mg"
                              className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Dosage
                            </label>
                            <input
                              type="text"
                              list="cliniq-dosage-presets"
                              maxLength={VALIDATION_LIMITS.medicineDosageMax}
                              value={med.dosage}
                              onChange={(e) =>
                                handleMedicineChange(index, 'dosage', e.target.value)
                              }
                              placeholder="1-0-1"
                              className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Duration
                            </label>
                            <input
                              type="text"
                              maxLength={VALIDATION_LIMITS.medicineDurationMax}
                              value={med.duration}
                              onChange={(e) =>
                                handleMedicineChange(index, 'duration', e.target.value)
                              }
                              placeholder="5 days"
                              className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Instructions
                            </label>
                            <input
                              type="text"
                              maxLength={VALIDATION_LIMITS.medicineInstructionsMax}
                              value={med.instructions}
                              onChange={(e) =>
                                handleMedicineChange(index, 'instructions', e.target.value)
                              }
                              placeholder="After food"
                              className="w-full min-h-[42px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Doctor Notes / Advice + Next Follow-Up Date */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="doc-notes"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Doctor Notes &amp; Clinical Advice
                    </label>
                    <textarea
                      id="doc-notes"
                      rows={3}
                      maxLength={VALIDATION_LIMITS.doctorNotes.max}
                      value={doctorNotes}
                      onChange={(e) => setDoctorNotes(e.target.value)}
                      placeholder="e.g. Drink plenty of warm fluids, complete the course..."
                      className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors resize-none"
                    />
                  </div>

                  <div className="sm:col-span-5 space-y-2">
                    <label
                      htmlFor="doc-followup"
                      className="block text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Calendar className="w-3.5 h-3.5 text-sky-700" />
                      <span>Next Follow-Up Date (Optional)</span>
                    </label>
                    <input
                      id="doc-followup"
                      type="date"
                      value={followUpDate}
                      onChange={(e) => setFollowUpDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-600"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[3, 5, 7, 14].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setFollowUpDate(addDaysToDateKey(d))}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-800 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          +{d} days
                        </button>
                      ))}
                      {followUpDate && (
                        <button
                          type="button"
                          onClick={() => setFollowUpDate('')}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Submit Consultation */}
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Completing consultation locks the prescription and syncs immediately to Reception.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition-all active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submitting ? 'Saving Prescription...' : 'Complete Consultation'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
