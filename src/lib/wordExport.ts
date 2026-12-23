import { getAuthHeader } from './firebase';
import {
  DEFAULT_IDENTITY_PRINT_CONFIG,
  type IdentityPrintConfig,
} from '../types/productionCenter';

export interface DocxExportSectionInput {
  heading: string;
  body: string;
  keyPoints?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface CustomDocxExportRequest {
  fileName: string;
  title: string;
  subtitle?: string;
  stage?: string;
  grade?: string;
  subject?: string;
  academicYear?: string;
  tocItems?: string[];
  sections: DocxExportSectionInput[];
  identity?: IdentityPrintConfig;
  primaryHex?: string;
  accentHex?: string;
}

export async function downloadEducationalWordDocx(
  payload: CustomDocxExportRequest
): Promise<void> {
  const authHeader = await getAuthHeader();
  const res = await fetch('/api/production/export-docx', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify({
      ...payload,
      identity: payload.identity || DEFAULT_IDENTITY_PRINT_CONFIG,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || 'تعذر إنشاء ملف Word القابل للتعديل.');
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = payload.fileName.endsWith('.docx') ? payload.fileName : `${payload.fileName}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
