import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  FileDown,
  IndianRupee,
  MessageCircle,
  Printer,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Tv,
  UserPlus,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';
import {
  downloadPrescriptionPdf,
  sharePrescriptionPdfOnWhatsApp,
  type PdfWhatsAppResult,
} from '../lib/pdfPrescription';
import { buildWhatsAppPrescriptionUrl, getTodayDateKey } from '../lib/whatsapp';
import {
  COUNTRY_CODES,
  EMPTY_VITALS,
  VALIDATION_LIMITS,
  type ClinicProfile,
  type GenderOption,
  type PatientRegistrationInput,
  type PatientVisit,
  type PatientVitals,
  type PaymentMode,
  type PaymentStatus,
} from '../types/clinic';

const SYMPTOM_QUICK_CHIPS = [
  'Fever & Cough',
  'Cold & Sore Throat',
  'Acidity / Gastric',
  'Body Ache',
  'Headache',
  'Follow-up Check',
] as const;

const FEE_PRESETS = ['200', '300', '500', '800'] as const;

interface ReceptionistDeskProps {
  clinic: ClinicProfile;
  visits: PatientVisit[];
  visitsLoading: boolean;
  selectedDate: string;
  onDateChange: (date: string) => void;
  onRegisterPatient: (input: PatientRegistrationInput) => Promise<PatientVisit>;
  onUpdateWaitingVisit: (
    visitId: string,
    input: PatientRegistrationInput
  ) => Promise<void>;
  onMarkPaymentPaid: (
    visitId: string,
    paymentMode: PaymentMode,
    consultationFee: number
  ) => Promise<void>;
  onCancelWaitingVisit: (visitId: string) => Promise<void>;
  onCallPatientToken: (visit: PatientVisit, speak?: boolean) => Promise<void>;
  onPrintPrescription: (visit: PatientVisit) => void;
  onSelectPatientHistory: (visit: PatientVisit) => void;
  onOpenTvDisplay: () => void;
  followUpPrefill?: Partial<PatientRegistrationInput> | null;
  onClearFollowUpPrefill?: () => void;
  isOwner: boolean;
}

