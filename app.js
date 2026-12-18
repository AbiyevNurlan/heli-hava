import { parseMetar, assess, densityAlt, fuel } from './wx.js';
import { pick } from './noaa.js';
const NOAA = 'https://raw.githubusercontent.com/AbiyevNurlan/heli-hava/data/noaa.json';
const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));

const PLACES = [
  ['UBBB', 'Bakı (Heydər Əliyev)', 40.4675, 50.0467], ['UBBG', 'Gəncə', 40.7377, 46.3176], ['UBBL', 'Lənkəran', 38.7464, 48.818],
  ['UBBQ', 'Qəbələ', 40.8267, 47.7125], ['UBBN', 'Naxçıvan', 39.1888, 45.4584], ['UBBY', 'Zaqatala', 41.5622, 46.6672],
  ['UBBF', 'Füzuli', 39.5964, 47.1958], ['UBBZ', 'Zəngilan', 39.1, 46.73],
];
const lim = load('heli-lim', { wind: '', gust: '', vis: 5000, ceiling: 1500 });
let place = PLACES[0], seq = 0, last = null;
$('#place').append(...PLACES.map((p, i) => el('option', { value: i, textContent: `${p[1]} — ${p[0]}` })));

const json = async (url, text) => { const r = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined, cache: 'no-store' }); if (!r.ok) throw 0; return text ? r.text() : r.json(); };
const tile = (name, value) => el('p', {}, el('small', { textContent: name }), el('b', { textContent: value }));
const show = (v, unit = '') => v === null || v === undefined ? '—' : v + unit;

async function refresh() {
  const id = ++seq, [icao, , lat, lon] = place;
  last = null; $('#verdict').className = 'card'; $('#verdict').textContent = 'Yüklənir…';
  $('#metar').textContent = ''; $('#taf').textContent = ''; $('#now').replaceChildren(); $('#hours').replaceChildren();
  const q = `latitude=${lat}&longitude=${lon}&wind_speed_unit=kn&timezone=auto&forecast_days=2&daily=sunrise,sunset&hourly=temperature_2m,dew_point_2m,precipitation_probability,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cape,pressure_msl,freezing_level_height&timeformat=unixtime`;
  const [mirror, fc, noaa] = await Promise.all([
    icao ? json(`https://metar.vatsim.net/${icao}`, true).catch(() => '') : '',
    json(`https://api.open-meteo.com/v1/forecast?${q}`).catch(() => null),
    icao ? json(`${NOAA}?t=${Date.now()}`).catch(() => null) : null,
  ]);
  if (id !== seq) return;
  // Güzgü və NOAA nüsxəsindən ən təzəsi götürülür
  const best = [[mirror, 'VATSIM güzgüsü'], [pick(noaa?.metar, icao), 'NOAA']]
    .map(([text, source]) => ({ m: parseMetar(text), raw: text.trim(), source }))
    .filter(c => c.m).sort((a, b) => b.m.time - a.m.time)[0];
  last = { metar: best?.m ?? null, raw: best?.raw, source: best?.source, taf: pick(noaa?.taf, icao), fetched: noaa?.fetched, fc }; render();
}

