export type VisitStatus = 'waiting' | 'completed';
export type GenderOption = 'Male' | 'Female' | 'Other';
export type WorkspaceRole =
  | 'receptionist'
  | 'doctor'
  | 'medicines'
  | 'history'
  | 'analytics'
  | 'admin';
export type PaymentMode = 'Cash' | 'UPI' | 'Card' | 'Free';
export type PaymentStatus = 'Paid' | 'Pending';
export type SubscriptionPlan = 'Trial' | 'Monthly' | 'Quarterly' | 'Annual' | 'Lifetime';
export type SubscriptionStatus = 'active' | 'suspended';

export const SUPER_ADMIN_EMAIL = 'kumarpiyu342@gmail.com';

export interface PatientVitals {
  bp: string;
  temp: string;
  weight: string;
  spo2: string;
}

export interface MedicineItem {
  name: string;
  dosage: string;
  duration: string;
  instructions: string;
}

export interface ClinicMedicine {
  id: string;
  name: string;
  category: string;
  defaultDosage: string;
  defaultDuration: string;
  defaultInstructions: string;
  stockNote?: string;
  clinicId?: string;
  ownerUid?: string;
  staffUids?: string[];
  isBuiltIn?: boolean;
}

export interface RxTemplate {
  id: string;
  name: string;
  diagnosis: string;
  medicines: MedicineItem[];
  doctorNotes: string;
  clinicId?: string;
  ownerUid?: string;
  staffUids?: string[];
  isBuiltIn?: boolean;
}

