import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { ringClinicGhanti } from '../lib/ghanti';
import { getTodayDateKey } from '../lib/whatsapp';
import {
  DEFAULT_CLINIC_MEDICINES,
  SUPER_ADMIN_EMAIL,
  VALIDATION_LIMITS,
  type ClinicMedicine,
  type ClinicProfile,
  type ConsultationInput,
  type MedicineItem,
  type PatientRegistrationInput,
  type PatientVisit,
  type PaymentMode,
  type RxTemplate,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from '../types/clinic';

export interface ClinicSessionState {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  clinic: ClinicProfile | null;
  clinicLoading: boolean;
  visits: PatientVisit[];
  visitsLoading: boolean;
  rxTemplates: RxTemplate[];
  clinicMedicines: ClinicMedicine[];
  allClinics: ClinicProfile[];
  isSuperAdmin: boolean;
  adminRulesNotice: string | null;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  registerPatient: (input: PatientRegistrationInput) => Promise<PatientVisit>;
  updateWaitingVisit: (
    visitId: string,
    input: PatientRegistrationInput
  ) => Promise<void>;
  completeConsultation: (visitId: string, input: ConsultationInput) => Promise<void>;
  markPaymentPaid: (
    visitId: string,
    paymentMode: PaymentMode,
    consultationFee: number
  ) => Promise<void>;
  cancelWaitingVisit: (visitId: string) => Promise<void>;
  callPatientToken: (visit: PatientVisit, speak?: boolean) => Promise<void>;
  saveRxTemplate: (input: {
    name: string;
    diagnosis: string;
    medicines: MedicineItem[];
    doctorNotes: string;
  }) => Promise<void>;
  deleteRxTemplate: (templateId: string) => Promise<void>;
  addClinicMedicine: (input: {
    name: string;
    category: string;
    defaultDosage: string;
    defaultDuration: string;
    defaultInstructions: string;
    stockNote?: string;
  }) => Promise<void>;
  updateClinicMedicine: (
    medicineId: string,
    updates: Partial<ClinicMedicine>
  ) => Promise<void>;
  deleteClinicMedicine: (medicineId: string) => Promise<void>;
  updateClinicProfile: (updates: Partial<ClinicProfile>) => Promise<void>;
  extendClinicSubscription: (
    targetClinicId: string,
    updates: {
      subscriptionValidUntil: string;
      subscriptionPlan: SubscriptionPlan;
      subscriptionStatus: SubscriptionStatus;
      subscriptionNotes?: string;
    }
  ) => Promise<void>;
}

function addDaysToKey(baseDateKey: string, days: number): string {
  const parts = baseDateKey.split('-').map(Number);
  const dt =
    parts.length === 3
      ? new Date(parts[0], parts[1] - 1, parts[2] + days)
      : new Date(Date.now() + days * 86400000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or restricted
  }
}

function buildStarterMedicines(clinicId: string): ClinicMedicine[] {
  return DEFAULT_CLINIC_MEDICINES.map((item, idx) => ({
    ...item,
    id: `starter_med_${idx + 1}`,
    clinicId,
  }));
}

function buildDefaultClinic(user: User): Omit<ClinicProfile, 'id'> {
  const displayName = user.displayName?.trim() || 'Dr. A. Sharma';
  return {
    clinicName: 'CareDesk Care Center',
    doctorName: displayName.startsWith('Dr.') ? displayName : `Dr. ${displayName}`,
    doctorQualifications: 'MBBS, MD (General Medicine)',
    registrationNumber: 'MCI-REG-2026-4189',
    clinicAddress: '104 Health Avenue, Medical Enclave, Bengaluru 560001',
    clinicPhone: '+91 98000 12345',
    clinicTimings: 'Mon–Sat · 9:00 AM – 2:00 PM & 5:00 PM – 8:30 PM',
    doctorPin: '',
    ownerUid: user.uid,
    staffUids: [user.uid],
  };
}

function isOfflineLikeError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('failed-precondition') ||
    msg.includes('network')
  );
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

