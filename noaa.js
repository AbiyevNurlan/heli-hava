// NOAA hesabatlarını stansiyaya görə ayırır (TAF davam sətirləri boşluqla başlayır).
export function pick(text, icao) {
  const blocks = String(text || '').split(/\n(?=\S)/);
  return (blocks.find(b => new RegExp(`^(?:(?:METAR|SPECI|TAF)\\s+)?(?:(?:AMD|COR)\\s+)?${icao}\\s`).test(b)) || '').trim();
}
