import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CalendarDays, Users } from 'lucide-react';
import type { PatientVisit } from '../types/clinic';

interface ClinicAnalyticsProps {
  visits: PatientVisit[];
  visitsLoading: boolean;
}

interface DailyVisitPoint {
  dateKey: string;
  label: string;
  completed: number;
  waiting: number;
  total: number;
}

interface GenderSlice {
  name: 'Male' | 'Female' | 'Other';
  value: number;
  percentage: number;
  color: string;
}

const GENDER_COLORS: Record<'Male' | 'Female' | 'Other', string> = {
  Male: '#0369a1',
  Female: '#047857',
  Other: '#0f766e',
};

function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ClinicAnalytics({ visits, visitsLoading }: ClinicAnalyticsProps) {
  const {
    sevenDayData,
    sevenDayTotal,
    dailyAverage,
    monthLabel,
    monthTotal,
    monthRevenue,
    genderDistribution,
  } = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const currentMonthLabel = now.toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });

    // Build 7-day rolling window ending today
    const dayPoints: DailyVisitPoint[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = formatLocalDateKey(d);
      const label =
        offset === 0
          ? 'Today'
          : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

      dayPoints.push({
        dateKey: key,
        label,
        completed: 0,
        waiting: 0,
        total: 0,
      });
    }

    const dayIndex = new Map<string, DailyVisitPoint>(
      dayPoints.map((pt) => [pt.dateKey, pt])
    );

    const genderCounts: Record<'Male' | 'Female' | 'Other', number> = {
      Male: 0,
      Female: 0,
      Other: 0,
    };
    let currentMonthCount = 0;
    let currentMonthRev = 0;

    for (const visit of visits) {
      const point = dayIndex.get(visit.visitDate);
      if (point) {
        point.total += 1;
        if (visit.status === 'completed') {
          point.completed += 1;
        } else {
          point.waiting += 1;
        }
      }

      if (visit.visitDate.startsWith(currentMonthPrefix)) {
        currentMonthCount += 1;
        if (visit.paymentStatus === 'Paid' && typeof visit.consultationFee === 'number') {
          currentMonthRev += visit.consultationFee;
        }
        if (visit.gender === 'Male' || visit.gender === 'Female' || visit.gender === 'Other') {
          genderCounts[visit.gender] += 1;
        }
      }
    }

    const total7d = dayPoints.reduce((acc, item) => acc + item.total, 0);
    const avg7d = (total7d / 7).toFixed(1);

    const genderOrder: Array<'Male' | 'Female' | 'Other'> = ['Male', 'Female', 'Other'];
    const slices: GenderSlice[] = genderOrder
      .map((gender) => ({
        name: gender,
        value: genderCounts[gender],
        percentage:
          currentMonthCount > 0
            ? Math.round((genderCounts[gender] / currentMonthCount) * 100)
            : 0,
        color: GENDER_COLORS[gender],
      }))
      .filter((slice) => slice.value > 0);

    return {
      sevenDayData: dayPoints,
      sevenDayTotal: total7d,
      dailyAverage: avg7d,
      monthLabel: currentMonthLabel,
      monthTotal: currentMonthCount,
      monthRevenue: currentMonthRev,
      genderDistribution: slices,
    };
  }, [visits]);

  if (visitsLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="lg:col-span-5 h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Visits (Last 7 Days)</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-sky-700">
            {sevenDayTotal}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">7-Day Daily Average</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {dailyAverage}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Visits ({monthLabel})</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-700">
            {monthTotal}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Fee Collected ({monthLabel})</p>
          <p className="mt-1 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            ₹{monthRevenue.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Last 7 Days Bar Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Patient Visits · Last 7 Days
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daily consultation volume split by completed vs. waiting status
              </p>
            </div>
            <CalendarDays className="w-5 h-5 text-sky-700 shrink-0" />
          </div>

          <div className="mt-5 h-72 w-full">
            {sevenDayTotal === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
                <p className="text-sm font-semibold text-slate-800">
                  No patient visits recorded in the last 7 days
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-xs">
                  Register walk-in patients on the Receptionist Desk to see daily visit trends here.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sevenDayData}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as DailyVisitPoint;
                      return (
                        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-md text-xs space-y-1">
                          <p className="font-semibold text-slate-900">
                            {item.label} · <span className="font-mono-tabular">{item.dateKey}</span>
                          </p>
                          <p className="text-slate-700 font-mono-tabular">
                            Total Visits: <span className="font-bold">{item.total}</span>
                          </p>
                          <p className="text-emerald-700 font-mono-tabular">
                            Completed: <span className="font-semibold">{item.completed}</span>
                          </p>
                          <p className="text-sky-700 font-mono-tabular">
                            Waiting: <span className="font-semibold">{item.waiting}</span>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="completed"
                    stackId="visits"
                    name="Completed"
                    fill="#047857"
                    radius={[0, 0, 4, 4]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="waiting"
                    stackId="visits"
                    name="Waiting"
                    fill="#0369a1"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700" aria-hidden="true" />
              <span>Completed</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-700" aria-hidden="true" />
              <span>Waiting</span>
            </span>
          </div>
        </section>

        {/* Current Month Gender Distribution Pie Chart */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                Gender Distribution · {monthLabel}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Patient demographic breakdown for the current month
              </p>
            </div>
            <Users className="w-5 h-5 text-emerald-700 shrink-0" />
          </div>

          {monthTotal === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center text-center px-4">
              <Users className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                No visits recorded for {monthLabel}
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-xs">
                Gender distribution will populate automatically once patients are registered this month.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={genderDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={3}
                      stroke="#ffffff"
                      strokeWidth={2}
                    >
                      {genderDistribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const slice = payload[0].payload as GenderSlice;
                        return (
                          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-md text-xs">
                            <p className="font-semibold text-slate-900">{slice.name}</p>
                            <p className="text-slate-600 font-mono-tabular mt-0.5">
                              {slice.value} patients ({slice.percentage}%)
                            </p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 divide-y divide-slate-100">
                {genderDistribution.map((slice) => (
                  <div
                    key={slice.name}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-800">{slice.name}</span>
                    </div>
                    <div className="font-mono-tabular text-slate-700">
                      <span className="font-semibold text-slate-900">{slice.value}</span>
                      <span className="text-slate-400"> · {slice.percentage}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
