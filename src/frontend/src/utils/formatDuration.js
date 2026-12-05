export function formatDuration(raw) {
  if (raw == null || raw === "") return "";
  const str = String(raw).trim();
  if (/^\d+(?:\.\d+)?$/.test(str)) return `${str} min`;
  return str;
}
