// Saf hesablamalar. Qayda: məlumat yoxdursa, heç vaxt "problem yoxdur" sayılmır.
export function parseMetar(raw, now = new Date()) {
  const text = String(raw || '').trim().split(/\s(?:RMK|TEMPO|BECMG|NOSIG)\b/)[0];
  const t = text.match(/\b(\d\d)(\d\d)(\d\d)Z\b/);
  if (!t) return null;
  let time = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), +t[1], +t[2], +t[3]));
  if (time - now > 864e5) time = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, +t[1], +t[2], +t[3]));
  const rest = text.slice(t.index + t[0].length);
  const w = rest.match(/\b(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)\b/);
  const kt = x => x === undefined ? null : Math.round(+x * (w[4] === 'MPS' ? 1.944 : 1));
  const cavok = /\bCAVOK\b/.test(rest);
  const vis = cavok ? 10000 : (rest.match(/(?:^|\s)(\d{4})(?=\s|$)/) || [])[1];
  const layers = [...rest.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3}|\/\/\/)(CB|TCU)?/g)];
  const ceil = layers.filter(l => ['BKN', 'OVC', 'VV'].includes(l[1]) && l[2] !== '///').map(l => +l[2] * 100);
  const known = cavok || /\b(NSC|NCD|SKC|CLR)\b/.test(rest) || (layers.length > 0 && layers.every(l => l[2] !== '///'));
  const td = rest.match(/\s(M?\d\d)\/(M?\d\d)(?=\s|$)/), q = rest.match(/\bQ(\d{4})\b/);
  const num = s => +s.replace('M', '-');
  return { time, wind: w ? kt(w[2]) : null, gust: w ? kt(w[3]) : null, dir: w ? w[1] : null,
    vis: vis === undefined ? null : +vis, ceiling: ceil.length ? Math.min(...ceil) : null, cloudKnown: known,
    storm: /(^|\s)[+-]?(VC)?TS|\d{3}CB\b|\/\/\/CB/.test(rest), freezing: /(^|\s)[+-]?FZ/.test(rest),
    temp: td ? num(td[1]) : null, dew: td ? num(td[2]) : null, qnh: q ? +q[1] : null };
}

// ISA (ISO 2533) əsasında sıxlıq hündürlüyü, fut
export function densityAlt(elevFt, qnh, temp) {
  const pa = elevFt + (1013.25 - qnh) * 27;
  return Math.round(pa + 118.8 * (temp - (15 - 1.98 * pa / 1000)));
}

// x: wind,gust,vis(m),ceiling(ft),cloudKnown,storm,freezing,temp,dew,rain(%),cape,night,age(dəq); lim: wind,gust,vis,ceiling
export function assess(x, lim) {
  const out = [], add = (level, text) => out.push({ level, text });
  const has = v => v !== null && v !== undefined && !Number.isNaN(v);
  if (x.age > 70) add(1, `METAR ${x.age} dəqiqə əvvəl ölçülüb: yenisini rəsmi mənbədən yoxlayın`);
  if (x.storm) add(2, 'İldırım / topa-yağış buludu (CB) var');
  if (x.freezing) add(2, 'Dondurucu yağıntı: buzlaşma');
  if (!has(x.vis)) add(1, 'Görünüş məlumatı yoxdur');
  else if (x.vis < lim.vis) add(2, `Görünüş ${x.vis} m, həddiniz ${lim.vis} m`);
  if (has(x.ceiling) && x.ceiling < lim.ceiling) add(2, `Bulud tavanı ${x.ceiling} ft, həddiniz ${lim.ceiling} ft`);
  if (!x.cloudKnown) add(1, 'Bulud hündürlüyü tam bilinmir');
  for (const [k, name] of [['wind', 'Külək'], ['gust', 'Külək şıdırğısı']]) {
    if (!has(x[k])) { if (k === 'wind') add(1, 'Külək məlumatı yoxdur'); }
    else if (!has(lim[k]) || !lim[k]) { if (k === 'wind') add(1, 'Vertolyotun külək həddini yazın'); }
    else if (x[k] > lim[k]) add(2, `${name} ${x[k]} kt, həddiniz ${lim[k]} kt`);
  }
  if (has(x.temp) && x.temp <= 5 && (x.vis < 5000 || has(x.ceiling) || x.rain >= 40)) add(1, 'Soyuq və nəm hava: buzlaşma riski');
  if (has(x.temp) && has(x.dew) && x.temp - x.dew <= 2) add(1, 'Temperatur şeh nöqtəsinə yaxındır: duman riski');
  if (x.rain >= 50) add(1, `Yağış ehtimalı ${x.rain}%`);
  if (x.cape >= 1000) add(1, 'Atmosfer qeyri-sabitdir: ildırım inkişaf edə bilər');
  if (x.night) add(1, 'Qaranlıq vaxtdır: gecə uçuşu səlahiyyəti və avadanlığı lazımdır');
  return { level: Math.max(0, ...out.map(o => o.level)), reasons: out.sort((a, b) => b.level - a.level) };
}

// Yanacaq: yol + ehtiyat (gündüz 20, gecə 30 dəq)
export const fuel = (tripMin, perHour, night, extra = 0) => Math.ceil((+tripMin + (night ? 30 : 20)) / 60 * perHour + +extra);
