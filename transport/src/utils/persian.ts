export {
  CUSTOMS_LABELS,
  ROLE_LABELS,
  STAGE_SHORT_LABELS,
  STAGE_TITLES,
  getCurrentPersianDate,
  getCurrentPersianDateTime,
  getStagePercentage,
  normalizePersianDateForCompare,
  toEnglishDigits,
  toPersianDigits,
} from '../shared/persian';

export function downloadTextFile(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;') {
  const bom = '\uFEFF';
  const blob = new Blob([bom + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
