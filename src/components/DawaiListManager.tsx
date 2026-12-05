import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Pill,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';
import { VALIDATION_LIMITS, type ClinicMedicine } from '../types/clinic';

interface DawaiListManagerProps {
  medicines: ClinicMedicine[];
  onAddMedicine: (input: {
    name: string;
    category: string;
    defaultDosage: string;
    defaultDuration: string;
    defaultInstructions: string;
    stockNote?: string;
  }) => Promise<void>;
  onUpdateMedicine: (
    medicineId: string,
    updates: Partial<ClinicMedicine>
  ) => Promise<void>;
  onDeleteMedicine: (medicineId: string) => Promise<void>;
}

const CATEGORIES = [
  'Fever & Pain',
  'Allergy & Cold',
  'Gastric / Acidity',
  'Antibiotic',
  'Pain & Ortho',
  'Cough & Respiratory',
  'Vitamins',
  'Hydration',
  'General',
] as const;

const DOSAGE_PRESETS = ['1-0-1', '1-0-0', '0-0-1', '1-1-1', 'SOS'] as const;
const DURATION_PRESETS = ['3 days', '5 days', '7 days', '10 days'] as const;

export function DawaiListManager({
  medicines,
  onAddMedicine,
  onUpdateMedicine,
  onDeleteMedicine,
}: DawaiListManagerProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('General');
  const [defaultDosage, setDefaultDosage] = useState('1-0-1');
  const [defaultDuration, setDefaultDuration] = useState('5 days');
  const [defaultInstructions, setDefaultInstructions] = useState('After food');
  const [stockNote, setStockNote] = useState('In Stock');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<ClinicMedicine>>({});

  const availableCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    medicines.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set);
  }, [medicines]);

  const filteredMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (selectedCategory !== 'All' && m.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.defaultInstructions.toLowerCase().includes(q)
      );
    });
  }, [medicines, search, selectedCategory]);

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (name.trim().length < 2) {
      setFormError('Please enter medicine name (at least 2 characters).');
      return;
    }

    setSaving(true);
    try {
      await onAddMedicine({
        name: name.trim(),
        category,
        defaultDosage,
        defaultDuration,
        defaultInstructions,
        stockNote,
      });
      setSavedToast(`${name.trim()} added to Medicine List`);
      triggerHaptic('success');
      setName('');
      setTimeout(() => setSavedToast(null), 2500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save medicine.');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(med: ClinicMedicine) {
    setEditingId(med.id);
    setEditDraft({
      name: med.name,
      category: med.category,
      defaultDosage: med.defaultDosage,
      defaultDuration: med.defaultDuration,
      defaultInstructions: med.defaultInstructions,
      stockNote: med.stockNote || 'In Stock',
    });
  }

  async function commitEdit(medId: string) {
    if (!editDraft.name || editDraft.name.trim().length < 2) return;
    await onUpdateMedicine(medId, {
      name: editDraft.name.trim(),
      category: editDraft.category || 'General',
      defaultDosage: editDraft.defaultDosage || '1-0-1',
      defaultDuration: editDraft.defaultDuration || '5 days',
      defaultInstructions: editDraft.defaultInstructions || 'After food',
      stockNote: editDraft.stockNote || 'In Stock',
    });
    triggerHaptic('success');
    setEditingId(null);
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add New Dawai Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Add to Medicine List
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Saved medicines appear as 1-tap presets in the Doctor Consultation Pad
              </p>
            </div>
            <Pill className="w-5 h-5 text-sky-700 shrink-0" />
          </div>

          {formError && (
            <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          {savedToast && (
            <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {savedToast}
            </div>
          )}

          <form onSubmit={(e) => void handleAddSubmit(e)} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="dawai-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Medicine Name &amp; Strength
              </label>
              <input
                id="dawai-name"
                type="text"
                required
                maxLength={VALIDATION_LIMITS.medicineNameMax}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tab. Augmentin 625mg"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="dawai-cat"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="dawai-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="dawai-stock"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Availability / Note
                </label>
                <select
                  id="dawai-stock"
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="In Stock">In Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Outside Rx">Outside Rx</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="dawai-dosage"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Default Dosage
                </label>
                <input
                  id="dawai-dosage"
                  type="text"
                  maxLength={40}
                  value={defaultDosage}
                  onChange={(e) => setDefaultDosage(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-200 rounded-xl"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {DOSAGE_PRESETS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDefaultDosage(d)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold cursor-pointer ${
                        defaultDosage === d
                          ? 'bg-sky-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="dawai-duration"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Default Duration
                </label>
                <input
                  id="dawai-duration"
                  type="text"
                  maxLength={40}
                  value={defaultDuration}
                  onChange={(e) => setDefaultDuration(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {DURATION_PRESETS.map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => setDefaultDuration(dur)}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        defaultDuration === dur
                          ? 'bg-sky-700 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {dur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="dawai-instructions"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Default Instructions
              </label>
              <input
                id="dawai-instructions"
                type="text"
                maxLength={150}
                value={defaultInstructions}
                onChange={(e) => setDefaultInstructions(e.target.value)}
                placeholder="e.g. After food"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Adding...' : 'Add to Medicine List'}</span>
            </button>
          </form>
        </section>

        {/* Right: Master Medicine Catalog */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Clinic Medicine List ({filteredMedicines.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Manage standard dosages, stock tags, and instructions (syncs offline too)
                </p>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicine name, category, or instructions..."
                className="w-full min-h-[44px] pl-10 pr-10 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-sky-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-sky-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredMedicines.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No medicines match your filter. Add a new medicine from the left form.
              </div>
            ) : (
              filteredMedicines.map((med) => {
                const isEditing = editingId === med.id;
                return (
                  <div
                    key={med.id}
                    className="p-4 sm:px-6 hover:bg-slate-50/70 transition-colors"
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={editDraft.name || ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, name: e.target.value }))
                            }
                            className="min-h-[40px] px-3 py-1.5 text-sm font-semibold bg-white border border-slate-300 rounded-xl"
                          />
                          <select
                            value={editDraft.stockNote || 'In Stock'}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, stockNote: e.target.value }))
                            }
                            className="min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                          >
                            <option value="In Stock">In Stock</option>
                            <option value="Low Stock">Low Stock</option>
                            <option value="Outside Rx">Outside Rx</option>
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <input
                            type="text"
                            value={editDraft.defaultDosage || ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, defaultDosage: e.target.value }))
                            }
                            placeholder="Dosage"
                            className="min-h-[38px] px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-xl"
                          />
                          <input
                            type="text"
                            value={editDraft.defaultDuration || ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, defaultDuration: e.target.value }))
                            }
                            placeholder="Duration"
                            className="min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                          />
                          <input
                            type="text"
                            value={editDraft.defaultInstructions || ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({
                                ...d,
                                defaultInstructions: e.target.value,
                              }))
                            }
                            placeholder="Instructions"
                            className="min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void commitEdit(med.id)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Update Medicine</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {med.name}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            <span className="font-medium text-sky-700">{med.category}</span>
                            {' · '}
                            <span className="font-mono-tabular font-semibold">
                              {med.defaultDosage}
                            </span>
                            {' · '}
                            <span>{med.defaultDuration}</span>
                            {med.defaultInstructions ? ` · ${med.defaultInstructions}` : ''}
                            {med.stockNote && (
                              <>
                                {' · '}
                                <span
                                  className={`font-semibold ${
                                    med.stockNote === 'Low Stock'
                                      ? 'text-amber-700'
                                      : med.stockNote === 'Outside Rx'
                                      ? 'text-slate-500'
                                      : 'text-emerald-700'
                                  }`}
                                >
                                  {med.stockNote}
                                </span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(med)}
                            aria-label={`Update ${med.name}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {!med.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => void onDeleteMedicine(med.id)}
                              aria-label={`Delete ${med.name}`}
                              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-slate-500 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
