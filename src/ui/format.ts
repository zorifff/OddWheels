import { text } from '../i18n';

/** 0x12202c menjadi "#12202c" */
export const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** 2468 menjadi "2,5 km", atau "2.5 km" dalam bahasa Inggris */
export function formatDistance(meters: number): string {
  return `${text.decimal.format(meters / 1000)} km`;
}

/** 83.456 menjadi "1:23.456" */
export function formatTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const minutes = Math.floor(ms / 60000);
  const rest = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
  return `${minutes}:${rest}`;
}
