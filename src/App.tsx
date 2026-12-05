import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Download,
  FileText,
  Lock,
  LogOut,
  Pill,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Vibrate,
  WifiOff,
  X,
} from 'lucide-react';
import { AdminSubscriptionPage } from './components/AdminSubscriptionPage';
import { ClinicAnalytics } from './components/ClinicAnalytics';
import { ClinicAuthGate } from './components/ClinicAuthGate';
import { ClinicSettingsModal } from './components/ClinicSettingsModal';
import { DawaiListManager } from './components/DawaiListManager';
import { DoctorConsultationPad } from './components/DoctorConsultationPad';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PatientHistoryDrawer } from './components/PatientHistoryDrawer';
import { PrescriptionPrintSheet } from './components/PrescriptionPrintSheet';
import { PuranaParchaView } from './components/PuranaParchaView';
import { ReceptionistDesk } from './components/ReceptionistDesk';
import { WaitingRoomTvDisplay } from './components/WaitingRoomTvDisplay';
import { useClinicSession } from './hooks/useClinicSession';
import {
  useOnlineStatus,
  usePWAInstall,
  usePWAUpdate,
} from './hooks/usePWAControls';
import {
  isHapticsEnabled,
  setHapticsEnabled,
  triggerHaptic,
} from './lib/haptics';
import { formatDisplayDate, getTodayDateKey } from './lib/whatsapp';
import type {
  MedicineItem,
  PatientRegistrationInput,
  PatientVisit,
  WorkspaceRole,
} from './types/clinic';

