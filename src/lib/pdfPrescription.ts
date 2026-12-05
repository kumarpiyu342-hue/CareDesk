import { jsPDF } from 'jspdf';
import { buildWhatsAppPrescriptionUrl, formatDisplayDate } from './whatsapp';
import type { ClinicProfile, PatientVisit } from '../types/clinic';

function buildPrescriptionPdfDoc(visit: PatientVisit, clinic: ClinicProfile): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  // Header Left: Clinic Info
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(clinic.clinicName, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const addressLines = doc.splitTextToSize(clinic.clinicAddress || '', 105);
  doc.text(addressLines, margin, y + 6);
  const afterAddressY = y + 6 + addressLines.length * 4;
  doc.text(`Helpline: ${clinic.clinicPhone}`, margin, afterAddressY);

  // Header Right: Doctor Info
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(clinic.doctorName, pageWidth - margin, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(clinic.doctorQualifications || '', pageWidth - margin, y + 5.5, {
    align: 'right',
  });
  doc.setTextColor(100, 116, 139);
  doc.text(`Reg. No: ${clinic.registrationNumber}`, pageWidth - margin, y + 10.5, {
    align: 'right',
  });

  y = Math.max(afterAddressY + 5, y + 16);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Patient Bio Box
  const vitalsParts = [
    visit.vitals?.bp ? `BP: ${visit.vitals.bp}` : '',
    visit.vitals?.temp ? `Temp: ${visit.vitals.temp}` : '',
    visit.vitals?.weight ? `Wt: ${visit.vitals.weight}` : '',
    visit.vitals?.spo2 ? `SpO2: ${visit.vitals.spo2}` : '',
  ].filter(Boolean);

  const boxHeight = vitalsParts.length > 0 ? 24 : 17;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, boxHeight, 2, 2);

  const colW = contentWidth / 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Patient Name', margin + 3, y + 4.5);
  doc.text('Age / Gender', margin + colW + 3, y + 4.5);
  doc.text('Token Number', margin + colW * 2 + 3, y + 4.5);
  doc.text('Date & Visit ID', margin + colW * 3 + 3, y + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(doc.splitTextToSize(visit.patientName, colW - 5)[0] || '', margin + 3, y + 10.5);
  doc.text(`${visit.age} yrs / ${visit.gender}`, margin + colW + 3, y + 10.5);
  doc.text(visit.tokenFormatted, margin + colW * 2 + 3, y + 10.5);

  doc.setFontSize(8.5);
  doc.text(formatDisplayDate(visit.visitDate), margin + colW * 3 + 3, y + 9.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(visit.visitId, margin + colW * 3 + 3, y + 13.8);

  if (vitalsParts.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + 0.2, y + 16.5, contentWidth - 0.4, 7.2, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y + 16.5, pageWidth - margin, y + 16.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`Vitals: ${vitalsParts.join('   ·   ')}`, margin + 3, y + 21.3);
  }

  y += boxHeight + 7;

  // Complaint & Diagnosis
  const halfW = (contentWidth - 6) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Chief Complaint', margin, y);
  doc.text('Clinical Diagnosis', margin + halfW + 6, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const symLines = doc.splitTextToSize(visit.symptoms || '—', halfW);
  doc.text(symLines, margin, y + 5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  const diagLines = doc.splitTextToSize(visit.diagnosis || '—', halfW);
  doc.text(diagLines, margin + halfW + 6, y + 5);

  y += Math.max(symLines.length, diagLines.length) * 4.5 + 8;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Rx Section Header
  doc.setFont('times', 'bolditalic');
  doc.setFontSize(22);
  doc.setTextColor(15, 23, 42);
  doc.text('Rx', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Prescribed Medications', margin + 12, y - 1);
  y += 5;

  // Table Header
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, 8, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  doc.line(margin, y + 8, pageWidth - margin, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('#', margin + 2, y + 5.2);
  doc.text('Medicine Name', margin + 10, y + 5.2);
  doc.text('Dosage', margin + 84, y + 5.2);
  doc.text('Duration', margin + 108, y + 5.2);
  doc.text('Instructions', margin + 132, y + 5.2);
  y += 8;

  if (visit.medicines.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No medications prescribed for this consultation.', margin + 2, y + 7);
    y += 12;
  } else {
    visit.medicines.forEach((med, idx) => {
      if (y > 245) {
        doc.addPage();
        y = 20;
      }
      const nameLines = doc.splitTextToSize(med.name, 70);
      const instLines = doc.splitTextToSize(med.instructions || '—', 44);
      const rowLines = Math.max(nameLines.length, instLines.length, 1);
      const rowH = rowLines * 4.5 + 4;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1), margin + 2, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(nameLines, margin + 10, y + 5.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(med.dosage || '—', margin + 84, y + 5.5);
      doc.text(med.duration || '—', margin + 108, y + 5.5);

      doc.setTextColor(71, 85, 105);
      doc.text(instLines, margin + 132, y + 5.5);

      y += rowH;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageWidth - margin, y);
    });
  }

  // Notes & Follow-Up
  if (visit.doctorNotes.trim() || visit.followUpDate) {
    y += 7;
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    const notesLines = visit.doctorNotes.trim()
      ? doc.splitTextToSize(visit.doctorNotes.trim(), contentWidth - 8)
      : [];
    const blockH =
      8 +
      notesLines.length * 4.2 +
      (visit.followUpDate ? 7 : 0);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, blockH, 2, 2, 'FD');

    let noteY = y + 5.5;
    if (notesLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text('Clinical Advice & Notes', margin + 4, noteY);
      noteY += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(notesLines, margin + 4, noteY);
      noteY += notesLines.length * 4.2 + 1;
    }
    if (visit.followUpDate) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(3, 105, 161);
      doc.text(`Next Follow-Up Date: ${formatDisplayDate(visit.followUpDate)}`, margin + 4, noteY + 2);
    }
  }

  // Footer near bottom of page
  const footerY = 268;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  if (typeof visit.consultationFee === 'number') {
    doc.text(
      `Fee Receipt: Rs. ${visit.consultationFee} · ${visit.paymentStatus || 'Paid'} (${
        visit.paymentMode || 'Cash'
      })`,
      margin,
      footerY + 5.5
    );
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(clinic.clinicTimings || '', margin, footerY + 10.5);
  doc.text(`Appointments & Queries: ${clinic.clinicPhone}`, margin, footerY + 15);

  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - margin - 52, footerY + 11, pageWidth - margin, footerY + 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(clinic.doctorName, pageWidth - margin, footerY + 15.5, { align: 'right' });

  return doc;
}

export function getPrescriptionPdfFileName(visit: PatientVisit): string {
  const safeName = visit.patientName
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  return `${visit.visitId}_${safeName || 'Prescription'}.pdf`;
}

export function generatePrescriptionPdfFile(
  visit: PatientVisit,
  clinic: ClinicProfile
): File {
  const pdf = buildPrescriptionPdfDoc(visit, clinic);
  const blob = pdf.output('blob');
  return new File([blob], getPrescriptionPdfFileName(visit), {
    type: 'application/pdf',
  });
}

export function downloadPrescriptionPdf(visit: PatientVisit, clinic: ClinicProfile): string {
  const pdf = buildPrescriptionPdfDoc(visit, clinic);
  const fileName = getPrescriptionPdfFileName(visit);
  pdf.save(fileName);
  return fileName;
}

export interface PdfWhatsAppResult {
  mode: 'shared' | 'downloaded';
  fileName: string;
  whatsappUrl: string;
}

export async function sharePrescriptionPdfOnWhatsApp(
  visit: PatientVisit,
  clinic: ClinicProfile
): Promise<PdfWhatsAppResult> {
  const fileName = getPrescriptionPdfFileName(visit);
  const whatsappUrl = buildWhatsAppPrescriptionUrl(visit, clinic);

  try {
    const file = generatePrescriptionPdfFile(visit, clinic);
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({
        title: `${clinic.clinicName} · Rx ${visit.tokenFormatted}`,
        text: `Prescription PDF for ${visit.patientName} (${visit.visitId}) — ${clinic.doctorName}`,
        files: [file],
      });
      return { mode: 'shared', fileName, whatsappUrl };
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { mode: 'shared', fileName, whatsappUrl };
    }
  }

  downloadPrescriptionPdf(visit, clinic);
  return { mode: 'downloaded', fileName, whatsappUrl };
}
