import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Lock,
  LogOut,
  Settings,
  Stethoscope,
  X,
} from 'lucide-react';
import { ClinicAnalytics } from './components/ClinicAnalytics';
import { ClinicAuthGate } from './components/ClinicAuthGate';
import { ClinicSettingsModal } from './components/ClinicSettingsModal';
import { DoctorConsultationPad } from './components/DoctorConsultationPad';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PatientHistoryDrawer } from './components/PatientHistoryDrawer';
import { PrescriptionPrintSheet } from './components/PrescriptionPrintSheet';
import { ReceptionistDesk } from './components/ReceptionistDesk';
import { WaitingRoomTvDisplay } from './components/WaitingRoomTvDisplay';
import { useClinicSession } from './hooks/useClinicSession';
import type { PatientVisit, WorkspaceRole } from './types/clinic';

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
    selectedDate,
    setSelectedDate,
    signInWithGoogle,
    logout,
    registerPatient,
    completeConsultation,
    markPaymentPaid,
    cancelWaitingVisit,
    saveRxTemplate,
    deleteRxTemplate,
    updateClinicProfile,
  } = useClinicSession();

  const [role, setRole] = useState<WorkspaceRole>('receptionist');
  const [doctorUnlocked, setDoctorUnlocked] = useState(false);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visitToPrint, setVisitToPrint] = useState<PatientVisit | null>(null);
  const [historyTargetVisit, setHistoryTargetVisit] = useState<PatientVisit | null>(null);
  const [tvDisplayOpen, setTvDisplayOpen] = useState(false);

  const waitingCount = useMemo(
    () => visits.filter((v) => v.visitDate === selectedDate && v.status === 'waiting').length,
    [visits, selectedDate]
  );

  function handleRoleSwitch(target: WorkspaceRole) {
    if (target === 'receptionist' || target === 'analytics') {
      setRole(target);
      return;
    }

    if (clinic?.doctorPin && clinic.doctorPin.length >= 4 && !doctorUnlocked) {
      setPinInput('');
      setPinError(null);
      setPinPromptOpen(true);
      return;
    }

    setRole('doctor');
  }

  function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (clinic?.doctorPin && pinInput === clinic.doctorPin) {
      setDoctorUnlocked(true);
      setPinPromptOpen(false);
      setRole('doctor');
    } else {
      setPinError('Incorrect Doctor PIN.');
    }
  }

  if (!authReady || (user && clinicLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-xl font-bold text-slate-900">CLINIQ</p>
          <p className="text-xs text-slate-500">Connecting to clinic workspace...</p>
        </div>
      </div>
    );
  }

  if (!user || !clinic) {
    return <ClinicAuthGate onSignIn={signInWithGoogle} authError={authError} />;
  }

  const isOwner = clinic.ownerUid === user.uid;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Main Interactive Chrome (Hidden during A4 Print) */}
      <div className="no-print min-h-screen flex flex-col pb-20 md:pb-8">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setRole('receptionist');
              }}
              className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              CLINIQ
            </a>

            {/* Desktop Role Switcher */}
            <nav
              aria-label="Clinic Workspace Roles"
              className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
            >
              <button
                type="button"
                onClick={() => handleRoleSwitch('receptionist')}
                className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'receptionist'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-4 h-4 text-sky-700" />
                <span>Receptionist Desk</span>
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('doctor')}
                className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'doctor'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-4 h-4 text-emerald-700" />
                <span>Doctor Consultation Pad</span>
                {waitingCount > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-sky-700">
                    ({waitingCount})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch('analytics')}
                className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  role === 'analytics'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-sky-700" />
                <span>Analytics</span>
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">Clinic Setup</span>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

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
              {role === 'receptionist'
                ? 'Step 1 & 3 · Front Desk & Dispatch'
                : role === 'doctor'
                ? 'Step 2 · Clinical Consultation Pad'
                : 'Clinic Overview · Visits & Demographics'}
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
              onMarkPaymentPaid={markPaymentPaid}
              onCancelWaitingVisit={cancelWaitingVisit}
              onPrintPrescription={setVisitToPrint}
              onSelectPatientHistory={setHistoryTargetVisit}
              onOpenTvDisplay={() => setTvDisplayOpen(true)}
              isOwner={isOwner}
            />
          ) : role === 'doctor' ? (
            <DoctorConsultationPad
              clinic={clinic}
              visits={visits}
              visitsLoading={visitsLoading}
              rxTemplates={rxTemplates}
              selectedDate={selectedDate}
              onCompleteConsultation={completeConsultation}
              onSaveRxTemplate={saveRxTemplate}
              onDeleteRxTemplate={deleteRxTemplate}
              onPrintPrescription={setVisitToPrint}
              onSelectPatientHistory={setHistoryTargetVisit}
            />
          ) : (
            <ClinicAnalytics visits={visits} visitsLoading={visitsLoading} />
          )}
        </main>

        {/* Mobile Bottom Thumb-Zone Role Switcher (<= 15% mobile height) */}
        <nav
          aria-label="Mobile Role Switcher"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-3 h-14">
            <button
              type="button"
              onClick={() => handleRoleSwitch('receptionist')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                role === 'receptionist' ? 'text-sky-700' : 'text-slate-500'
              }`}
            >
              <ClipboardList className="w-5 h-5" />
              <span>Reception</span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('doctor')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                role === 'doctor' ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Stethoscope className="w-5 h-5" />
              <span>
                Doctor{waitingCount > 0 ? ` (${waitingCount})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('analytics')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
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
      />

      {/* Live Waiting Room TV Display */}
      <WaitingRoomTvDisplay
        clinic={clinic}
        visits={visits}
        open={tvDisplayOpen}
        onClose={() => setTvDisplayOpen(false)}
      />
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