function CliniqWorkspace() {
  const {
    user,
    authReady,
    authError,
    clinic,
    clinicLoading,
    visits,
    visitsLoading,
    rxTemplates,
    clinicMedicines,
    allClinics,
    isSuperAdmin,
    adminRulesNotice,
    selectedDate,
    setSelectedDate,
    signInWithGoogle,
    logout,
    registerPatient,
    updateWaitingVisit,
    completeConsultation,
    markPaymentPaid,
    cancelWaitingVisit,
    callPatientToken,
    saveRxTemplate,
    deleteRxTemplate,
    addClinicMedicine,
    updateClinicMedicine,
    deleteClinicMedicine,
    updateClinicProfile,
    extendClinicSubscription,
  } = useClinicSession();

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const { needRefresh, checking: checkingUpdate, updateMessage, applyOrCheckUpdate } =
    usePWAUpdate();

  const [role, setRole] = useState<WorkspaceRole>('receptionist');
  const [doctorUnlocked, setDoctorUnlocked] = useState(false);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visitToPrint, setVisitToPrint] = useState<PatientVisit | null>(null);
  const [historyTargetVisit, setHistoryTargetVisit] = useState<PatientVisit | null>(null);
  const [tvDisplayOpen, setTvDisplayOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Cross-page integration state
  const [followUpPrefill, setFollowUpPrefill] =
    useState<Partial<PatientRegistrationInput> | null>(null);
  const [repeatRxDraft, setRepeatRxDraft] = useState<{
    diagnosis: string;
    medicines: MedicineItem[];
    doctorNotes: string;
  } | null>(null);

  // Global tactile haptic feedback on button / action taps when enabled
  useEffect(() => {
    if (!hapticsOn) return;
    const handleTap = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('button, a')) {
        triggerHaptic('light');
      }
    };
    document.addEventListener('click', handleTap, { passive: true });
    return () => document.removeEventListener('click', handleTap);
  }, [hapticsOn]);

  function handleToggleHaptics() {
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    if (next) {
      triggerHaptic('medium', true);
    }
  }

  async function handleConfirmSignOut() {
    setSigningOut(true);
    try {
      await logout();
      setSignOutConfirmOpen(false);
    } finally {
      setSigningOut(false);
    }
  }

  const waitingCount = useMemo(
    () =>
      visits.filter((v) => v.visitDate === selectedDate && v.status === 'waiting')
        .length,
    [visits, selectedDate]
  );

  const clearFollowUpPrefill = useCallback(() => setFollowUpPrefill(null), []);
  const clearRepeatRxDraft = useCallback(() => setRepeatRxDraft(null), []);

  function handleRoleSwitch(target: WorkspaceRole) {
    if (target === 'doctor') {
      if (clinic?.doctorPin && clinic.doctorPin.length >= 4 && !doctorUnlocked) {
        setPinInput('');
        setPinError(null);
        setPinPromptOpen(true);
        return;
      }
    }
    setRole(target);
  }

  function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (clinic?.doctorPin && pinInput === clinic.doctorPin) {
      triggerHaptic('success');
      setDoctorUnlocked(true);
      setPinPromptOpen(false);
      setRole('doctor');
    } else {
      triggerHaptic('warning');
      setPinError('Incorrect Doctor PIN.');
    }
  }

  function handleBookFollowUpFromHistory(visit: PatientVisit) {
    setFollowUpPrefill({
      patientName: visit.patientName,
      age: visit.age,
      gender: visit.gender,
      countryCode: visit.countryCode,
      whatsappNumber: visit.whatsappNumber,
      symptoms: 'Follow-up Check',
    });
    setHistoryTargetVisit(null);
    setRole('receptionist');
  }

  function handleRepeatRxFromHistory(visit: PatientVisit) {
    setRepeatRxDraft({
      diagnosis: visit.diagnosis,
      medicines: visit.medicines.map((m) => ({ ...m })),
      doctorNotes: visit.doctorNotes,
    });
    handleRoleSwitch('doctor');
  }

  if (!authReady || (user && clinicLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-slate-900">CareDesk</p>
          <p className="text-xs text-slate-500">Connecting to clinic workspace...</p>
        </div>
      </div>
    );
  }

  if (!user || !clinic) {
    return <ClinicAuthGate onSignIn={signInWithGoogle} authError={authError} />;
  }

  const isOwner = clinic.ownerUid === user.uid;
  const canAccessAdmin = isSuperAdmin || isOwner;
  const todayKey = getTodayDateKey();
  const isSubscriptionBlocked =
    !isSuperAdmin &&
    (clinic.subscriptionStatus === 'suspended' ||
      Boolean(
        clinic.subscriptionValidUntil && clinic.subscriptionValidUntil < todayKey
      ));

  if (isSubscriptionBlocked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 sm:p-8 shadow-sm space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900">
              {clinic.subscriptionStatus === 'suspended'
                ? 'Clinic Access Suspended'
                : 'Clinic Validity Expired'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Your clinic workspace{' '}
              <span className="font-semibold text-slate-900">
                {clinic.clinicName}
              </span>{' '}
              requires subscription renewal to resume daily patient operations.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
            <p className="text-slate-600">
              Plan:{' '}
              <span className="font-semibold text-slate-900">
                {clinic.subscriptionPlan || 'Trial'}
              </span>
            </p>
            <p className="text-slate-600">
              Valid Until:{' '}
              <span className="font-mono-tabular font-semibold text-rose-700">
                {clinic.subscriptionValidUntil
                  ? formatDisplayDate(clinic.subscriptionValidUntil)
                  : 'Expired'}
              </span>
            </p>
            <p className="text-slate-600">
              Clinic ID:{' '}
              <span className="font-mono-tabular text-slate-800">{clinic.id}</span>
            </p>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Contact your CareDesk administrator to extend your clinic validity date.
          </p>

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const subHeaderSubtitle =
    role === 'receptionist'
      ? 'Step 1 & 3 · Front Desk, Token Queue & Dispatch'
      : role === 'doctor'
      ? 'Step 2 · Clinical Consultation & Prescription Pad'
      : role === 'medicines'
      ? 'Clinic Medicine Catalog · Syncs to Doctor Pad'
      : role === 'history'
      ? 'Past Prescriptions · Follow-Ups, Repeat Rx & PDF Share'
      : role === 'analytics'
      ? 'Clinic Overview · Visits & Demographics'
      : 'Admin Control · Clinic Subscription & Validity Dates';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Main Interactive Chrome (Hidden during A4 Print) */}
      <div className="no-print min-h-screen flex flex-col pb-20 md:pb-8">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setRole('receptionist');
              }}
              className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              CareDesk
            </a>

            {/* Desktop Integrated Workspace Navigation */}
            <nav
              aria-label="Clinic Workspace Navigation"
              className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
            >
              <button
                type="button"
                onClick={() => handleRoleSwitch('receptionist')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'receptionist'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-4 h-4 text-sky-700" />
                <span>Reception</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('doctor')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'doctor'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-4 h-4 text-emerald-700" />
                <span>Doctor Pad</span>
                {waitingCount > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-sky-700">
                    ({waitingCount})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('medicines')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'medicines'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Pill className="w-4 h-4 text-sky-700" />
                <span>Medicine List</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('history')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'history'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-4 h-4 text-sky-700" />
                <span>Past Records</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('analytics')}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'analytics'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-sky-700" />
                <span>Analytics</span>
              </button>
              {canAccessAdmin && (
                <button
                  type="button"
                  onClick={() => handleRoleSwitch('admin')}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    role === 'admin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Admin</span>
                </button>
              )}
            </nav>

            {/* Right Utility Controls: Haptics, App Update, Install, Admin(Mobile), Clinic Setup, Sign Out */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleHaptics}
                aria-pressed={hapticsOn}
                aria-label={hapticsOn ? 'Disable haptic feedback' : 'Enable haptic feedback'}
                title={hapticsOn ? 'Haptics On (Tap to mute)' : 'Haptics Off (Tap to enable)'}
                className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  hapticsOn
                    ? 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100'
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Vibrate className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline">
                  {hapticsOn ? 'Haptics On' : 'Haptics Off'}
                </span>
              </button>

              <button
                type="button"
                disabled={checkingUpdate}
                onClick={() => void applyOrCheckUpdate()}
                title={needRefresh ? 'Install new app update' : 'Check for app updates'}
                aria-label="Update app"
                className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  needRefresh
                    ? 'bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`}
                />
                <span className="hidden lg:inline">
                  {needRefresh
                    ? 'Install Update'
                    : checkingUpdate
                    ? 'Checking...'
                    : 'Update'}
                </span>
              </button>

              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={() => void install()}
                  title="Install CareDesk App"
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="hidden lg:inline">Install</span>
                </button>
              )}

              {canAccessAdmin && (
                <button
                  type="button"
                  onClick={() => handleRoleSwitch('admin')}
                  aria-label="Admin validity settings"
                  title="Admin · Subscription Validity"
                  className={`md:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                    role === 'admin'
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-200 text-emerald-700 hover:bg-slate-50'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Clinic Setup"
                title="Clinic Setup"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="hidden xl:inline">Clinic Setup</span>
              </button>

              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(true)}
                aria-label="Sign out"
                title="Sign out"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Offline / Update Feedback Banners */}
        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 text-xs font-semibold text-amber-900">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Offline Mode Active — Tokens, prescriptions, and medicine edits are cached locally and will sync automatically once connected.
              </span>
            </div>
          </div>
        )}

        {updateMessage && (
          <div className="bg-sky-50 border-b border-sky-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 text-xs font-semibold text-sky-900">
              {updateMessage}
            </div>
          </div>
        )}

        {/* Sub-header Context Strip */}
        <div className="bg-white border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                {clinic.clinicName}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {clinic.doctorName} · {clinic.doctorQualifications}
              </p>
            </div>
            <p className="text-xs font-medium text-slate-500 whitespace-nowrap">
              {subHeaderSubtitle}
            </p>
          </div>
        </div>

        {/* Workspace Main Content */}
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
          {role === 'receptionist' ? (
            <ReceptionistDesk
              clinic={clinic}
              visits={visits}
              visitsLoading={visitsLoading}
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
              onRegisterPatient={registerPatient}
              onUpdateWaitingVisit={updateWaitingVisit}
              onMarkPaymentPaid={markPaymentPaid}
              onCancelWaitingVisit={cancelWaitingVisit}
              onCallPatientToken={callPatientToken}
              onPrintPrescription={setVisitToPrint}
              onSelectPatientHistory={setHistoryTargetVisit}
              onOpenTvDisplay={() => setTvDisplayOpen(true)}
              followUpPrefill={followUpPrefill}
              onClearFollowUpPrefill={clearFollowUpPrefill}
              isOwner={isOwner}
            />
          ) : role === 'doctor' ? (
            <DoctorConsultationPad
              clinic={clinic}
              visits={visits}
              visitsLoading={visitsLoading}
              rxTemplates={rxTemplates}
              clinicMedicines={clinicMedicines}
              selectedDate={selectedDate}
              onCompleteConsultation={completeConsultation}
              onCallPatientToken={callPatientToken}
              onSaveRxTemplate={saveRxTemplate}
              onDeleteRxTemplate={deleteRxTemplate}
              onPrintPrescription={setVisitToPrint}
              onSelectPatientHistory={setHistoryTargetVisit}
              onOpenMedicineList={() => handleRoleSwitch('medicines')}
              prefillRxDraft={repeatRxDraft}
              onClearPrefillRxDraft={clearRepeatRxDraft}
            />
          ) : role === 'medicines' ? (
            <DawaiListManager
              medicines={clinicMedicines}
              onAddMedicine={addClinicMedicine}
              onUpdateMedicine={updateClinicMedicine}
              onDeleteMedicine={deleteClinicMedicine}
            />
          ) : role === 'history' ? (
            <PuranaParchaView
              clinic={clinic}
              visits={visits}
              visitsLoading={visitsLoading}
              onPrintPrescription={setVisitToPrint}
              onOpenPatientHistory={setHistoryTargetVisit}
              onBookFollowUp={handleBookFollowUpFromHistory}
              onRepeatRxInDoctorPad={handleRepeatRxFromHistory}
            />
          ) : role === 'analytics' ? (
            <ClinicAnalytics visits={visits} visitsLoading={visitsLoading} />
          ) : (
            <AdminSubscriptionPage
              currentClinic={clinic}
              allClinics={allClinics}
              isSuperAdmin={isSuperAdmin}
              adminRulesNotice={adminRulesNotice}
              onExtendSubscription={extendClinicSubscription}
            />
          )}
        </main>

        {/* Mobile Bottom Thumb-Zone 5-Tab Navigation (<= 15% mobile height) */}
        <nav
          aria-label="Mobile Workspace Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-5 h-14">
            <button
              type="button"
              onClick={() => handleRoleSwitch('receptionist')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                role === 'receptionist' ? 'text-sky-700' : 'text-slate-500'
              }`}
            >
              <ClipboardList className="w-5 h-5" />
              <span>Reception</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('doctor')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                role === 'doctor' ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Stethoscope className="w-5 h-5" />
              <span>Doctor{waitingCount > 0 ? ` (${waitingCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('medicines')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                role === 'medicines' ? 'text-sky-700' : 'text-slate-500'
              }`}
            >
              <Pill className="w-5 h-5" />
              <span>Medicines</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('history')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                role === 'history' ? 'text-sky-700' : 'text-slate-500'
              }`}
            >
              <FileText className="w-5 h-5" />
              <span>Records</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('analytics')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                role === 'analytics' ? 'text-sky-700' : 'text-slate-500'
              }`}
            >
              <BarChart3 className="w-5 h-5" />
              <span>Analytics</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Doctor PIN Modal (When configured in Clinic Setup) */}
      {pinPromptOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setPinPromptOpen(false)}
                aria-label="Close PIN prompt"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Enter Doctor PIN
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Doctor Consultation Pad is protected by your clinic PIN.
            </p>
            {pinError && (
              <p className="mt-3 text-xs font-medium text-rose-600">{pinError}</p>
            )}
            <form onSubmit={handlePinSubmit} className="mt-4 space-y-4">
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 4–6 digit PIN"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-center font-mono-tabular text-lg tracking-widest bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-sky-600"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold cursor-pointer"
              >
                Unlock Doctor Pad
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Clinic Settings Modal */}
      {settingsOpen && (
        <ClinicSettingsModal
          clinic={clinic}
          currentUserUid={user.uid}
          onSave={updateClinicProfile}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* A4 Prescription Print Preview + Print Target */}
      <PrescriptionPrintSheet
        clinic={clinic}
        visit={visitToPrint}
        onClose={() => setVisitToPrint(null)}
      />

      {/* Patient Chronological Visit History Slide-Over */}
      <PatientHistoryDrawer
        clinic={clinic}
        targetVisit={historyTargetVisit}
        allVisits={visits}
        onClose={() => setHistoryTargetVisit(null)}
        onPrintPrescription={(visit) => {
          setHistoryTargetVisit(null);
          setVisitToPrint(visit);
        }}
        onBookFollowUp={handleBookFollowUpFromHistory}
      />

      {/* Live Waiting Room TV Display */}
      <WaitingRoomTvDisplay
        clinic={clinic}
        visits={visits}
        open={tvDisplayOpen}
        onClose={() => setTvDisplayOpen(false)}
      />

      {/* Sign Out Confirmation Modal */}
      {signOutConfirmOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <LogOut className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(false)}
                aria-label="Close confirmation"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2
              id="signout-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Sign out of CareDesk?
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              You are signed in as{' '}
              <span className="font-semibold text-slate-900">
                {user.email || clinic.doctorName}
              </span>
              . Are you sure you want to sign out of this clinic workspace?
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={signingOut}
                onClick={() => setSignOutConfirmOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleConfirmSignOut()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{signingOut ? 'Signing out...' : 'Yes, Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CliniqWorkspace />
    </ErrorBoundary>
  );
}
