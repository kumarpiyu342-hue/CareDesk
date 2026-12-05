import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Search,
  ShieldCheck,
  ShieldAlert,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';
import { formatDisplayDate, getTodayDateKey } from '../lib/whatsapp';
import type {
  ClinicProfile,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../types/clinic';

interface AdminSubscriptionPageProps {
  currentClinic: ClinicProfile;
  allClinics: ClinicProfile[];
  isSuperAdmin: boolean;
  adminRulesNotice: string | null;
  onExtendSubscription: (
    targetClinicId: string,
    updates: {
      subscriptionValidUntil: string;
      subscriptionPlan: SubscriptionPlan;
      subscriptionStatus: SubscriptionStatus;
      subscriptionNotes?: string;
    }
  ) => Promise<void>;
}

function addDaysFromDate(baseDateKey: string, days: number): string {
  const todayKey = getTodayDateKey();
  const effectiveBase =
    baseDateKey && baseDateKey > todayKey ? baseDateKey : todayKey;
  const parts = effectiveBase.split('-').map(Number);
  const dt =
    parts.length === 3
      ? new Date(parts[0], parts[1] - 1, parts[2] + days)
      : new Date(Date.now() + days * 86400000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysFromToday(dateKey: string): number {
  const todayKey = getTodayDateKey();
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const [ey, em, ed] = dateKey.split('-').map(Number);
  if (!ey || !em || !ed) return 0;
  const todayMs = Date.UTC(ty, tm - 1, td);
  const expMs = Date.UTC(ey, em - 1, ed);
  return Math.round((expMs - todayMs) / 86400000);
}

export function AdminSubscriptionPage({
  currentClinic,
  allClinics,
  isSuperAdmin,
  adminRulesNotice,
  onExtendSubscription,
}: AdminSubscriptionPageProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(currentClinic.id);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clinicsList = useMemo(() => {
    const base = allClinics.length > 0 ? allClinics : [currentClinic];
    const q = search.trim().toLowerCase();
    return base.filter((c) => {
      if (!q) return true;
      return (
        c.clinicName.toLowerCase().includes(q) ||
        c.doctorName.toLowerCase().includes(q) ||
        c.clinicPhone.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [allClinics, currentClinic, search]);

  const activeClinic = useMemo(() => {
    const base = allClinics.length > 0 ? allClinics : [currentClinic];
    return base.find((c) => c.id === selectedId) || currentClinic;
  }, [allClinics, currentClinic, selectedId]);

  const [validUntil, setValidUntil] = useState<string>(
    activeClinic.subscriptionValidUntil || addDaysFromDate(getTodayDateKey(), 30)
  );
  const [plan, setPlan] = useState<SubscriptionPlan>(
    activeClinic.subscriptionPlan || 'Trial'
  );
  const [status, setStatus] = useState<SubscriptionStatus>(
    activeClinic.subscriptionStatus || 'active'
  );
  const [notes, setNotes] = useState<string>(activeClinic.subscriptionNotes || '');

  function selectClinicRow(c: ClinicProfile) {
    setSelectedId(c.id);
    setValidUntil(c.subscriptionValidUntil || addDaysFromDate(getTodayDateKey(), 30));
    setPlan(c.subscriptionPlan || 'Trial');
    setStatus(c.subscriptionStatus || 'active');
    setNotes(c.subscriptionNotes || '');
    setFeedback(null);
    setError(null);
  }

  const metrics = useMemo(() => {
    const base = allClinics.length > 0 ? allClinics : [currentClinic];
    let activeCount = 0;
    let expiringSoon = 0;
    let expiredCount = 0;
    for (const c of base) {
      const exp = c.subscriptionValidUntil || getTodayDateKey();
      const daysLeft = diffDaysFromToday(exp);
      if (c.subscriptionStatus === 'suspended' || daysLeft < 0) {
        expiredCount += 1;
      } else {
        activeCount += 1;
        if (daysLeft <= 7) expiringSoon += 1;
      }
    }
    return {
      total: base.length,
      activeCount,
      expiringSoon,
      expiredCount,
    };
  }, [allClinics, currentClinic]);

  async function handleQuickExtend(days: number, nextPlan: SubscriptionPlan) {
    const currentExp = activeClinic.subscriptionValidUntil || getTodayDateKey();
    const newDate = addDaysFromDate(currentExp, days);
    setValidUntil(newDate);
    setPlan(nextPlan);
    setStatus('active');
    setError(null);
    setSaving(true);
    try {
      await onExtendSubscription(activeClinic.id, {
        subscriptionValidUntil: newDate,
        subscriptionPlan: nextPlan,
        subscriptionStatus: 'active',
        subscriptionNotes: notes,
      });
      setFeedback(
        `${activeClinic.clinicName} valid until ${formatDisplayDate(newDate)} (+${days} days)`
      );
      triggerHaptic('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extend validity.');
    } finally {
      setSaving(false);
    }
  }

  async function handleManualSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSaving(true);
    try {
      await onExtendSubscription(activeClinic.id, {
        subscriptionValidUntil: validUntil,
        subscriptionPlan: plan,
        subscriptionStatus: status,
        subscriptionNotes: notes,
      });
      setFeedback(
        `Updated ${activeClinic.clinicName} · Valid till ${formatDisplayDate(validUntil)}`
      );
      triggerHaptic('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update clinic validity.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Registered Clinics</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {metrics.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Active Subscriptions</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-700">
            {metrics.activeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Expiring Within 7 Days</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-amber-700">
            {metrics.expiringSoon}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs font-medium text-slate-500">Expired / Suspended</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-rose-700">
            {metrics.expiredCount}
          </p>
        </div>
      </div>

      {adminRulesNotice && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {adminRulesNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Clinics Directory */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  Admin Clinic Accounts
                </h2>
                <p className="text-xs text-slate-500">
                  {isSuperAdmin
                    ? 'Super Admin mode · select a clinic to extend validity date'
                    : 'Current clinic validity & plan'}
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0" />
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search clinic, doctor, or phone..."
                className="w-full min-h-[42px] pl-9 pr-9 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {clinicsList.map((c) => {
              const exp = c.subscriptionValidUntil || getTodayDateKey();
              const daysLeft = diffDaysFromToday(exp);
              const isExpired = c.subscriptionStatus === 'suspended' || daysLeft < 0;
              const isSelected = c.id === activeClinic.id;

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectClinicRow(c)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {c.clinicName}
                      </p>
                      <p className="text-xs text-slate-600 truncate mt-0.5">
                        {c.doctorName} · {c.clinicPhone}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono-tabular font-bold shrink-0 ${
                        isExpired
                          ? 'text-rose-700'
                          : daysLeft <= 7
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {c.subscriptionStatus === 'suspended'
                        ? 'Suspended'
                        : daysLeft < 0
                        ? `Expired (${Math.abs(daysLeft)}d)`
                        : `${daysLeft}d left`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-mono-tabular text-slate-500">
                    Valid Till: {formatDisplayDate(exp)} · Plan: {c.subscriptionPlan || 'Trial'}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Tareekh Badhane (Validity Extension Panel) */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {activeClinic.clinicName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeClinic.doctorName} · ID: <span className="font-mono-tabular">{activeClinic.id}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-medium text-slate-500">Current Expiry Date</p>
              <p className="font-mono-tabular text-sm font-bold text-sky-800">
                {formatDisplayDate(
                  activeClinic.subscriptionValidUntil || getTodayDateKey()
                )}
              </p>
            </div>
          </div>

          {feedback && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs font-semibold text-rose-700">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1-Tap Validity Extension Buttons */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <CalendarPlus className="w-4 h-4 text-sky-700" />
              <span>Quick Validity Extension (1-Tap Date Renewal)</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickExtend(7, 'Trial')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-sky-50 hover:text-sky-800 text-xs font-bold text-slate-800 cursor-pointer"
              >
                +7 Days
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickExtend(30, 'Monthly')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-bold text-sky-800 cursor-pointer"
              >
                +1 Month
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickExtend(90, 'Quarterly')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-xs font-bold text-sky-800 cursor-pointer"
              >
                +3 Months
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickExtend(180, 'Annual')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800 cursor-pointer"
              >
                +6 Months
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickExtend(365, 'Annual')}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white cursor-pointer"
              >
                +1 Year
              </button>
            </div>
          </div>

          {/* Custom Date & Status Controls */}
          <form onSubmit={(e) => void handleManualSave(e)} className="space-y-4 pt-2 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="admin-expiry-date"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Custom Expiry Date
                </label>
                <input
                  id="admin-expiry-date"
                  type="date"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-plan"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Plan Type
                </label>
                <select
                  id="admin-plan"
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as SubscriptionPlan)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="Trial">Trial</option>
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Annual">Annual</option>
                  <option value="Lifetime">Lifetime</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Clinic Access Status
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                  {(['active', 'suspended'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`min-h-[36px] text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                        status === st
                          ? st === 'active'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-rose-600 text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-sub-notes"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Renewal / Payment Notes
              </label>
              <input
                id="admin-sub-notes"
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Renewed via UPI Rs. 999 for 1 year"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{saving ? 'Updating...' : 'Save Validity Date'}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
