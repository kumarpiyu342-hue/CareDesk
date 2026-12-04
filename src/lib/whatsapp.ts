import type { ClinicProfile, PatientVisit } from '../types/clinic';

export function buildWhatsAppPrescriptionUrl(
  visit: PatientVisit,
  clinic: ClinicProfile
): string {
  const cleanDigits = `${visit.countryCode}${visit.whatsappNumber}`.replace(/[^0-9]/g, '');

  const vitalsParts: string[] = [];
  if (visit.vitals?.bp) vitalsParts.push(`BP: ${visit.vitals.bp}`);
  if (visit.vitals?.temp) vitalsParts.push(`Temp: ${visit.vitals.temp}`);
  if (visit.vitals?.weight) vitalsParts.push(`Wt: ${visit.vitals.weight}`);
  if (visit.vitals?.spo2) vitalsParts.push(`SpO2: ${visit.vitals.spo2}`);
  const vitalsLine = vitalsParts.length > 0 ? `Vitals: ${vitalsParts.join(' · ')}\n` : '';

  const medLines =
    visit.medicines.length > 0
      ? visit.medicines
          .map(
            (m, idx) =>
              `${idx + 1}. *${m.name}* — ${m.dosage} (${m.duration})${
                m.instructions ? ` · _${m.instructions}_` : ''
              }`
          )
          .join('\n')
      : 'No medications prescribed.';

  const notesBlock = visit.doctorNotes.trim()
    ? `\n*Advice / Notes:*\n${visit.doctorNotes.trim()}\n`
    : '';

  const followUpLine = visit.followUpDate
    ? `\n*Next Follow-Up:* ${formatDisplayDate(visit.followUpDate)}\n`
    : '';

  const feeLine =
    typeof visit.consultationFee === 'number'
      ? `Fee: Rs. ${visit.consultationFee} (${visit.paymentStatus || 'Paid'} · ${visit.paymentMode || 'Cash'})\n`
      : '';

  const message = [
    `*${clinic.clinicName}*`,
    `${clinic.doctorName} (${clinic.doctorQualifications})`,
    `--------------------------------`,
    `*Digital Prescription & Receipt*`,
    `Token: *${visit.tokenFormatted}* | Visit ID: ${visit.visitId}`,
    `Date: ${formatDisplayDate(visit.visitDate)}`,
    `Patient: *${visit.patientName}* (${visit.age}y / ${visit.gender})`,
    vitalsLine ? vitalsLine.trimEnd() : undefined,
    feeLine ? feeLine.trimEnd() : undefined,
    ``,
    `*Diagnosis:*`,
    `${visit.diagnosis || 'Consultation Completed'}`,
    ``,
    `*Rx Prescribed Medicines:*`,
    medLines,
    notesBlock ? notesBlock.trimEnd() : undefined,
    followUpLine ? followUpLine.trimEnd() : undefined,
    `--------------------------------`,
    `Helpline: ${clinic.clinicPhone}`,
    `${clinic.clinicTimings}`,
  ]
    .filter((line): line is string => line !== undefined)
    .join('\n');

  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return dateObj.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