export function ReceptionistDesk({
  clinic,
  visits,
  visitsLoading,
  selectedDate,
  onDateChange,
  onRegisterPatient,
  onUpdateWaitingVisit,
  onMarkPaymentPaid,
  onCancelWaitingVisit,
  onCallPatientToken,
  onPrintPrescription,
  onSelectPatientHistory,
  onOpenTvDisplay,
  followUpPrefill,
  onClearFollowUpPrefill,
  isOwner,
}: ReceptionistDeskProps) {
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<GenderOption>('Male');
  const [countryCode, setCountryCode] = useState<string>('+91');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [showVitals, setShowVitals] = useState(false);
  const [vitals, setVitals] = useState<PatientVitals>({ ...EMPTY_VITALS });
  const [consultationFee, setConsultationFee] = useState('500');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Paid');

  const [submittingMode, setSubmittingMode] = useState<'token' | 'update' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastIssuedVisit, setLastIssuedVisit] = useState<PatientVisit | null>(null);
  const [editingVisit, setEditingVisit] = useState<PatientVisit | null>(null);
  const [pdfNotice, setPdfNotice] = useState<PdfWhatsAppResult | null>(null);
  const [sharingPdfId, setSharingPdfId] = useState<string | null>(null);

  const [queueTab, setQueueTab] = useState<'waiting' | 'completed'>('waiting');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [payingVisitId, setPayingVisitId] = useState<string | null>(null);

  useEffect(() => {
    if (!followUpPrefill) return;
    setEditingVisit(null);
    if (followUpPrefill.patientName) setPatientName(followUpPrefill.patientName);
    if (typeof followUpPrefill.age === 'number') setAge(String(followUpPrefill.age));
    if (followUpPrefill.gender) setGender(followUpPrefill.gender);
    if (followUpPrefill.countryCode) setCountryCode(followUpPrefill.countryCode);
    if (followUpPrefill.whatsappNumber) setWhatsappNumber(followUpPrefill.whatsappNumber);
    setSymptoms(followUpPrefill.symptoms || 'Follow-up Check');
    setFormError(null);
    triggerHaptic('medium');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onClearFollowUpPrefill?.();
  }, [followUpPrefill, onClearFollowUpPrefill]);

  // Returning patient auto-fill lookup by WhatsApp mobile number
  const returningMatches = useMemo(() => {
    const cleanPhone = whatsappNumber.replace(/\D/g, '');
    if (cleanPhone.length < 6) return [];

    const seen = new Map<string, PatientVisit>();
    for (const v of visits) {
      if (v.whatsappNumber === cleanPhone && v.countryCode === countryCode) {
        const key = v.patientName.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.set(key, v);
        }
      }
    }
    return Array.from(seen.values()).slice(0, 3);
  }, [whatsappNumber, countryCode, visits]);

  function handleAutofillPatient(match: PatientVisit) {
    setPatientName(match.patientName);
    setAge(String(match.age));
    setGender(match.gender);
  }

  const dateFilteredVisits = useMemo(() => {
    return visits
      .filter((v) => v.visitDate === selectedDate)
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
  }, [visits, selectedDate]);

  const waitingList = useMemo(
    () => dateFilteredVisits.filter((v) => v.status === 'waiting'),
    [dateFilteredVisits]
  );

  const completedList = useMemo(
    () => dateFilteredVisits.filter((v) => v.status === 'completed').slice().reverse(),
    [dateFilteredVisits]
  );

  const paidRevenueTotal = useMemo(() => {
    return dateFilteredVisits.reduce((sum, v) => {
      if (v.paymentStatus === 'Paid' && typeof v.consultationFee === 'number') {
        return sum + v.consultationFee;
      }
      return sum;
    }, 0);
  }, [dateFilteredVisits]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const numericQuery = normalizedQuery.replace(/^#/, '');

  const matchesSearch = (v: PatientVisit) => {
    if (!normalizedQuery) return true;
    return (
      v.patientName.toLowerCase().includes(normalizedQuery) ||
      v.tokenFormatted.toLowerCase().includes(normalizedQuery) ||
      String(v.tokenNumber) === numericQuery ||
      v.whatsappNumber.includes(normalizedQuery) ||
      v.visitId.toLowerCase().includes(normalizedQuery)
    );
  };

  const filteredWaitingList = useMemo(
    () => waitingList.filter(matchesSearch),
    [waitingList, normalizedQuery, numericQuery]
  );

  const filteredCompletedList = useMemo(
    () => completedList.filter(matchesSearch),
    [completedList, normalizedQuery, numericQuery]
  );

  const activeList = queueTab === 'waiting' ? filteredWaitingList : filteredCompletedList;

  function handleAppendSymptom(chip: string) {
    setSymptoms((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      const combined = `${trimmed}, ${chip}`;
      return combined.slice(0, VALIDATION_LIMITS.symptoms.max);
    });
  }

  function startEditWaitingVisit(visit: PatientVisit) {
    setEditingVisit(visit);
    setPatientName(visit.patientName);
    setAge(String(visit.age));
    setGender(visit.gender);
    setCountryCode(visit.countryCode || '+91');
    setWhatsappNumber(visit.whatsappNumber);
    setSymptoms(visit.symptoms);
    setVitals({
      bp: visit.vitals?.bp || '',
      temp: visit.vitals?.temp || '',
      weight: visit.vitals?.weight || '',
      spo2: visit.vitals?.spo2 || '',
    });
    if (
      visit.vitals?.bp ||
      visit.vitals?.temp ||
      visit.vitals?.weight ||
      visit.vitals?.spo2
    ) {
      setShowVitals(true);
    }
    setConsultationFee(String(visit.consultationFee ?? 500));
    setPaymentMode(visit.paymentMode || 'Cash');
    setPaymentStatus(visit.paymentStatus || 'Paid');
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetRegistrationForm() {
    setEditingVisit(null);
    setPatientName('');
    setAge('');
    setWhatsappNumber('');
    setSymptoms('');
    setVitals({ ...EMPTY_VITALS });
    setFormError(null);
  }

  async function submitRegistration() {
    setFormError(null);

    const parsedAge = Number(age);
    if (!patientName.trim()) {
      setFormError('Please enter patient full name.');
      return;
    }
    if (age === '' || Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 130) {
      setFormError('Please enter a valid age between 0 and 130.');
      return;
    }
    const cleanPhone = whatsappNumber.replace(/\D/g, '');
    if (cleanPhone.length < 6 || cleanPhone.length > 15) {
      setFormError('Please enter a valid 6–15 digit WhatsApp mobile number.');
      return;
    }
    if (!symptoms.trim()) {
      setFormError('Please enter primary symptoms or chief complaint.');
      return;
    }

    const numericFee = paymentMode === 'Free' ? 0 : Math.max(0, Number(consultationFee) || 0);
    const payload: PatientRegistrationInput = {
      patientName: patientName.trim(),
      age: Math.round(parsedAge),
      gender,
      countryCode,
      whatsappNumber: cleanPhone,
      symptoms: symptoms.trim(),
      vitals,
      consultationFee: numericFee,
      paymentMode,
      paymentStatus: paymentMode === 'Free' ? 'Paid' : paymentStatus,
    };

    if (editingVisit) {
      setSubmittingMode('update');
      try {
        await onUpdateWaitingVisit(editingVisit.id, payload);
        triggerHaptic('success');
        resetRegistrationForm();
      } catch (err) {
        triggerHaptic('warning');
        setFormError(err instanceof Error ? err.message : 'Could not update patient.');
      } finally {
        setSubmittingMode(null);
      }
      return;
    }

    setSubmittingMode('token');
    try {
      const created = await onRegisterPatient(payload);
      triggerHaptic('success');
      setLastIssuedVisit(created);
      resetRegistrationForm();
      setQueueTab('waiting');
    } catch (err) {
      triggerHaptic('warning');
      setFormError(err instanceof Error ? err.message : 'Could not register patient.');
    } finally {
      setSubmittingMode(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitRegistration();
  }

  async function handleQuickCollect(visit: PatientVisit, mode: PaymentMode) {
    setPayingVisitId(visit.id);
    try {
      await onMarkPaymentPaid(visit.id, mode, visit.consultationFee ?? 500);
    } finally {
      setPayingVisitId(null);
    }
  }

  const todayKey = getTodayDateKey();

  return (
    <div className="space-y-6">
      {/* Daily Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Waiting Now</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-sky-700">
            {waitingList.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Completed</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-700">
            {completedList.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Tokens</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {dateFilteredVisits.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Collected Fee</p>
            <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
              ₹{paidRevenueTotal.toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTvDisplay}
            title="Launch Waiting Room TV Display"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <Tv className="w-4 h-4" />
            <span className="hidden sm:inline">TV Display</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Reception Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Walk-In Registration Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingVisit
                  ? `Update Patient · ${editingVisit.tokenFormatted}`
                  : 'Patient Registration'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {editingVisit
                  ? 'Edit patient info, symptoms, vitals or fee and click Update'
                  : 'Enter mobile first to auto-fill returning patients'}
              </p>
            </div>
            {editingVisit ? (
              <button
                type="button"
                onClick={resetRegistrationForm}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel Edit
              </button>
            ) : (
              <UserPlus className="w-5 h-5 text-sky-700 shrink-0" />
            )}
          </div>

          {lastIssuedVisit && (() => {
            const liveLast =
              visits.find((v) => v.id === lastIssuedVisit.id) || lastIssuedVisit;
            return (
              <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 truncate">
                    Token Issued · {liveLast.patientName}
                  </p>
                  <p className="text-xs text-emerald-700 mt-0.5 font-mono-tabular">
                    {liveLast.visitId}
                  </p>
                </div>
                <span className="font-mono-tabular text-xl font-bold text-emerald-800 shrink-0">
                  {liveLast.tokenFormatted}
                </span>
              </div>
            );
          })()}

          {formError && (
            <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {/* WhatsApp Mobile Number + Returning Patient Auto-Fill */}
            <div>
              <label
                htmlFor="reg-whatsapp"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                WhatsApp Mobile Number
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Country Code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="min-h-[44px] px-2.5 py-2 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  id="reg-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={VALIDATION_LIMITS.whatsappNumber.max}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="9876543210"
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors"
                />
              </div>

              {returningMatches.length > 0 && (
                <div className="mt-2 p-2.5 rounded-xl bg-sky-50 border border-sky-200 space-y-1.5">
                  <p className="text-[11px] font-semibold text-sky-800 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Returning patient found — tap to auto-fill:</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {returningMatches.map((match) => (
                      <button
                        key={match.id}
                        type="button"
                        onClick={() => handleAutofillPatient(match)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 text-xs font-semibold text-sky-900 transition-colors cursor-pointer"
                      >
                        {match.patientName} ({match.age}y · {match.gender})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-patient-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Patient Full Name
              </label>
              <input
                id="reg-patient-name"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.patientName.max}
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="e.g. Aarav Verma"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors"
              />
            </div>

            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-4">
                <label
                  htmlFor="reg-age"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Age (yrs)
                </label>
                <input
                  id="reg-age"
                  type="number"
                  min={0}
                  max={130}
                  required
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="32"
                  className="w-full min-h-[44px] px-3 py-2.5 text-sm font-mono-tabular text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors"
                />
              </div>

              <div className="col-span-8">
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gender
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                  {(['Male', 'Female', 'Other'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setGender(option)}
                      className={`min-h-[38px] px-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                        gender === option
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-symptoms"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Primary Symptoms / Chief Complaint
              </label>
              <textarea
                id="reg-symptoms"
                rows={2}
                required
                maxLength={VALIDATION_LIMITS.symptoms.max}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="e.g. Fever since 2 days, dry cough, mild body ache"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors resize-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SYMPTOM_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleAppendSymptom(chip)}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-800 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Vitals Expandable Row */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowVitals((prev) => !prev)}
                className="w-full min-h-[42px] px-3.5 py-2 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-sky-700" />
                  <span>Vitals Entry (BP, Temp, Weight, SpO2)</span>
                </span>
                {showVitals ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>
              {showVitals && (
                <div className="p-3 bg-white grid grid-cols-2 gap-2.5 border-t border-slate-200">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      BP (mmHg)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.bp}
                      onChange={(e) => setVitals((v) => ({ ...v, bp: e.target.value }))}
                      placeholder="120/80"
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Temp (°F)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.temp}
                      onChange={(e) => setVitals((v) => ({ ...v, temp: e.target.value }))}
                      placeholder="98.6 °F"
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Weight (kg)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.weight}
                      onChange={(e) => setVitals((v) => ({ ...v, weight: e.target.value }))}
                      placeholder="65 kg"
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      SpO2 (%)
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.vitalFieldMax}
                      value={vitals.spo2}
                      onChange={(e) => setVitals((v) => ({ ...v, spo2: e.target.value }))}
                      placeholder="99%"
                      className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Fee & Billing Receipt Section */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Consultation Fee &amp; Billing</span>
                </span>
                <div className="flex items-center gap-1">
                  {(['Paid', 'Pending'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={paymentMode === 'Free'}
                      onClick={() => setPaymentStatus(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        (paymentMode === 'Free' ? 'Paid' : paymentStatus) === st
                          ? st === 'Paid'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-amber-600 text-white'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-5">
                  <input
                    type="number"
                    min={0}
                    max={VALIDATION_LIMITS.feeMax}
                    aria-label="Consultation Fee"
                    disabled={paymentMode === 'Free'}
                    value={paymentMode === 'Free' ? '0' : consultationFee}
                    onChange={(e) => setConsultationFee(e.target.value)}
                    placeholder="500"
                    className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-200 rounded-xl disabled:opacity-60"
                  />
                </div>
                <div className="col-span-7 grid grid-cols-4 gap-1 p-1 bg-white border border-slate-200 rounded-xl">
                  {(['Cash', 'UPI', 'Card', 'Free'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={`min-h-[32px] text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                        paymentMode === mode
                          ? 'bg-sky-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMode !== 'Free' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 mr-0.5">
                    Quick fee:
                  </span>
                  {FEE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setConsultationFee(preset)}
                      className={`min-h-[28px] px-2.5 py-0.5 rounded-lg font-mono-tabular text-[11px] font-semibold transition-colors cursor-pointer ${
                        consultationFee === preset
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      ₹{preset}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {editingVisit ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="submit"
                  disabled={submittingMode !== null}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Edit3 className="w-4 h-4 shrink-0" />
                  <span>
                    {submittingMode === 'update' ? 'Updating...' : 'Update Patient'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={resetRegistrationForm}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span>Cancel Edit</span>
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={submittingMode !== null}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold transition-all active:scale-[0.99] whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>
                  {submittingMode === 'token'
                    ? 'Generating Token...'
                    : 'Register Patient & Issue Token'}
                </span>
              </button>
            )}
          </form>
        </section>

        {/* Right Column: Live Queue & Completed List */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setQueueTab('waiting')}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    queueTab === 'waiting'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-sky-700" />
                  <span>
                    Waiting ({normalizedQuery ? `${filteredWaitingList.length}/${waitingList.length}` : waitingList.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setQueueTab('completed')}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    queueTab === 'completed'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    Completed ({normalizedQuery ? `${filteredCompletedList.length}/${completedList.length}` : completedList.length})
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="Filter queue by date"
                  value={selectedDate}
                  onChange={(e) => onDateChange(e.target.value || todayKey)}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-mono-tabular text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Filter waiting and completed patients by name or token number"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by patient name or token number (#001, 1)..."
                className="w-full min-h-[44px] pl-10 pr-10 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search filter"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {pdfNotice && pdfNotice.mode === 'downloaded' && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                <span className="truncate">
                  PDF saved ({pdfNotice.fileName}) — attach it in WhatsApp.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={pdfNotice.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline text-emerald-800"
                  >
                    Open WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => setPdfNotice(null)}
                    aria-label="Dismiss PDF notice"
                    className="p-1 text-emerald-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {visitsLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-xl bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : activeList.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-800">
                {normalizedQuery
                  ? `No ${queueTab} patients match "${searchQuery.trim()}"`
                  : queueTab === 'waiting'
                  ? 'No patients waiting in queue'
                  : 'No completed consultations yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                {normalizedQuery
                  ? 'Try another name or token number, or clear the search filter.'
                  : queueTab === 'waiting'
                  ? 'Register a walk-in patient on the left to issue the next daily token.'
                  : 'Completed consultations from the Doctor Pad will appear here in real time.'}
              </p>
              {normalizedQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-4 min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeList.map((visit) => {
                const hasVitals =
                  visit.vitals &&
                  (visit.vitals.bp ||
                    visit.vitals.temp ||
                    visit.vitals.weight ||
                    visit.vitals.spo2);
                const feeAmount = visit.consultationFee ?? 0;
                const feeStatus = visit.paymentStatus || 'Paid';
                const feeMode = visit.paymentMode || 'Cash';

                return (
                  <div
                    key={visit.id}
                    className="p-4 sm:px-6 sm:py-5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`shrink-0 px-2.5 py-2 rounded-xl font-mono-tabular text-sm font-bold border ${
                            visit.status === 'waiting'
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {visit.tokenFormatted}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectPatientHistory(visit)}
                              title="View previous visit summaries"
                              className="text-left text-sm sm:text-base font-semibold text-slate-900 hover:text-sky-700 hover:underline underline-offset-2 truncate cursor-pointer"
                            >
                              {visit.patientName}
                            </button>
                            <span className="text-xs font-medium text-slate-500 font-mono-tabular">
                              {visit.visitId}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {visit.age} yrs · {visit.gender} ·{' '}
                            <span className="font-mono-tabular">
                              {visit.countryCode} {visit.whatsappNumber}
                            </span>
                            {typeof visit.consultationFee === 'number' && (
                              <>
                                {' '}
                                ·{' '}
                                <span
                                  className={`font-mono-tabular font-semibold ${
                                    feeStatus === 'Pending'
                                      ? 'text-amber-700'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  ₹{feeAmount} ({feeStatus} · {feeMode})
                                </span>
                              </>
                            )}
                          </p>
                          {hasVitals && (
                            <p className="mt-1 text-xs text-slate-500 font-mono-tabular">
                              {[
                                visit.vitals?.bp ? `BP ${visit.vitals.bp}` : '',
                                visit.vitals?.temp ? `Temp ${visit.vitals.temp}` : '',
                                visit.vitals?.weight ? `Wt ${visit.vitals.weight}` : '',
                                visit.vitals?.spo2 ? `SpO2 ${visit.vitals.spo2}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          <p className="mt-2 text-xs sm:text-sm text-slate-700">
                            {visit.status === 'waiting' ? (
                              <span>
                                <span className="font-medium text-slate-500">Complaint: </span>
                                {visit.symptoms}
                              </span>
                            ) : (
                              <span>
                                <span className="font-medium text-emerald-700">Diagnosis: </span>
                                {visit.diagnosis}
                                {visit.medicines.length > 0 && (
                                  <span className="text-slate-500">
                                    {' '}
                                    · {visit.medicines.length}{' '}
                                    {visit.medicines.length === 1 ? 'medicine' : 'medicines'}
                                  </span>
                                )}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {feeStatus === 'Pending' && (
                          <button
                            type="button"
                            disabled={payingVisitId === visit.id}
                            onClick={() => void handleQuickCollect(visit, 'UPI')}
                            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            <IndianRupee className="w-3.5 h-3.5" />
                            <span>
                              {payingVisitId === visit.id ? 'Updating...' : 'Mark Paid (UPI)'}
                            </span>
                          </button>
                        )}
                        {visit.status === 'waiting' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic('medium');
                                void onCallPatientToken(visit, true);
                              }}
                              title="Ring clinic bell & call patient"
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <BellRing className="w-4 h-4" />
                              <span>Call Bell</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditWaitingVisit(visit)}
                              title="Update patient details"
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4 text-sky-700" />
                              <span>Update</span>
                            </button>
                            {isOwner &&
                              (confirmCancelId === visit.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void onCancelWaitingVisit(visit.id);
                                      setConfirmCancelId(null);
                                    }}
                                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer"
                                  >
                                    Confirm Remove
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelId(null)}
                                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-xl transition-colors cursor-pointer"
                                  >
                                    Keep
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelId(visit.id)}
                                  aria-label={`Remove ${visit.patientName} from waiting queue`}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              ))}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={sharingPdfId === visit.id}
                              onClick={async () => {
                                triggerHaptic('medium');
                                setSharingPdfId(visit.id);
                                try {
                                  const res = await sharePrescriptionPdfOnWhatsApp(visit, clinic);
                                  setPdfNotice(res);
                                  triggerHaptic('success');
                                } finally {
                                  setSharingPdfId(null);
                                }
                              }}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Share2 className="w-4 h-4" />
                              <span>
                                {sharingPdfId === visit.id ? 'Preparing...' : 'PDF WhatsApp'}
                              </span>
                            </button>
                            <a
                              href={buildWhatsAppPrescriptionUrl(visit, clinic)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>Text WA</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => downloadPrescriptionPdf(visit, clinic)}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <FileDown className="w-4 h-4 text-sky-700" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintPrescription(visit)}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Printer className="w-4 h-4 text-sky-700" />
                              <span>Print A4</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
