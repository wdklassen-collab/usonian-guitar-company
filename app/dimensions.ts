export type DimensionUnit = 'in' | 'mm';

export function dimensionEntry(raw:string, fallback:DimensionUnit) {
  const match = raw.trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*(in|mm)?$/i);
  if (!match) return null;
  const unit = match[2]?.toLowerCase() === 'mm' ? 'mm' : match[2] ? 'in' : fallback;
  const value = Number(match[1]);
  const mm = value * (unit === 'in' ? 25.4 : 1);
  if (!Number.isFinite(mm)) return null;
  return {mm, value, unit:unit as DimensionUnit, label:match[1]+' '+unit};
}