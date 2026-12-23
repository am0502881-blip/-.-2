import {
  DEFAULT_IDENTITY_PRINT_CONFIG,
  type IdentityPrintConfig,
} from '../types/productionCenter';

export interface PrintSectionInput {
  heading: string;
  body: string;
  keyPoints?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface ArabicPrintDocumentInput {
  title: string;
  subtitle?: string;
  stage?: string;
  grade?: string;
  subject?: string;
  academicYear?: string;
  tocItems?: string[];
  sections: PrintSectionInput[];
  identity?: IdentityPrintConfig;
  primaryHex?: string;
  accentHex?: string;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatBodyToHtml(body: string): string {
  const lines = String(body || '').split('\n');
  return lines
    .map((line) => {
      const t = line.trim();
      if (!t) return '<div style="height:6px"></div>';
      if (t.startsWith('### ')) {
        return `<h4 style="margin:10px 0 4px;font-size:13.5pt;color:#0A192F;font-weight:700">${escapeHtml(t.slice(4))}</h4>`;
      }
      if (t.startsWith('## ')) {
        return `<h3 style="margin:12px 0 6px;font-size:15pt;color:#0A192F;font-weight:800;border-right:4px solid #C89B3C;padding-right:8px">${escapeHtml(t.slice(3))}</h3>`;
      }
      if (t.startsWith('- ') || t.startsWith('• ')) {
        return `<div style="margin:3px 12px 3px 0;font-size:11.5pt;line-height:1.75">• ${escapeHtml(t.slice(2))}</div>`;
      }
      return `<p style="margin:4px 0;font-size:11.5pt;line-height:1.8;color:#0F172A">${escapeHtml(t)}</p>`;
    })
    .join('');
}

export function printArabicA4Document(input: ArabicPrintDocumentInput): void {
  const idCfg = input.identity || DEFAULT_IDENTITY_PRINT_CONFIG;
  const primary = input.primaryHex || '#0A192F';
  const accent = input.accentHex || '#C89B3C';
  const brand = idCfg.brandTitle || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜';
  const phonesLine = (idCfg.phones && idCfg.phones.length > 0
    ? idCfg.phones
    : ['01069128848', '01120296310']
  ).join('  |  ');

  const coverHtml = `
    <div class="a4-cover" style="page-break-after:always;border:3px double ${primary};border-radius:16px;padding:28px;min-height:245mm;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(180deg,#FFFFFF 0%,#FFFDF7 100%)">
      <div style="border-bottom:3px solid ${accent};padding-bottom:16px;text-align:center">
        ${idCfg.showCoverLogo ? `<div style="display:inline-block;padding:8px 22px;border-radius:12px;background:${primary};color:#D4AF37;font-weight:800;font-size:18pt;margin-bottom:8px">${escapeHtml(brand)}</div>` : ''}
        <div style="font-size:12pt;color:#64748B;font-weight:700">${escapeHtml(idCfg.customTagline || 'المنصة التعليمية والإدارية الذكية')}</div>
        <div style="font-size:11pt;color:#8A661B;margin-top:4px">${escapeHtml(phonesLine)}</div>
      </div>

      <div style="text-align:center;padding:24px 12px">
        <div style="display:inline-block;padding:5px 16px;border-radius:999px;background:#FEF3C7;color:#92400E;font-weight:700;font-size:11pt;margin-bottom:12px">
          ${escapeHtml([input.subject, input.grade, input.academicYear].filter(Boolean).join(' · ') || 'إصدار تعليمي معتمد')}
        </div>
        <h1 style="font-size:26pt;font-weight:900;color:${primary};margin:12px 0">${escapeHtml(input.title)}</h1>
        ${input.subtitle ? `<p style="font-size:14pt;color:#334155;margin-top:8px">${escapeHtml(input.subtitle)}</p>` : ''}
      </div>

      ${
        input.tocItems && input.tocItems.length > 0
          ? `<div style="border:1px solid #E2E8F0;border-radius:12px;padding:14px 18px;background:#F8FAFC">
              <div style="font-weight:800;color:${primary};margin-bottom:8px;font-size:12pt">فهرس المحتويات:</div>
              <div style="columns:2;gap:16px;font-size:10.5pt;color:#334155;line-height:1.7">
                ${input.tocItems.map((t, i) => `<div>${i + 1}. ${escapeHtml(t)}</div>`).join('')}
              </div>
            </div>`
          : ''
      }

      <div style="border-top:2px solid #E2E8F0;padding-top:14px;display:flex;justify-content:space-between;align-items:center;font-size:10.5pt;color:#475569">
        <div>${idCfg.showCoverSignature ? `توقيع وإشراف: <strong style="color:${primary}">${escapeHtml(brand)}</strong>` : ''}</div>
        <div>${idCfg.showCoverStamp ? `<span style="border:2px dashed ${accent};padding:4px 12px;border-radius:8px;color:#8A661B;font-weight:700">معتمد للطباعة والدراسة</span>` : ''}</div>
      </div>
    </div>
  `;

  const innerHeaderHtml = idCfg.showInnerHeader
    ? `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid ${accent};padding-bottom:6px;margin-bottom:14px;font-size:9.5pt;color:#475569">
        <span><strong style="color:${primary}">${escapeHtml(input.title)}</strong>${input.subject ? ` — ${escapeHtml(input.subject)}` : ''}</span>
        <span>${idCfg.showInnerLogo ? `${escapeHtml(brand)} · ` : ''}${escapeHtml(phonesLine)}</span>
      </div>`
    : '';

  const sectionsHtml = input.sections
    .map((sec) => {
      const pointsHtml =
        sec.keyPoints && sec.keyPoints.length > 0
          ? `<div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px 14px;margin:10px 0">
              <div style="font-weight:800;color:#92400E;font-size:11pt;margin-bottom:4px">نقاط ومفاهيم أساسية:</div>
              ${sec.keyPoints.map((kp) => `<div style="font-size:10.5pt;margin:2px 0">✓ ${escapeHtml(kp)}</div>`).join('')}
            </div>`
          : '';
      const tableHtml =
        sec.tableHeaders && sec.tableHeaders.length > 0 && sec.tableRows
          ? `<table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:10.5pt">
              <thead>
                <tr style="background:${primary};color:#FFFFFF">
                  ${sec.tableHeaders.map((h) => `<th style="border:1px solid #CBD5E1;padding:7px;text-align:right">${escapeHtml(h)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${sec.tableRows
                  .map(
                    (row, rIdx) =>
                      `<tr style="background:${rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC'}">${row
                        .map((c) => `<td style="border:1px solid #CBD5E1;padding:7px">${escapeHtml(c)}</td>`)
                        .join('')}</tr>`
                  )
                  .join('')}
              </tbody>
            </table>`
          : '';
      return `
        <section style="margin-bottom:18px;break-inside:avoid-page">
          <h2 style="font-size:15pt;font-weight:800;color:${primary};background:#F1F5F9;border-right:5px solid ${accent};padding:8px 12px;border-radius:6px;margin-bottom:8px">${escapeHtml(sec.heading)}</h2>
          ${formatBodyToHtml(sec.body)}
          ${pointsHtml}
          ${tableHtml}
        </section>
      `;
    })
    .join('');

  const innerFooterHtml = idCfg.showInnerFooter
    ? `<div style="border-top:1px solid #CBD5E1;padding-top:8px;margin-top:18px;display:flex;justify-content:space-between;font-size:9pt;color:#64748B">
        <span>${escapeHtml(brand)} — ${escapeHtml(phonesLine)}</span>
        <span>${idCfg.showInnerStamp ? 'نسخة أصلية معتمدة' : ''}</span>
      </div>`
    : '';

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8" />
    <title>${escapeHtml(input.title)}</title>
    <style>
      @page { size: A4 portrait; margin: 12mm; }
      body { font-family: 'Cairo', 'Amiri', 'Segoe UI', Tahoma, sans-serif; color: #0F172A; margin: 0; padding: 0; direction: rtl; }
      @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    </style>
  </head><body>
    ${coverHtml}
    ${innerHeaderHtml}
    ${sectionsHtml}
    ${innerFooterHtml}
  </body></html>`);
  doc.close();

  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => iframe.remove(), 3000);
  }, 250);
}
