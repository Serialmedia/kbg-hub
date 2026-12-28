// What can be uploaded. The page checks this to help; the server checks it again because it has to.
export const BIGGEST = 50e6;        // bytes in one file

export const TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
};
export const SHOWS_IN_BROWSER = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt'];

export const extension = (name) => (/\.([A-Za-z0-9]{1,5})$/.exec(name) || ['', ''])[1].toLowerCase();
/** "2026 price-list.xlsx" makes the title "2026 price list" */
export const titleFrom = (name) => name.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';

/** What is wrong with a file, or '' when it can be sent. */
export function problemWith(name, bytes) {
  if (!TYPES[extension(name)]) return 'This kind of file can’t be uploaded. Use a PDF, Word, Excel, PowerPoint, CSV, text or image file.';
  if (!(bytes > 0)) return 'This file is empty.';
  if (bytes > BIGGEST) return 'This file is over 50 MB. Send a smaller one.';
  return '';
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