function render() {
  if (!last) return;
  const { metar: m, raw, source, taf, fetched, fc } = last, now = Date.now() / 1000;
  let i = -1;
  if (fc) i = fc.hourly.time.findLastIndex(t => t <= now);
  const h = k => i < 0 ? null : fc.hourly[k][i];
  const night = fc ? !fc.daily.sunrise.some((r, n) => now >= r && now <= fc.daily.sunset[n]) : false;
  const age = m ? Math.round((Date.now() - m.time) / 6e4) : null;
  const base = m ? { ...m, age } : { wind: h('wind_speed_10m'), gust: h('wind_gusts_10m'), vis: h('visibility'), temp: h('temperature_2m'), dew: h('dew_point_2m'), ceiling: null, cloudKnown: false };
  const r = assess({ ...base, rain: h('precipitation_probability'), cape: h('cape'), night }, lim);
  // Gələn 3 saatın model proqnozu ayrıca yoxlanır (indiki ölçmə ilə qarışdırılmır)
  if (i >= 0) {
    const next = k => Math.max(...fc.hourly[k].slice(i, i + 4).filter(v => v !== null));
    if (lim.gust && next('wind_gusts_10m') > lim.gust) r.reasons.push({ level: 1, text: `Proqnoz: 3 saat ərzində şıdırğı ${Math.round(next('wind_gusts_10m'))} kt-a çata bilər` });
    if (lim.wind && next('wind_speed_10m') > lim.wind) r.reasons.push({ level: 1, text: `Proqnoz: 3 saat ərzində külək ${Math.round(next('wind_speed_10m'))} kt-a çata bilər` });
  }
  if (!m) r.reasons.unshift({ level: 1, text: 'Bu yer üçün METAR yoxdur: yalnız model proqnozu' });
  if (!fc) r.reasons.unshift({ level: 1, text: 'Proqnoz yüklənmədi' });
  const tafAge = fetched ? Math.round((now - fetched) / 60) : null;
  if (!taf) r.reasons.push({ level: 1, text: 'TAF yoxdur: rəsmi mənbədən yoxlayın' });
  else if (tafAge > 180) r.reasons.push({ level: 1, text: 'TAF nüsxəsi köhnədir: rəsmi mənbədən yoxlayın' });
  if (/(^|\s)[+-]?(VC)?(TS|FZ)|\d{3}CB\b/.test(taf)) r.reasons.push({ level: 1, text: 'TAF-da ildırım, CB və ya dondurucu hadisə proqnozlaşdırılır' });
  $('#taf').replaceChildren(taf ? el('code', { textContent: taf }) : 'Bu yer üçün TAF yoxdur.', el('p', { className: 'note', textContent: tafAge === null ? '' : `NOAA-dan ${tafAge} dəqiqə əvvəl götürülüb.` }));
  const level = Math.max(r.level, taf && tafAge <= 180 ? 0 : 1,r.level, !m || !fc ? 1 : 0);
  $('#verdict').className = 'card l' + level;
  $('#verdict').replaceChildren(el('h2', { textContent: ['Avtomatik hədd pozuntusu tapılmadı (bu, uçuş icazəsi deyil)', 'DİQQƏT: yoxlanmalı məqamlar var', 'UÇMAYIN: hədd pozulur və ya təhlükə var'][level] }),
    el('ul', {}, ...r.reasons.map(x => el('li', { textContent: x.text }))));

  if (m) $('#metar').replaceChildren(el('code', { textContent: raw }), el('p', { className: 'note', textContent: 'Mənbə: ' + source }), el('div', { className: 'grid' },
    tile('Ölçülüb', `${m.time.toISOString().slice(11, 16)} UTC · ${age} dəq əvvəl`), tile('Külək', `${m.dir ?? '—'}° ${show(m.wind, ' kt')}${m.gust ? ' G' + m.gust : ''}`), tile('Görünüş', m.vis >= 9999 ? '10 km və çox' : show(m.vis, ' m')),
    tile('Bulud tavanı (yerdən)', m.ceiling ? m.ceiling + ' ft' : m.cloudKnown ? 'yoxdur' : 'bilinmir'), tile('Temperatur / şeh nöqtəsi', `${show(m.temp)} / ${show(m.dew)} °C`), tile('QNH', show(m.qnh, ' hPa'))));
  else $('#metar').textContent = 'METAR yoxdur. Rəsmi mənbədən yoxlayın.';

  if (!fc) return;
  const elev = fc.elevation * 3.281, temp = m?.temp ?? h('temperature_2m'), qnh = m?.qnh ?? h('pressure_msl');
  const clock = t => new Date((t + fc.utc_offset_seconds) * 1000).toISOString().slice(11, 16);
  const day = Math.max(0, fc.daily.sunrise.findLastIndex(t => t - 6 * 3600 <= now));
  $('#now').replaceChildren(tile('Sıxlıq hündürlüyü', temp === null || qnh === null ? '—' : densityAlt(elev, qnh, temp) + ' ft'),
    tile('Donma səviyyəsi', h('freezing_level_height') === null ? '—' : Math.round(h('freezing_level_height') * 3.281) + ' ft'),
    tile('Gün çıxır / batır', `${clock(fc.daily.sunrise[day])} / ${clock(fc.daily.sunset[day])}`), tile('CAPE', show(h('cape'), ' J/kg')));
  $('#hours').replaceChildren(...fc.hourly.time.map((t, n) => [t, n]).slice(Math.max(0, i), Math.max(0, i) + 13).map(([t, n]) => {
    const g = k => fc.hourly[k][n];
    const bad = (lim.gust && g('wind_gusts_10m') > lim.gust) || (lim.wind && g('wind_speed_10m') > lim.wind) || (g('visibility') !== null && g('visibility') < lim.vis);
    return el('tr', { className: bad ? 'bad' : '' }, ...[clock(t), `${show(g('wind_direction_10m'))}° ${show(g('wind_speed_10m'))} / ${show(g('wind_gusts_10m'))}`,
      g('visibility') === null ? '—' : (g('visibility') / 1000).toFixed(1), `${show(g('cloud_cover_low'))} / ${show(g('cloud_cover_mid'))} / ${show(g('cloud_cover_high'))}`,
      show(g('precipitation_probability')), show(g('temperature_2m'))].map(v => el('td', { textContent: v })));
  }));
}

