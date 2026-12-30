'use client';

import { Printer } from 'lucide-react';
import { QrCodeImage } from '@/components/attendance/QrCodeImage';
import { printElementById } from '@/lib/print';
import { formatStudentFullName } from '@/lib/students/standards';
import type { StudentRow } from '@/lib/ledger/types';

export function StudentIdCard({
  printId,
  student,
  schoolName,
  schoolMotto,
  schoolLogoUrl,
  schoolAddress,
  schoolPhone,
  showPrintButton = true,
}: {
  printId: string;
  student: StudentRow;
  schoolName: string;
  schoolMotto?: string;
  schoolLogoUrl?: string | null;
  schoolAddress?: string;
  schoolPhone?: string;
  showPrintButton?: boolean;
}) {
  const fullName = formatStudentFullName(student);
  const photoSrc = student.photo_url || null;
  const initials = `${student.first_name.charAt(0)}${student.last_name.charAt(0)}`.toUpperCase();
  const emergContact = student.emergency_contact_phone || student.guardian_phone || schoolPhone || '';

  return (
    <div className="space-y-3 flex flex-col items-center">
      <div
        id={printId}
        className="w-full max-w-[372px] bg-white border-2 border-[#132238] overflow-hidden text-[#1D2430]"
      >
        {/* Crest Header */}
        <div className="bg-[#132238] px-4 py-3.5 border-b-[3px] border-[#C4A56A] flex items-center gap-3 text-white">
          {schoolLogoUrl ? (
            <img
              src={schoolLogoUrl}
              alt={`${schoolName} crest`}
              className="h-11 w-11 object-cover bg-white/10 border border-[#C4A56A] shrink-0"
            />
          ) : (
            <div className="h-11 w-11 grid place-items-center border border-[#C4A56A] font-serif text-base font-medium shrink-0">
              {schoolName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="font-serif text-base leading-tight text-white truncate">
              {schoolName}
            </div>
            {schoolMotto && (
              <div className="text-[10px] italic text-[#E6D6B8] truncate mt-0.5">
                {schoolMotto}
              </div>
            )}
            <div className="text-[9px] uppercase tracking-[0.2em] text-white/75 mt-0.5">
              Official Student Identity Card
            </div>
          </div>
        </div>

        {/* Body: Passport Photo + Details */}
        <div className="p-4 flex gap-4 items-start">
          <div className="shrink-0 text-center space-y-1">
            {photoSrc ? (
              <img
                src={photoSrc}
                alt={fullName}
                className="h-28 w-24 object-cover border-2 border-[#C4A56A] bg-[#F6F4EF]"
              />
            ) : (
              <div className="h-28 w-24 grid place-items-center border-2 border-[#C4A56A] bg-[#F6F4EF] font-serif text-2xl text-[#132238]/60">
                {initials}
              </div>
            )}
            {student.blood_group && (
              <div className="bg-[#9E2A4B] text-white text-[10px] font-bold px-2 py-0.5 tracking-wider">
                BLOOD: {student.blood_group}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 text-xs">
            <div>
              <div className="text-[9px] uppercase tracking-[0.16em] text-[#7A8390]">
                Student Name
              </div>
              <div className="font-serif text-lg leading-tight text-[#132238] font-medium">
                {fullName}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5">
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[#7A8390]">
                  Admission No
                </span>
                <span className="font-mono text-[11px] font-bold text-[#132238]">
                  {student.admission_number}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[#7A8390]">
                  Class
                </span>
                <span className="text-[11px] font-semibold">
                  {student.class_name} {student.arm_name ? `(${student.arm_name})` : ''}
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[#7A8390]">
                  Gender
                </span>
                <span className="text-[11px]">{student.gender}</span>
              </div>
              {student.date_of_birth && (
                <div>
                  <span className="block text-[9px] uppercase tracking-[0.12em] text-[#7A8390]">
                    Date of Birth
                  </span>
                  <span className="text-[11px]">{student.date_of_birth}</span>
                </div>
              )}
            </div>

            {emergContact && (
              <div className="pt-0.5">
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[#7A8390]">
                  Emergency Contact
                </span>
                <span className="text-[11px] font-semibold">{emergContact}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer: Scannable Gate QR + Address */}
        <div className="border-t border-[#DDD7CC] bg-[#F6F4EF] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[9px] uppercase tracking-[0.16em] font-semibold text-[#9E2A4B]">
              Gate &amp; Attendance Pass
            </div>
            {schoolAddress && (
              <p className="text-[10px] text-[#4F5A69] leading-snug line-clamp-2">
                {schoolAddress}
              </p>
            )}
            <p className="text-[9px] font-mono text-[#7A8390] truncate">
              {student.qr_token || student.admission_number}
            </p>
          </div>
          <div className="bg-white p-1 border border-[#DDD7CC] shrink-0">
            <QrCodeImage
              value={student.qr_token || student.admission_number}
              size={72}
              alt={`ID QR ${student.admission_number}`}
            />
          </div>
        </div>
      </div>

      {showPrintButton && (
        <button
          type="button"
          data-no-print
          onClick={() => {
            void printElementById(printId, {
              title: `${fullName} - Student ID Card`,
              pageStyle: 'card',
            });
          }}
          className="inline-flex items-center gap-2 bg-[#132238] px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-white hover:bg-[#1E3354] transition-colors cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print ID Card Only</span>
        </button>
      )}
    </div>
  );
}
