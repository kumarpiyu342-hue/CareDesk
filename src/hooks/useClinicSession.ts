import { useEffect, useState, useCallback } from 'react';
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
import { getTodayDateKey } from '../lib/whatsapp';
import {
  VALIDATION_LIMITS,
  type ClinicProfile,
  type ConsultationInput,
  type MedicineItem,
  type PatientRegistrationInput,
  type PatientVisit,
  type PaymentMode,
  type RxTemplate,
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
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  registerPatient: (input: PatientRegistrationInput) => Promise<PatientVisit>;
  completeConsultation: (visitId: string, input: ConsultationInput) => Promise<void>;
  markPaymentPaid: (
    visitId: string,
    paymentMode: PaymentMode,
    consultationFee: number
  ) => Promise<void>;
  cancelWaitingVisit: (visitId: string) => Promise<void>;
  saveRxTemplate: (input: {
    name: string;
    diagnosis: string;
    medicines: MedicineItem[];
    doctorNotes: string;
  }) => Promise<void>;
  deleteRxTemplate: (templateId: string) => Promise<void>;
  updateClinicProfile: (updates: Partial<ClinicProfile>) => Promise<void>;
}

function buildDefaultClinic(user: User): Omit<ClinicProfile, 'id'> {
  const displayName = user.displayName?.trim() || 'Dr. A. Sharma';
  return {
    clinicName: 'CLINIQ Care Center',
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

export function useClinicSession(): ClinicSessionState {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [clinic, setClinic] = useState<ClinicProfile | null>(null);
  const [clinicLoading, setClinicLoading] = useState(true);
  const [visits, setVisits] = useState<PatientVisit[]>([]);
  const [visitsLoading, setVisitsLoading] = useState(true);
  const [rxTemplates, setRxTemplates] = useState<RxTemplate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateKey());

  // 1. Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setClinic(null);
        setVisits([]);
        setRxTemplates([]);
        setClinicLoading(false);
        setVisitsLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // 2. Resolve or Bootstrap Clinic Profile when authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    setClinicLoading(true);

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
          await setDoc(newClinicRef, {
            ...defaults,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (cancelled) return;

        const clinicDocRef = doc(db, 'clinics', targetClinicId);
        const unsubClinic = onSnapshot(
          clinicDocRef,
          (snap) => {
            if (snap.exists()) {
              setClinic({ id: snap.id, ...(snap.data() as Omit<ClinicProfile, 'id'>) });
            }
            setClinicLoading(false);
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `clinics/${targetClinicId}`);
          }
        );

        return unsubClinic;
      } catch (err) {
        if (!cancelled) {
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

    setVisitsLoading(true);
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
        setVisitsLoading(false);
      },
      (err) => {
        setVisitsLoading(false);
        handleFirestoreError(err, OperationType.LIST, visitsPath);
      }
    );

    return () => unsub();
  }, [authReady, user, clinic]);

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
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, templatesPath);
      }
    );

    return () => unsub();
  }, [authReady, user, clinic]);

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

          const tokenStr = String(nextToken).padStart(3, '0');
          const tokenFormatted = `#${tokenStr}`;
          const visitId = `CLQ-${todayKey.replace(/-/g, '')}-${tokenStr}`;
          const visitRef = doc(db, 'clinics', clinic.id, 'visits', visitId);

          const boundedStaff = Array.isArray(clinic.staffUids)
            ? clinic.staffUids.slice(0, 10)
            : [clinic.ownerUid];

          const payload = {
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

          tx.set(visitRef, payload);

          return {
            id: visitId,
            ...payload,
          } as PatientVisit;
        });

        setSelectedDate(todayKey);
        return createdVisit;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `clinics/${clinic.id}/visits`);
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
      const visitPath = `clinics/${clinic.id}/visits/${visitId}`;
      try {
        await updateDoc(doc(db, 'clinics', clinic.id, 'visits', visitId), {
          paymentStatus: 'Paid',
          paymentMode,
          consultationFee: cleanFee,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, visitPath);
      }
    },
    [user, clinic]
  );

  const cancelWaitingVisit = useCallback(
    async (visitId: string): Promise<void> => {
      if (!user || !clinic) return;
      const visitPath = `clinics/${clinic.id}/visits/${visitId}`;
      try {
        await deleteDoc(doc(db, 'clinics', clinic.id, 'visits', visitId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, visitPath);
      }
    },
    [user, clinic]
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
        handleFirestoreError(err, OperationType.DELETE, templatePath);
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
        handleFirestoreError(err, OperationType.UPDATE, clinicPath);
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
  };
}