for (const input of $('#limits').querySelectorAll('input')) {
  input.value = lim[input.name];
  input.oninput = () => { lim[input.name] = input.value === '' ? (input.name === 'vis' ? 5000 : input.name === 'ceiling' ? 1500 : '') : +input.value; store('heli-lim', lim); render(); };
}
$('#place').onchange = e => { place = PLACES[e.target.value]; if (place) refresh(); };
$('#here').onclick = () => navigator.geolocation.getCurrentPosition(p => {
  place = ['', 'Olduğum yer', +p.coords.latitude.toFixed(3), +p.coords.longitude.toFixed(3)];
  if (!$('#place option[value=me]')) $('#place').append(el('option', { value: 'me', textContent: 'Olduğum yer' }));
  $('#place').value = 'me'; refresh();
}, () => alert('Yer müəyyən edilmədi. Siyahıdan seçin.'));
$('#reload').onclick = refresh;
setInterval(refresh, 10 * 6e4);
document.addEventListener('visibilitychange', () => document.hidden || refresh());

$('#fuel').oninput = () => {
  const f = n => $(`#fuel [name=${n}]`);
  const ok = +f('trip').value > 0 && +f('burn').value > 0;
  $('#fuelout').textContent = ok ? `Ən azı ${fuel(f('trip').value, +f('burn').value, f('night').checked, f('extra').value)} litr (yol + ${f('night').checked ? 30 : 20} dəq ehtiyat + əlavə). Qızdırma, taksi və alternativ meydança üçün əlavə edin.` : '';
};

const CHECK = {
  'Pilot (IMSAFE)': ['Xəstəlik, dərman, stress, alkoqol, yorğunluq, qida yoxdur/qaydasındadır', 'Lisenziya, tip reytinqi və tibbi sertifikat etibarlıdır', 'Son uçuş təcrübəsi tələblərə uyğundur'],
  'Vertolyot': ['Uçuş yararlılığı sertifikatı, qeydiyyat, sığorta, radio icazəsi', 'Texniki jurnal: vaxtı keçmiş baxım və açıq nasazlıq yoxdur', 'Uçuşöncəsi baxış (RFM üzrə): yağ, hidravlika, rotor, quyruq rotoru', 'Yanacaq miqdarı və keyfiyyəti (su, çirk)', 'Çəki və mərkəzləşmə hədd daxilində', 'Sıxlıq hündürlüyündə asılı qalma (HOGE/HIGE) performansı yetərlidir', 'Bağlanmayan əşya yoxdur, yük bərkidilib'],
  'Marşrut və icazə': ['METAR, TAF və külək marşrut boyu oxunub', 'NOTAM və qadağan zonaları yoxlanıb', 'Uçuş planı verilib, icazə alınıb', 'Alternativ eniş meydançası seçilib', 'Maneələr: elektrik xətləri, dirəklər, dağ keçidləri'],
  'Təhlükəsizlik': ['ELT işlək və qeydiyyatdadır', 'Dəniz üzərində: xilasetmə jiletləri', 'İlk yardım dəsti, yanğınsöndürən, isti geyim', 'Sərnişinlərə təlimat verilib (quyruq rotoru!)', 'Yerdə kimsə marşrutu və qayıdış vaxtını bilir'],
};
let ticked = load('heli-check', {});
const items = Object.values(CHECK).flat();
function drawCheck() {
  const count = () => $('#done').textContent = `${items.filter(x => ticked[x]).length}/${items.length}`;
  $('#check').replaceChildren(...Object.entries(CHECK).map(([title, list]) => el('fieldset', {}, el('legend', { textContent: title }), ...list.map(text => {
    const box = el('input', { type: 'checkbox', checked: !!ticked[text] });
    box.onchange = () => { ticked[text] = box.checked; store('heli-check', ticked); count(); };
    return el('label', { className: 'check' }, box, text);
  }))));
  count();
}
$('#clear').onclick = () => { ticked = {}; store('heli-check', ticked); drawCheck(); };
drawCheck(); refresh();