export function useClinicSession(): ClinicSessionState {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [clinic, setClinic] = useState<ClinicProfile | null>(null);
  const [clinicLoading, setClinicLoading] = useState(true);
  const [visits, setVisits] = useState<PatientVisit[]>([]);
  const [visitsLoading, setVisitsLoading] = useState(true);
  const [rxTemplates, setRxTemplates] = useState<RxTemplate[]>([]);
  const [customMedicines, setCustomMedicines] = useState<ClinicMedicine[]>([]);
  const [allClinics, setAllClinics] = useState<ClinicProfile[]>([]);
  const [adminRulesNotice, setAdminRulesNotice] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateKey());

  const isSuperAdmin = Boolean(
    user?.email && user.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
  );

  // Merge starter + custom clinic medicines, deduplicated by id
  const clinicMedicines = useMemo(() => {
    if (!clinic) return [];
    const customMap = new Map(customMedicines.map((m) => [m.id, m]));
    const starter = buildStarterMedicines(clinic.id).filter(
      (s) => !customMap.has(s.id) && !customMedicines.some((c) => c.name.toLowerCase() === s.name.toLowerCase())
    );
    return [...customMedicines, ...starter];
  }, [clinic, customMedicines]);

  // 1. Auth Listener (with local cache hydration for offline start)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setClinic(null);
        setVisits([]);
        setRxTemplates([]);
        setCustomMedicines([]);
        setAllClinics([]);
        setClinicLoading(false);
        setVisitsLoading(false);
      } else {
        const cachedClinic = readLocalJson<ClinicProfile | null>(
          `cliniq_clinic_${firebaseUser.uid}`,
          null
        );
        if (cachedClinic) {
          setClinic(cachedClinic);
          setVisits(
            readLocalJson<PatientVisit[]>(`cliniq_visits_${cachedClinic.id}`, [])
          );
          setCustomMedicines(
            readLocalJson<ClinicMedicine[]>(`cliniq_medicines_${cachedClinic.id}`, [])
          );
        }
      }
    });
    return () => unsub();
  }, []);

  // 2. Resolve or Bootstrap Clinic Profile when authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    const cachedClinic = readLocalJson<ClinicProfile | null>(
      `cliniq_clinic_${user.uid}`,
      null
    );
    if (!cachedClinic) {
      setClinicLoading(true);
    }

    async function loadOrInitClinic(activeUser: User) {
      try {
        const staffQuery = query(
          collection(db, 'clinics'),
          where('staffUids', 'array-contains', activeUser.uid)
        );
        const staffSnap = await getDocs(staffQuery);

        let targetClinicId: string | null = null;
        if (!staffSnap.empty) {
          const ownedDoc = staffSnap.docs.find((d) => d.data().ownerUid === activeUser.uid);
          targetClinicId = (ownedDoc || staffSnap.docs[0]).id;
        } else {
          const ownerQuery = query(
            collection(db, 'clinics'),
            where('ownerUid', '==', activeUser.uid)
          );
          const ownerSnap = await getDocs(ownerQuery);
          if (!ownerSnap.empty) {
            targetClinicId = ownerSnap.docs[0].id;
          }
        }

        if (!targetClinicId) {
          targetClinicId = `clinic_${activeUser.uid}`;
          const newClinicRef = doc(db, 'clinics', targetClinicId);
          const defaults = buildDefaultClinic(activeUser);
          const trialValidUntil = addDaysToKey(getTodayDateKey(), 30);

          try {
            await setDoc(newClinicRef, {
              ...defaults,
              subscriptionValidUntil: trialValidUntil,
              subscriptionPlan: 'Trial',
              subscriptionStatus: 'active',
              subscriptionNotes: '30-day complimentary trial',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (createErr) {
            if (isPermissionDeniedError(createErr)) {
              await setDoc(newClinicRef, {
                ...defaults,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              throw createErr;
            }
          }
        }

        if (cancelled) return;

        const clinicDocRef = doc(db, 'clinics', targetClinicId);
        const unsubClinic = onSnapshot(
          clinicDocRef,
          (snap) => {
            if (snap.exists()) {
              const localOverride = readLocalJson<Partial<ClinicProfile>>(
                `cliniq_sub_override_${snap.id}`,
                {}
              );
              const nextClinic: ClinicProfile = {
                id: snap.id,
                ...(snap.data() as Omit<ClinicProfile, 'id'>),
              };
              const mergedClinic: ClinicProfile = {
                ...nextClinic,
                subscriptionValidUntil:
                  nextClinic.subscriptionValidUntil ||
                  localOverride.subscriptionValidUntil ||
                  addDaysToKey(getTodayDateKey(), 30),
                subscriptionPlan:
                  nextClinic.subscriptionPlan ||
                  localOverride.subscriptionPlan ||
                  'Trial',
                subscriptionStatus:
                  nextClinic.subscriptionStatus ||
                  localOverride.subscriptionStatus ||
                  'active',
                subscriptionNotes:
                  nextClinic.subscriptionNotes ?? localOverride.subscriptionNotes ?? '',
              };
              setClinic(mergedClinic);
              writeLocalJson(`cliniq_clinic_${activeUser.uid}`, mergedClinic);
            }
            setClinicLoading(false);
          },
          (err) => {
            if (isOfflineLikeError(err) && cachedClinic) {
              setClinicLoading(false);
              return;
            }
            handleFirestoreError(err, OperationType.GET, `clinics/${targetClinicId}`);
          }
        );

        return unsubClinic;
      } catch (err) {
        if (!cancelled) {
          if (cachedClinic && isOfflineLikeError(err)) {
            setClinic(cachedClinic);
            setClinicLoading(false);
            return undefined;
          }
          setClinicLoading(false);
          handleFirestoreError(err, OperationType.GET, 'clinics');
        }
        return undefined;
      }
    }

    let unsubRef: (() => void) | undefined;
    void loadOrInitClinic(user).then((unsub) => {
      if (cancelled && unsub) {
        unsub();
      } else {
        unsubRef = unsub;
      }
    });

    return () => {
      cancelled = true;
      if (unsubRef) unsubRef();
    };
  }, [authReady, user]);

  // 3. Real-time Patient Visits Listener
  useEffect(() => {
    if (!authReady || !user || !clinic) {
      return;
    }

    const visitsPath = `clinics/${clinic.id}/visits`;
    const isOwner = clinic.ownerUid === user.uid;

    const visitsQuery = isOwner
      ? query(collection(db, 'clinics', clinic.id, 'visits'), where('ownerUid', '==', clinic.ownerUid))
      : query(collection(db, 'clinics', clinic.id, 'visits'), where('staffUids', 'array-contains', user.uid));

    const unsub = onSnapshot(
      visitsQuery,
      (snapshot) => {
        const list: PatientVisit[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<PatientVisit, 'id'>),
        }));
        setVisits(list);
        writeLocalJson(`cliniq_visits_${clinic.id}`, list);
        setVisitsLoading(false);
      },
      (err) => {
        setVisitsLoading(false);
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.LIST, visitsPath);
      }
    );

    return () => unsub();
  }, [authReady, user, clinic?.id]);

  // 4. Real-time Custom Rx Templates Listener
  useEffect(() => {
    if (!authReady || !user || !clinic) {
      return;
    }

    const templatesPath = `clinics/${clinic.id}/rxTemplates`;
    const isOwner = clinic.ownerUid === user.uid;

    const templatesQuery = isOwner
      ? query(
          collection(db, 'clinics', clinic.id, 'rxTemplates'),
          where('ownerUid', '==', clinic.ownerUid)
        )
      : query(
          collection(db, 'clinics', clinic.id, 'rxTemplates'),
          where('staffUids', 'array-contains', user.uid)
        );

    const unsub = onSnapshot(
      templatesQuery,
      (snapshot) => {
        const list: RxTemplate[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<RxTemplate, 'id'>),
        }));
        setRxTemplates(list);
        writeLocalJson(`cliniq_templates_${clinic.id}`, list);
      },
      (err) => {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.LIST, templatesPath);
      }
    );

    return () => unsub();
  }, [authReady, user, clinic?.id]);

  // 5. Real-time Custom Dawai List (Clinic Medicines) Listener + Local Offline Cache
  useEffect(() => {
    if (!authReady || !user || !clinic) {
      return;
    }

    const localMeds = readLocalJson<ClinicMedicine[]>(
      `cliniq_medicines_${clinic.id}`,
      []
    );
    if (localMeds.length > 0) {
      setCustomMedicines(localMeds);
    }

    const isOwner = clinic.ownerUid === user.uid;
    const medsQuery = isOwner
      ? query(
          collection(db, 'clinics', clinic.id, 'medicines'),
          where('ownerUid', '==', clinic.ownerUid)
        )
      : query(
          collection(db, 'clinics', clinic.id, 'medicines'),
          where('staffUids', 'array-contains', user.uid)
        );

    const unsub = onSnapshot(
      medsQuery,
      (snapshot) => {
        const list: ClinicMedicine[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<ClinicMedicine, 'id'>),
        }));
        setCustomMedicines(list);
        writeLocalJson(`cliniq_medicines_${clinic.id}`, list);
      },
      () => {
        // Fallback to localStorage cached medicines if offline or rules not yet updated
      }
    );

    return () => unsub();
  }, [authReady, user, clinic?.id]);

  // 6. Super Admin Listener for All Clinics (Tareekh Badhane Page)
  useEffect(() => {
    if (!authReady || !user || !clinic) return;

    if (!isSuperAdmin) {
      setAllClinics([clinic]);
      return;
    }

    setAdminRulesNotice(null);
    const unsub = onSnapshot(
      collection(db, 'clinics'),
      (snapshot) => {
        const list: ClinicProfile[] = snapshot.docs.map((d) => {
          const data = d.data() as Omit<ClinicProfile, 'id'>;
          const localOverride = readLocalJson<Partial<ClinicProfile>>(
            `cliniq_sub_override_${d.id}`,
            {}
          );
          return {
            id: d.id,
            ...data,
            subscriptionValidUntil:
              data.subscriptionValidUntil ||
              localOverride.subscriptionValidUntil ||
              addDaysToKey(getTodayDateKey(), 30),
            subscriptionPlan:
              data.subscriptionPlan || localOverride.subscriptionPlan || 'Trial',
            subscriptionStatus:
              data.subscriptionStatus || localOverride.subscriptionStatus || 'active',
            subscriptionNotes:
              data.subscriptionNotes ?? localOverride.subscriptionNotes ?? '',
          };
        });
        setAllClinics(list);
        setAdminRulesNotice(null);
      },
      (err) => {
        setAllClinics([clinic]);
        if (isPermissionDeniedError(err)) {
          setAdminRulesNotice(
            'Multi-clinic listing requires deploying updated firestore.rules to Firebase project caredesk-1. Active clinic management remains available.'
          );
        }
      }
    );

    return () => unsub();
  }, [authReady, user, clinic, isSuperAdmin]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const registerPatient = useCallback(
    async (input: PatientRegistrationInput): Promise<PatientVisit> => {
      if (!user || !clinic) {
        throw new Error('Clinic session not ready.');
      }

      const cleanName = input.patientName.trim().slice(0, VALIDATION_LIMITS.patientName.max);
      const cleanAge = Math.max(
        VALIDATION_LIMITS.age.min,
        Math.min(VALIDATION_LIMITS.age.max, Math.round(Number(input.age) || 0))
      );
      const cleanCountry = input.countryCode.trim();
      const cleanPhone = input.whatsappNumber
        .replace(/\D/g, '')
        .slice(0, VALIDATION_LIMITS.whatsappNumber.max);
      const cleanSymptoms = input.symptoms.trim().slice(0, VALIDATION_LIMITS.symptoms.max);

      const cleanVitals = {
        bp: input.vitals.bp.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        temp: input.vitals.temp.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        weight: input.vitals.weight.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        spo2: input.vitals.spo2.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
      };

      const cleanFee = Math.max(
        0,
        Math.min(VALIDATION_LIMITS.feeMax, Math.round(Number(input.consultationFee) || 0))
      );

      if (!cleanName) throw new Error('Patient name is required.');
      if (!VALIDATION_LIMITS.countryCode.pattern.test(cleanCountry)) {
        throw new Error('Valid country code (e.g. +91) is required.');
      }
      if (!VALIDATION_LIMITS.whatsappNumber.pattern.test(cleanPhone)) {
        throw new Error('Enter a valid 6–15 digit WhatsApp number.');
      }
      if (!cleanSymptoms) throw new Error('Primary symptoms are required.');

      const todayKey = getTodayDateKey();
      const counterRef = doc(db, 'clinics', clinic.id, 'counters', todayKey);
      const boundedStaff = Array.isArray(clinic.staffUids)
        ? clinic.staffUids.slice(0, 10)
        : [clinic.ownerUid];

      const buildVisitPayload = (nextToken: number) => {
        const tokenStr = String(nextToken).padStart(3, '0');
        const tokenFormatted = `#${tokenStr}`;
        const visitId = `CLQ-${todayKey.replace(/-/g, '')}-${tokenStr}`;
        return {
          visitId,
          visitDate: todayKey,
          tokenNumber: nextToken,
          tokenFormatted,
          patientName: cleanName,
          age: cleanAge,
          gender: input.gender,
          countryCode: cleanCountry,
          whatsappNumber: cleanPhone,
          symptoms: cleanSymptoms,
          vitals: cleanVitals,
          consultationFee: cleanFee,
          paymentMode: input.paymentMode,
          paymentStatus: input.paymentStatus,
          status: 'waiting' as const,
          diagnosis: '',
          medicines: [],
          doctorNotes: '',
          followUpDate: '',
          clinicId: clinic.id,
          ownerUid: clinic.ownerUid,
          createdByUid: user.uid,
          staffUids: boundedStaff,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
      };

      // Offline-first fallback when internet is off ("bina internet")
      const createOfflineVisit = (): PatientVisit => {
        const todayMaxToken = visits
          .filter((v) => v.visitDate === todayKey)
          .reduce((max, v) => Math.max(max, v.tokenNumber), 0);
        const localCounterKey = `cliniq_offline_counter_${clinic.id}_${todayKey}`;
        const storedCounter = readLocalJson<number>(localCounterKey, 0);
        const nextToken = Math.max(todayMaxToken, storedCounter) + 1;
        writeLocalJson(localCounterKey, nextToken);

        const payload = buildVisitPayload(nextToken);
        const visitRef = doc(db, 'clinics', clinic.id, 'visits', payload.visitId);
        // Fire-and-forget queued write in Firestore offline cache
        void setDoc(counterRef, {
          dateKey: todayKey,
          lastToken: nextToken,
          ownerUid: clinic.ownerUid,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        void setDoc(visitRef, payload).catch(() => {});

        const created: PatientVisit = {
          id: payload.visitId,
          ...payload,
        };
        setVisits((prev) => {
          const next = prev.some((v) => v.id === created.id) ? prev : [...prev, created];
          writeLocalJson(`cliniq_visits_${clinic.id}`, next);
          return next;
        });
        setSelectedDate(todayKey);
        return created;
      };

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return createOfflineVisit();
      }

      try {
        const createdVisit = await runTransaction(db, async (tx) => {
          const counterSnap = await tx.get(counterRef);
          let nextToken = 1;

          if (counterSnap.exists()) {
            const currentLast = Number(counterSnap.data().lastToken) || 0;
            nextToken = currentLast + 1;
            tx.update(counterRef, {
              lastToken: nextToken,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(counterRef, {
              dateKey: todayKey,
              lastToken: 1,
              ownerUid: clinic.ownerUid,
              updatedAt: serverTimestamp(),
            });
          }

          const payload = buildVisitPayload(nextToken);
          const visitRef = doc(db, 'clinics', clinic.id, 'visits', payload.visitId);
          tx.set(visitRef, payload);

          return {
            id: payload.visitId,
            ...payload,
          } as PatientVisit;
        });

        setSelectedDate(todayKey);
        return createdVisit;
      } catch (err) {
        if (isOfflineLikeError(err)) {
          return createOfflineVisit();
        }
        handleFirestoreError(err, OperationType.WRITE, `clinics/${clinic.id}/visits`);
      }
    },
    [user, clinic, visits]
  );

  const updateWaitingVisit = useCallback(
    async (visitId: string, input: PatientRegistrationInput): Promise<void> => {
      if (!user || !clinic) throw new Error('Clinic session not ready.');

      const cleanName = input.patientName.trim().slice(0, VALIDATION_LIMITS.patientName.max);
      const cleanAge = Math.max(
        VALIDATION_LIMITS.age.min,
        Math.min(VALIDATION_LIMITS.age.max, Math.round(Number(input.age) || 0))
      );
      const cleanCountry = input.countryCode.trim();
      const cleanPhone = input.whatsappNumber
        .replace(/\D/g, '')
        .slice(0, VALIDATION_LIMITS.whatsappNumber.max);
      const cleanSymptoms = input.symptoms.trim().slice(0, VALIDATION_LIMITS.symptoms.max);
      const cleanVitals = {
        bp: input.vitals.bp.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        temp: input.vitals.temp.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        weight: input.vitals.weight.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        spo2: input.vitals.spo2.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
      };
      const cleanFee = Math.max(
        0,
        Math.min(VALIDATION_LIMITS.feeMax, Math.round(Number(input.consultationFee) || 0))
      );

      if (!cleanName) throw new Error('Patient name is required.');
      if (!VALIDATION_LIMITS.whatsappNumber.pattern.test(cleanPhone)) {
        throw new Error('Enter a valid 6–15 digit WhatsApp number.');
      }
      if (!cleanSymptoms) throw new Error('Primary symptoms are required.');

      const patch = {
        patientName: cleanName,
        age: cleanAge,
        gender: input.gender,
        countryCode: cleanCountry,
        whatsappNumber: cleanPhone,
        symptoms: cleanSymptoms,
        vitals: cleanVitals,
        consultationFee: cleanFee,
        paymentMode: input.paymentMode,
        paymentStatus: input.paymentMode === 'Free' ? ('Paid' as const) : input.paymentStatus,
      };

      setVisits((prev) => {
        const next = prev.map((v) => (v.id === visitId ? { ...v, ...patch } : v));
        writeLocalJson(`cliniq_visits_${clinic.id}`, next);
        return next;
      });

      const visitPath = `clinics/${clinic.id}/visits/${visitId}`;
      try {
        await updateDoc(doc(db, 'clinics', clinic.id, 'visits', visitId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.UPDATE, visitPath);
      }
    },
    [user, clinic]
  );

  const completeConsultation = useCallback(
    async (visitId: string, input: ConsultationInput): Promise<void> => {
      if (!user || !clinic) throw new Error('Clinic session not ready.');

      const cleanDiagnosis = input.diagnosis.trim().slice(0, VALIDATION_LIMITS.diagnosis.max);
      if (!cleanDiagnosis) {
        throw new Error('Clinical diagnosis is required before completing consultation.');
      }

      const cleanMedicines = input.medicines
        .filter((m) => m.name.trim().length > 0)
        .slice(0, VALIDATION_LIMITS.medicinesMax)
        .map((m) => ({
          name: m.name.trim().slice(0, VALIDATION_LIMITS.medicineNameMax),
          dosage: (m.dosage.trim() || '1-0-1').slice(0, VALIDATION_LIMITS.medicineDosageMax),
          duration: (m.duration.trim() || '5 days').slice(0, VALIDATION_LIMITS.medicineDurationMax),
          instructions: m.instructions.trim().slice(0, VALIDATION_LIMITS.medicineInstructionsMax),
        }));

      const cleanNotes = input.doctorNotes.trim().slice(0, VALIDATION_LIMITS.doctorNotes.max);
      const cleanFollowUp =
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.followUpDate) ? input.followUpDate : '';
      const cleanVitals = {
        bp: input.vitals.bp.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        temp: input.vitals.temp.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        weight: input.vitals.weight.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
        spo2: input.vitals.spo2.trim().slice(0, VALIDATION_LIMITS.vitalFieldMax),
      };

      setVisits((prev) => {
        const next = prev.map((v) =>
          v.id === visitId
            ? {
                ...v,
                status: 'completed' as const,
                diagnosis: cleanDiagnosis,
                medicines: cleanMedicines,
                doctorNotes: cleanNotes,
                followUpDate: cleanFollowUp,
                vitals: cleanVitals,
              }
            : v
        );
        writeLocalJson(`cliniq_visits_${clinic.id}`, next);
        return next;
      });

      const visitPath = `clinics/${clinic.id}/visits/${visitId}`;

      try {
        await updateDoc(doc(db, 'clinics', clinic.id, 'visits', visitId), {
          status: 'completed',
          diagnosis: cleanDiagnosis,
          medicines: cleanMedicines,
          doctorNotes: cleanNotes,
          followUpDate: cleanFollowUp,
          vitals: cleanVitals,
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.UPDATE, visitPath);
      }
    },
    [user, clinic]
  );

  const markPaymentPaid = useCallback(
    async (
      visitId: string,
      paymentMode: PaymentMode,
      consultationFee: number
    ): Promise<void> => {
      if (!user || !clinic) return;
      const cleanFee = Math.max(
        0,
        Math.min(VALIDATION_LIMITS.feeMax, Math.round(Number(consultationFee) || 0))
      );

      setVisits((prev) => {
        const next = prev.map((v) =>
          v.id === visitId
            ? { ...v, paymentStatus: 'Paid' as const, paymentMode, consultationFee: cleanFee }
            : v
        );
        writeLocalJson(`cliniq_visits_${clinic.id}`, next);
        return next;
      });

      const visitPath = `clinics/${clinic.id}/visits/${visitId}`;
      try {
        await updateDoc(doc(db, 'clinics', clinic.id, 'visits', visitId), {
          paymentStatus: 'Paid',
          paymentMode,
          consultationFee: cleanFee,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.UPDATE, visitPath);
      }
    },
    [user, clinic]
  );

  const cancelWaitingVisit = useCallback(
    async (visitId: string): Promise<void> => {
      if (!user || !clinic) return;
      setVisits((prev) => {
        const next = prev.filter((v) => v.id !== visitId);
        writeLocalJson(`cliniq_visits_${clinic.id}`, next);
        return next;
      });

      const visitPath = `clinics/${clinic.id}/visits/${visitId}`;
      try {
        await deleteDoc(doc(db, 'clinics', clinic.id, 'visits', visitId));
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.DELETE, visitPath);
      }
    },
    [user, clinic]
  );

  const callPatientToken = useCallback(
    async (visit: PatientVisit, speak = true): Promise<void> => {
      if (!clinic) return;
      ringClinicGhanti({
        tokenNumber: visit.tokenNumber,
        patientName: visit.patientName,
        doctorName: clinic.doctorName,
        speak,
      });

      const nowMs = Date.now();
      setClinic((prev) =>
        prev
          ? {
              ...prev,
              lastCalledVisitId: visit.id,
              lastCalledToken: visit.tokenFormatted,
              lastCalledPatientName: visit.patientName,
              lastCalledAt: nowMs,
            }
          : prev
      );

      try {
        await updateDoc(doc(db, 'clinics', clinic.id), {
          lastCalledVisitId: visit.id,
          lastCalledToken: visit.tokenFormatted,
          lastCalledPatientName: visit.patientName,
          lastCalledAt: nowMs,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if offline or rules not yet updated
      }
    },
    [clinic]
  );

  const saveRxTemplate = useCallback(
    async (input: {
      name: string;
      diagnosis: string;
      medicines: MedicineItem[];
      doctorNotes: string;
    }): Promise<void> => {
      if (!user || !clinic) throw new Error('Clinic session not ready.');

      const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.templateName.max);
      const cleanDiagnosis = input.diagnosis.trim().slice(0, VALIDATION_LIMITS.diagnosis.max);
      if (cleanName.length < 2) throw new Error('Template name must be at least 2 characters.');
      if (!cleanDiagnosis) throw new Error('Diagnosis is required to save a template.');

      const cleanMedicines = input.medicines
        .filter((m) => m.name.trim().length > 0)
        .slice(0, VALIDATION_LIMITS.medicinesMax)
        .map((m) => ({
          name: m.name.trim().slice(0, VALIDATION_LIMITS.medicineNameMax),
          dosage: (m.dosage.trim() || '1-0-1').slice(0, VALIDATION_LIMITS.medicineDosageMax),
          duration: (m.duration.trim() || '5 days').slice(0, VALIDATION_LIMITS.medicineDurationMax),
          instructions: m.instructions.trim().slice(0, VALIDATION_LIMITS.medicineInstructionsMax),
        }));

      const cleanNotes = input.doctorNotes.trim().slice(0, VALIDATION_LIMITS.doctorNotes.max);
      const templateId = `tpl_${Date.now()}`;
      const templatePath = `clinics/${clinic.id}/rxTemplates/${templateId}`;
      const boundedStaff = Array.isArray(clinic.staffUids)
        ? clinic.staffUids.slice(0, 10)
        : [clinic.ownerUid];

      try {
        await setDoc(doc(db, 'clinics', clinic.id, 'rxTemplates', templateId), {
          name: cleanName,
          diagnosis: cleanDiagnosis,
          medicines: cleanMedicines,
          doctorNotes: cleanNotes,
          clinicId: clinic.id,
          ownerUid: clinic.ownerUid,
          staffUids: boundedStaff,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.CREATE, templatePath);
      }
    },
    [user, clinic]
  );

  const deleteRxTemplate = useCallback(
    async (templateId: string): Promise<void> => {
      if (!user || !clinic) return;
      const templatePath = `clinics/${clinic.id}/rxTemplates/${templateId}`;
      try {
        await deleteDoc(doc(db, 'clinics', clinic.id, 'rxTemplates', templateId));
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.DELETE, templatePath);
      }
    },
    [user, clinic]
  );

  const addClinicMedicine = useCallback(
    async (input: {
      name: string;
      category: string;
      defaultDosage: string;
      defaultDuration: string;
      defaultInstructions: string;
      stockNote?: string;
    }): Promise<void> => {
      if (!user || !clinic) throw new Error('Clinic session not ready.');
      const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.medicineNameMax);
      if (cleanName.length < 2) throw new Error('Medicine name is required.');

      const medId = `med_${Date.now()}`;
      const boundedStaff = Array.isArray(clinic.staffUids)
        ? clinic.staffUids.slice(0, 10)
        : [clinic.ownerUid];

      const newMed: ClinicMedicine = {
        id: medId,
        name: cleanName,
        category: input.category.trim() || 'General',
        defaultDosage: (input.defaultDosage.trim() || '1-0-1').slice(0, 40),
        defaultDuration: (input.defaultDuration.trim() || '5 days').slice(0, 40),
        defaultInstructions: (input.defaultInstructions.trim() || 'After food').slice(0, 150),
        stockNote: (input.stockNote?.trim() || 'In Stock').slice(0, 60),
        clinicId: clinic.id,
        ownerUid: clinic.ownerUid,
        staffUids: boundedStaff,
      };

      setCustomMedicines((prev) => {
        const next = [newMed, ...prev];
        writeLocalJson(`cliniq_medicines_${clinic.id}`, next);
        return next;
      });

      try {
        await setDoc(doc(db, 'clinics', clinic.id, 'medicines', medId), {
          ...newMed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Persisted locally if offline or rules not yet updated
      }
    },
    [user, clinic]
  );

  const updateClinicMedicine = useCallback(
    async (medicineId: string, updates: Partial<ClinicMedicine>): Promise<void> => {
      if (!user || !clinic) return;

      const isStarter = medicineId.startsWith('starter_med_');
      const existingStarter = isStarter
        ? buildStarterMedicines(clinic.id).find((s) => s.id === medicineId)
        : undefined;

      const boundedStaff = Array.isArray(clinic.staffUids)
        ? clinic.staffUids.slice(0, 10)
        : [clinic.ownerUid];

      if (existingStarter) {
        const cloned: ClinicMedicine = {
          ...existingStarter,
          ...updates,
          id: `med_${Date.now()}`,
          isBuiltIn: false,
          clinicId: clinic.id,
          ownerUid: clinic.ownerUid,
          staffUids: boundedStaff,
        };
        setCustomMedicines((prev) => {
          const next = [cloned, ...prev];
          writeLocalJson(`cliniq_medicines_${clinic.id}`, next);
          return next;
        });
        try {
          await setDoc(doc(db, 'clinics', clinic.id, 'medicines', cloned.id), {
            ...cloned,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Local cache kept
        }
        return;
      }

      setCustomMedicines((prev) => {
        const next = prev.map((m) => (m.id === medicineId ? { ...m, ...updates } : m));
        writeLocalJson(`cliniq_medicines_${clinic.id}`, next);
        return next;
      });

      try {
        await updateDoc(doc(db, 'clinics', clinic.id, 'medicines', medicineId), {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Local cache kept
      }
    },
    [user, clinic]
  );

  const deleteClinicMedicine = useCallback(
    async (medicineId: string): Promise<void> => {
      if (!user || !clinic) return;

      setCustomMedicines((prev) => {
        const next = prev.filter((m) => m.id !== medicineId);
        writeLocalJson(`cliniq_medicines_${clinic.id}`, next);
        return next;
      });

      if (!medicineId.startsWith('starter_med_')) {
        try {
          await deleteDoc(doc(db, 'clinics', clinic.id, 'medicines', medicineId));
        } catch {
          // Removed locally
        }
      }
    },
    [user, clinic]
  );

  const updateClinicProfile = useCallback(
    async (updates: Partial<ClinicProfile>): Promise<void> => {
      if (!user || !clinic) return;
      const clinicPath = `clinics/${clinic.id}`;

      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (updates.clinicName !== undefined) {
        payload.clinicName = updates.clinicName.trim().slice(0, VALIDATION_LIMITS.clinicName.max);
      }
      if (updates.doctorName !== undefined) {
        payload.doctorName = updates.doctorName.trim().slice(0, VALIDATION_LIMITS.doctorName.max);
      }
      if (updates.doctorQualifications !== undefined) {
        payload.doctorQualifications = updates.doctorQualifications
          .trim()
          .slice(0, VALIDATION_LIMITS.doctorQualifications.max);
      }
      if (updates.registrationNumber !== undefined) {
        payload.registrationNumber = updates.registrationNumber
          .trim()
          .slice(0, VALIDATION_LIMITS.registrationNumber.max);
      }
      if (updates.clinicAddress !== undefined) {
        payload.clinicAddress = updates.clinicAddress.trim().slice(0, VALIDATION_LIMITS.clinicAddress.max);
      }
      if (updates.clinicPhone !== undefined) {
        payload.clinicPhone = updates.clinicPhone.trim().slice(0, VALIDATION_LIMITS.clinicPhone.max);
      }
      if (updates.clinicTimings !== undefined) {
        payload.clinicTimings = updates.clinicTimings.trim().slice(0, VALIDATION_LIMITS.clinicTimings.max);
      }
      if (updates.doctorPin !== undefined) {
        const cleanPin = updates.doctorPin.replace(/\D/g, '').slice(0, 6);
        payload.doctorPin = cleanPin;
      }
      if (updates.staffUids !== undefined) {
        const deduped = Array.from(new Set([clinic.ownerUid, ...updates.staffUids]))
          .filter((u) => /^[a-zA-Z0-9_-]+$/.test(u))
          .slice(0, 10);
        payload.staffUids = deduped;
      }

      try {
        await updateDoc(doc(db, 'clinics', clinic.id), payload);
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        handleFirestoreError(err, OperationType.UPDATE, clinicPath);
      }
    },
    [user, clinic]
  );

  const extendClinicSubscription = useCallback(
    async (
      targetClinicId: string,
      updates: {
        subscriptionValidUntil: string;
        subscriptionPlan: SubscriptionPlan;
        subscriptionStatus: SubscriptionStatus;
        subscriptionNotes?: string;
      }
    ): Promise<void> => {
      if (!user) throw new Error('Sign in required.');
      const cleanDate = updates.subscriptionValidUntil.trim();
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(cleanDate)) {
        throw new Error('Please choose a valid expiry date (YYYY-MM-DD).');
      }

      const patch = {
        subscriptionValidUntil: cleanDate,
        subscriptionPlan: updates.subscriptionPlan,
        subscriptionStatus: updates.subscriptionStatus,
        subscriptionNotes: (updates.subscriptionNotes || '').trim().slice(0, 200),
      };

      writeLocalJson(`cliniq_sub_override_${targetClinicId}`, patch);

      if (clinic?.id === targetClinicId) {
        setClinic((prev) => (prev ? { ...prev, ...patch } : prev));
      }
      setAllClinics((prev) =>
        prev.map((c) => (c.id === targetClinicId ? { ...c, ...patch } : c))
      );

      try {
        await updateDoc(doc(db, 'clinics', targetClinicId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineLikeError(err)) return;
        if (isPermissionDeniedError(err)) {
          setAdminRulesNotice(
            'Updated locally. Deploy updated firestore.rules to caredesk-1 so Super Admin subscription updates sync across all devices.'
          );
          return;
        }
        handleFirestoreError(err, OperationType.UPDATE, `clinics/${targetClinicId}`);
      }
    },
    [user, clinic]
  );

  return {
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
  };
}
