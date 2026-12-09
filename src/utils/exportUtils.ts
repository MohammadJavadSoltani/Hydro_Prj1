import { ComputationResult, ProblemConfig } from '../types/hydrology';
import { buildResultsCsv } from './hydrology';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'kntu-hydrology';
}

export function exportCsvReport(config: ProblemConfig, result: ComputationResult) {
  const csv = buildResultsCsv(config, result);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(config.name)}-results.csv`);
}

export function exportJsonScenario(config: ProblemConfig) {
  const json = JSON.stringify(config, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(config.name)}-scenario.json`);
}

export function exportChartSvg(svgElement: SVGSVGElement | null, config: ProblemConfig, chartLabel: string) {
  if (!svgElement) return;
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  // Ensure solid white background in standalone SVG
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('width', '100%');
  bgRect.setAttribute('height', '100%');
  bgRect.setAttribute('fill', '#ffffff');
  clone.insertBefore(bgRect, clone.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(config.name)}-${sanitizeFilename(chartLabel)}.svg`);
}

export async function exportChartPng(
  svgElement: SVGSVGElement | null,
  config: ProblemConfig,
  result: ComputationResult,
  chartLabel: string
): Promise<boolean> {
  if (!svgElement) return false;

  const viewBox = svgElement.viewBox.baseVal;
  const svgWidth = viewBox && viewBox.width > 0 ? viewBox.width : 920;
  const svgHeight = viewBox && viewBox.height > 0 ? viewBox.height : 520;

  const scale = 2; // High-DPI publication quality
  const headerHeight = 76;
  const footerHeight = 40;
  const paddingX = 28;
  const canvasWidth = (svgWidth + paddingX * 2) * scale;
  const canvasHeight = (svgHeight + headerHeight + footerHeight) * scale;

  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(svgWidth));
  clone.setAttribute('height', String(svgHeight));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(false);
        return;
      }

      ctx.scale(scale, scale);
      // White canvas
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasWidth / scale, canvasHeight / scale);

      // Header bar
      ctx.fillStyle = '#1E2A78';
      ctx.fillRect(0, 0, canvasWidth / scale, 4);

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`KNTU HydroLab — ${config.name}`, paddingX, 32);

      ctx.fillStyle = '#475569';
      ctx.font = '500 12px "DM Sans", system-ui, sans-serif';
      const u = result.units;
      ctx.fillText(
        `${chartLabel}  ·  Area: ${config.watershedArea} ${u.area}  ·  Δt: ${config.timeStepHours} h  ·  φ-index: ${result.phiIndexRate.toFixed(3)} ${u.intensity}  ·  r_d: ${result.directRunoffDepth.toFixed(2)} ${u.depth}`,
        paddingX,
        54
      );

      // Hairline divider
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(paddingX, headerHeight - 8);
      ctx.lineTo(svgWidth + paddingX, headerHeight - 8);
      ctx.stroke();

      // Draw SVG plot
      ctx.drawImage(img, paddingX, headerHeight, svgWidth, svgHeight);

      // Footer attribution
      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px "DM Sans", system-ui, sans-serif';
      ctx.fillText(
        'K. N. Toosi University of Technology (KNTU) · Department of Civil & Water Engineering',
        paddingX,
        headerHeight + svgHeight + 24
      );

      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          triggerDownload(pngBlob, `${sanitizeFilename(config.name)}-${sanitizeFilename(chartLabel)}.png`);
          resolve(true);
        } else {
          resolve(false);
        }
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}

export function exportGenericCsv(filenameBase: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const s = String(val);
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    '# KNTU HydroLab — K. N. Toosi University of Technology',
    `# Module Export: ${filenameBase}`,
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${sanitizeFilename(filenameBase)}.csv`);
}

export function exportModuleSvg(svgElement: SVGSVGElement | null, filenameBase: string) {
  if (!svgElement) return;
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('width', '100%');
  bgRect.setAttribute('height', '100%');
  bgRect.setAttribute('fill', '#ffffff');
  clone.insertBefore(bgRect, clone.firstChild);

  const serializer = new XMLSerializer();
  const blob = new Blob([serializer.serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(filenameBase)}.svg`);
}

export async function exportModulePng(
  svgElement: SVGSVGElement | null,
  title: string,
  subtitle: string,
  filenameBase: string
): Promise<boolean> {
  if (!svgElement) return false;
  const viewBox = svgElement.viewBox.baseVal;
  const svgWidth = viewBox && viewBox.width > 0 ? viewBox.width : 860;
  const svgHeight = viewBox && viewBox.height > 0 ? viewBox.height : 360;

  const scale = 2;
  const headerHeight = 72;
  const footerHeight = 36;
  const paddingX = 24;
  const canvasWidth = (svgWidth + paddingX * 2) * scale;
  const canvasHeight = (svgHeight + headerHeight + footerHeight) * scale;

  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(svgWidth));
  clone.setAttribute('height', String(svgHeight));

  const svgBlob = new Blob([new XMLSerializer().serializeToString(clone)], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(false);
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasWidth / scale, canvasHeight / scale);

      ctx.fillStyle = '#1E2A78';
      ctx.fillRect(0, 0, canvasWidth / scale, 4);

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 16px "DM Sans", system-ui, sans-serif';
      ctx.fillText(`KNTU HydroLab — ${title}`, paddingX, 30);

      ctx.fillStyle = '#475569';
      ctx.font = '500 11.5px "DM Sans", system-ui, sans-serif';
      ctx.fillText(subtitle, paddingX, 50);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(paddingX, headerHeight - 8);
      ctx.lineTo(svgWidth + paddingX, headerHeight - 8);
      ctx.stroke();

      ctx.drawImage(img, paddingX, headerHeight, svgWidth, svgHeight);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px "DM Sans", system-ui, sans-serif';
      ctx.fillText(
        'K. N. Toosi University of Technology (KNTU) · Department of Civil & Water Engineering',
        paddingX,
        headerHeight + svgHeight + 22
      );

      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          triggerDownload(pngBlob, `${sanitizeFilename(filenameBase)}.png`);
          resolve(true);
        } else {
          resolve(false);
        }
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(false);
    };
    img.src = url;
  });
}

