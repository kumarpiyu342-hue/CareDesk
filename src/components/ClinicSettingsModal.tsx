import React, { useState } from 'react';
import { CalendarCheck, Check, Copy, Plus, Save, Trash2, X } from 'lucide-react';
import { formatDisplayDate } from '../lib/whatsapp';
import { VALIDATION_LIMITS, type ClinicProfile } from '../types/clinic';

interface ClinicSettingsModalProps {
  clinic: ClinicProfile;
  currentUserUid: string;
  onSave: (updates: Partial<ClinicProfile>) => Promise<void>;
  onClose: () => void;
}

export function ClinicSettingsModal({
  clinic,
  currentUserUid,
  onSave,
  onClose,
}: ClinicSettingsModalProps) {
  const isOwner = clinic.ownerUid === currentUserUid;

  const [clinicName, setClinicName] = useState(clinic.clinicName);
  const [doctorName, setDoctorName] = useState(clinic.doctorName);
  const [doctorQualifications, setDoctorQualifications] = useState(
    clinic.doctorQualifications
  );
  const [registrationNumber, setRegistrationNumber] = useState(clinic.registrationNumber);
  const [clinicAddress, setClinicAddress] = useState(clinic.clinicAddress);
  const [clinicPhone, setClinicPhone] = useState(clinic.clinicPhone);
  const [clinicTimings, setClinicTimings] = useState(clinic.clinicTimings);
  const [doctorPin, setDoctorPin] = useState(clinic.doctorPin || '');
  const [staffUids, setStaffUids] = useState<string[]>(clinic.staffUids || [clinic.ownerUid]);
  const [newStaffUid, setNewStaffUid] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleCopyUid() {
    void navigator.clipboard.writeText(currentUserUid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  }

  function handleAddStaffUid() {
    const trimmed = newStaffUid.trim();
    if (!trimmed) return;
    if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
      setError('Invalid User UID format.');
      return;
    }
    if (staffUids.length >= 10) {
      setError('Maximum 10 staff members allowed per clinic.');
      return;
    }
    if (!staffUids.includes(trimmed)) {
      setStaffUids((prev) => [...prev, trimmed]);
    }
    setNewStaffUid('');
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (doctorPin && !VALIDATION_LIMITS.doctorPin.pattern.test(doctorPin)) {
      setError('Doctor Lock PIN must be 4–6 digits, or leave blank to disable.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        clinicName,
        doctorName,
        doctorQualifications,
        registrationNumber,
        clinicAddress,
        clinicPhone,
        clinicTimings,
        doctorPin,
        staffUids,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Clinic Profile &amp; Prescription Header
            </h2>
            <p className="text-xs text-slate-500">
              Details printed on A4 prescriptions and WhatsApp summaries
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 sm:p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {!isOwner && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800">
              Signed in as clinic staff. Only the clinic administrator can edit clinic profile details.
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <CalendarCheck className="w-4 h-4 text-sky-700 shrink-0" />
              <span>
                Plan: {clinic.subscriptionPlan || 'Trial'} ·{' '}
                {clinic.subscriptionStatus === 'suspended' ? 'Suspended' : 'Active'}
              </span>
            </div>
            <p className="text-xs font-mono-tabular font-semibold text-slate-600">
              Valid Till:{' '}
              {clinic.subscriptionValidUntil
                ? formatDisplayDate(clinic.subscriptionValidUntil)
                : '30-Day Trial'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Clinic Name
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={2}
                maxLength={VALIDATION_LIMITS.clinicName.max}
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Doctor Name
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={2}
                maxLength={VALIDATION_LIMITS.doctorName.max}
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Degrees / Qualifications
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={2}
                maxLength={VALIDATION_LIMITS.doctorQualifications.max}
                value={doctorQualifications}
                onChange={(e) => setDoctorQualifications(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Registration Number
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={2}
                maxLength={VALIDATION_LIMITS.registrationNumber.max}
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Clinic Helpline Phone
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={5}
                maxLength={VALIDATION_LIMITS.clinicPhone.max}
                value={clinicPhone}
                onChange={(e) => setClinicPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Clinic Address
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={3}
                maxLength={VALIDATION_LIMITS.clinicAddress.max}
                value={clinicAddress}
                onChange={(e) => setClinicAddress(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Clinic Timings
              </label>
              <input
                type="text"
                required
                disabled={!isOwner}
                minLength={3}
                maxLength={VALIDATION_LIMITS.clinicTimings.max}
                value={clinicTimings}
                onChange={(e) => setClinicTimings(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Doctor Pad PIN Lock (Optional 4–6 digits)
              </label>
              <input
                type="password"
                inputMode="numeric"
                disabled={!isOwner}
                maxLength={6}
                value={doctorPin}
                onChange={(e) => setDoctorPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Leave blank for instant switch"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl disabled:opacity-70"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Your Account UID (for Staff Sync)
              </span>
              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 truncate px-3 py-2.5 text-xs font-mono-tabular bg-slate-100 rounded-xl text-slate-700">
                  {currentUserUid}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedUid ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {isOwner && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">
                    Authorized Multi-Device Staff UIDs ({staffUids.length}/10)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Add another Google account&apos;s UID to sync Reception &amp; Doctor across separate accounts
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStaffUid}
                  onChange={(e) => setNewStaffUid(e.target.value)}
                  placeholder="Paste staff Firebase UID..."
                  className="flex-1 min-h-[42px] px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={handleAddStaffUid}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {staffUids.map((uid) => (
                  <div
                    key={uid}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs font-mono-tabular"
                  >
                    <span className="truncate text-slate-700">
                      {uid} {uid === clinic.ownerUid ? '(Owner)' : ''}
                    </span>
                    {uid !== clinic.ownerUid && (
                      <button
                        type="button"
                        onClick={() =>
                          setStaffUids((prev) => prev.filter((item) => item !== uid))
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            {isOwner && (
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Clinic Settings'}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
