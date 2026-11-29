/** Keep the order's API number intact while showing a familiar Libyan number. */
export function localPhone(value) {
  const text = String(value || '').trim();
  const digits = text.replace(/[\s()+-]/g, '');
  if (/^218(?:91|92|93|94)\d{7}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^0(?:91|92|93|94)\d{7}$/.test(digits)) return digits;
  return text;
}