export interface ClinicProfile {
  id: string;
  clinicName: string;
  doctorName: string;
  doctorQualifications: string;
  registrationNumber: string;
  clinicAddress: string;
  clinicPhone: string;
  clinicTimings: string;
  doctorPin: string;
  ownerUid: string;
  staffUids: string[];
  subscriptionValidUntil?: string;
  subscriptionPlan?: SubscriptionPlan;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionNotes?: string;
  lastCalledVisitId?: string;
  lastCalledToken?: string;
  lastCalledPatientName?: string;
  lastCalledAt?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PatientVisit {
  id: string;
  visitId: string;
  visitDate: string;
  tokenNumber: number;
  tokenFormatted: string;
  patientName: string;
  age: number;
  gender: GenderOption;
  countryCode: string;
  whatsappNumber: string;
  symptoms: string;
  vitals?: PatientVitals;
  consultationFee?: number;
  paymentMode?: PaymentMode;
  paymentStatus?: PaymentStatus;
  status: VisitStatus;
  diagnosis: string;
  medicines: MedicineItem[];
  doctorNotes: string;
  followUpDate?: string;
  clinicId: string;
  ownerUid: string;
  createdByUid: string;
  staffUids: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  completedAt?: unknown;
}

export interface PatientRegistrationInput {
  patientName: string;
  age: number;
  gender: GenderOption;
  countryCode: string;
  whatsappNumber: string;
  symptoms: string;
  vitals: PatientVitals;
  consultationFee: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
}

export interface ConsultationInput {
  diagnosis: string;
  medicines: MedicineItem[];
  doctorNotes: string;
  followUpDate: string;
  vitals: PatientVitals;
}

export const EMPTY_VITALS: PatientVitals = {
  bp: '',
  temp: '',
  weight: '',
  spo2: '',
};

export const DEFAULT_CLINIC_MEDICINES: Omit<ClinicMedicine, 'id'>[] = [
  {
    name: 'Tab. Paracetamol 650mg',
    category: 'Fever & Pain',
    defaultDosage: '1-0-1',
    defaultDuration: '3 days',
    defaultInstructions: 'After food (SOS for fever)',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Tab. Paracetamol 500mg',
    category: 'Fever & Pain',
    defaultDosage: '1-0-1',
    defaultDuration: '3 days',
    defaultInstructions: 'After food',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Tab. Cetirizine 10mg',
    category: 'Allergy & Cold',
    defaultDosage: '0-0-1',
    defaultDuration: '5 days',
    defaultInstructions: 'At bedtime',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Tab. Montelukast + Levocetirizine',
    category: 'Allergy & Cold',
    defaultDosage: '0-0-1',
    defaultDuration: '10 days',
    defaultInstructions: 'After dinner',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Tab. Pantoprazole 40mg',
    category: 'Gastric / Acidity',
    defaultDosage: '1-0-0',
    defaultDuration: '7 days',
    defaultInstructions: 'Before breakfast',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Syp. Sucralfate + Oxetacaine 10ml',
    category: 'Gastric / Acidity',
    defaultDosage: '1-1-1',
    defaultDuration: '5 days',
    defaultInstructions: '15 mins before meals',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Cap. Amoxicillin 500mg',
    category: 'Antibiotic',
    defaultDosage: '1-0-1',
    defaultDuration: '5 days',
    defaultInstructions: 'After food',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Tab. Azithromycin 500mg',
    category: 'Antibiotic',
    defaultDosage: '1-0-0',
    defaultDuration: '3 days',
    defaultInstructions: 'After food',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Tab. Aceclofenac 100mg + Paracetamol 325mg',
    category: 'Pain & Ortho',
    defaultDosage: '1-0-1',
    defaultDuration: '5 days',
    defaultInstructions: 'After food',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Syp. Ambroxol 15mg/5ml',
    category: 'Cough & Respiratory',
    defaultDosage: '1-1-1',
    defaultDuration: '5 days',
    defaultInstructions: '10ml after food',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'Cap. Vitamin D3 60000 IU',
    category: 'Vitamins',
    defaultDosage: '1-0-0',
    defaultDuration: 'Weekly (4 wks)',
    defaultInstructions: 'With warm milk',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
  {
    name: 'ORS Powder Sachet',
    category: 'Hydration',
    defaultDosage: 'SOS',
    defaultDuration: '3 days',
    defaultInstructions: 'Mix 1 sachet in 1L water',
    stockNote: 'In Stock',
    isBuiltIn: true,
  },
];

export const VALIDATION_LIMITS = {
  clinicName: { min: 2, max: 120 },
  doctorName: { min: 2, max: 100 },
  doctorQualifications: { min: 2, max: 150 },
  registrationNumber: { min: 2, max: 60 },
  clinicAddress: { min: 3, max: 250 },
  clinicPhone: { min: 5, max: 30 },
  clinicTimings: { min: 3, max: 120 },
  doctorPin: { max: 6, pattern: /^(|[0-9]{4,6})$/ },
  patientName: { min: 1, max: 100 },
  age: { min: 0, max: 130 },
  countryCode: { min: 2, max: 6, pattern: /^\+[0-9]{1,4}$/ },
  whatsappNumber: { min: 6, max: 15, pattern: /^[0-9]{6,15}$/ },
  symptoms: { min: 1, max: 500 },
  vitalFieldMax: 20,
  feeMax: 100000,
  diagnosis: { min: 1, max: 300 },
  doctorNotes: { max: 1000 },
  templateName: { min: 2, max: 80 },
  medicinesMax: 25,
  medicineNameMax: 120,
  medicineDosageMax: 40,
  medicineDurationMax: 40,
  medicineInstructionsMax: 150,
} as const;

export const COUNTRY_CODES = [
  { code: '+91', label: 'IN (+91)' },
  { code: '+1', label: 'US/CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+65', label: 'SG (+65)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+49', label: 'DE (+49)' },
  { code: '+81', label: 'JP (+81)' },
] as const;

export const BUILT_IN_RX_TEMPLATES: RxTemplate[] = [
  {
    id: 'builtin_viral_fever',
    name: 'Viral Fever / URI',
    diagnosis: 'Acute Viral Upper Respiratory Tract Infection',
    medicines: [
      {
        name: 'Tab. Paracetamol 650mg',
        dosage: '1-0-1',
        duration: '3 days',
        instructions: 'After food (SOS for fever)',
      },
      {
        name: 'Tab. Cetirizine 10mg',
        dosage: '0-0-1',
        duration: '5 days',
        instructions: 'At bedtime',
      },
    ],
    doctorNotes:
      'Adequate hydration, warm saline gargles twice daily, and rest. Report if high fever persists beyond 3 days.',
    isBuiltIn: true,
  },
  {
    id: 'builtin_gastritis',
    name: 'Acute Gastritis',
    diagnosis: 'Acute Acid Peptic Disease / Gastritis',
    medicines: [
      {
        name: 'Tab. Pantoprazole 40mg',
        dosage: '1-0-0',
        duration: '7 days',
        instructions: 'Before breakfast (empty stomach)',
      },
      {
        name: 'Syp. Sucralfate + Oxetacaine 10ml',
        dosage: '1-1-1',
        duration: '5 days',
        instructions: '15 mins before meals',
      },
    ],
    doctorNotes:
      'Avoid spicy, oily foods, caffeine, and late-night meals. Eat small frequent meals.',
    isBuiltIn: true,
  },
  {
    id: 'builtin_allergy',
    name: 'Allergic Rhinitis',
    diagnosis: 'Allergic Rhinitis',
    medicines: [
      {
        name: 'Tab. Montelukast + Levocetirizine',
        dosage: '0-0-1',
        duration: '10 days',
        instructions: 'After dinner',
      },
    ],
    doctorNotes:
      'Avoid dust, smoke, and cold beverages. Use steam inhalation once daily.',
    isBuiltIn: true,
  },
  {
    id: 'builtin_myalgia',
    name: 'Body Ache / Myalgia',
    diagnosis: 'Acute Myalgia / Musculoskeletal Pain',
    medicines: [
      {
        name: 'Tab. Aceclofenac 100mg + Paracetamol 325mg',
        dosage: '1-0-1',
        duration: '5 days',
        instructions: 'After food',
      },
      {
        name: 'Tab. Pantoprazole 40mg',
        dosage: '1-0-0',
        duration: '5 days',
        instructions: 'Before breakfast',
      },
    ],
    doctorNotes: 'Local warm compress for 15 minutes twice daily. Avoid heavy lifting.',
    isBuiltIn: true,
  },
];
