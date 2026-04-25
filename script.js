// ===== AtmoSphere — Multi-City Weather =====

const API_KEY = '71e40a797d764923b92130924242111';

const CITIES = [
  { id: 'dhaka',    name: 'Dhaka',    query: 'Dhaka,BD',      flag: '🇧🇩' },
  { id: 'london',   name: 'London',   query: 'London,UK',     flag: '🇬🇧' },
  { id: 'tokyo',    name: 'Tokyo',    query: 'Tokyo,JP',      flag: '🇯🇵' },
  { id: 'newyork',  name: 'New York', query: 'New York,US',   flag: '🇺🇸' },
  { id: 'dubai',    name: 'Dubai',    query: 'Dubai,AE',      flag: '🇦🇪' },
  { id: 'sydney',   name: 'Sydney',   query: 'Sydney,AU',     flag: '🇦🇺' },
];

const AQI_LABELS  = ['Good','Moderate','Unhealthy','Very Unhealthy','Hazardous'];
const AQI_CLASSES = ['badge-aqi-good','badge-aqi-moderate','badge-aqi-bad','badge-aqi-bad','badge-aqi-bad'];
const UV_LABELS   = ['Low','Low','Moderate','Moderate','High','High','Very High','Very High','Very High','Very High','Very High','Extreme'];

const WEATHER_ICONS = {
  sunny: '☀️', 'clear': '🌙', cloud: '☁️', overcast: '☁️',
  mist: '🌫️', fog: '🌫️', rain: '🌧️', drizzle: '🌦️',
  thunder: '⛈️', snow: '❄️', sleet: '🌨️', blizzard: '🌨️',
  'partly cloudy': '⛅', 'patchy': '🌤️',
  default: '🌡️'
};

let cityData = {};
let activeCity = 'dhaka';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function apiUrl(query, type = 'forecast') {
  if (type === 'forecast') {
    return `https://api.weatherapi.com/v1/forecast.json?key=${API_KEY}&q=${encodeURIComponent(query)}&days=7&aqi=yes&alerts=yes`;
  }
  return `https://api.weatherapi.com/v1/current.json?key=${API_KEY}&q=${encodeURIComponent(query)}&aqi=no`;
}

function weatherIcon(conditionText) {
  const t = (conditionText || '').toLowerCase();
  // Check longer phrases first
  if (t.includes('partly cloudy')) return '⛅';
  if (t.includes('patchy')) return '🌤️';
  for (const key of Object.keys(WEATHER_ICONS)) {
    if (t.includes(key)) return WEATHER_ICONS[key];
  }
  return WEATHER_ICONS.default;
}

function windDegToDir(deg) {
  const dirs = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

function sunProgress(sunrise, sunset) {
  const parse = s => {
    const [time, ampm] = s.split(' ');
    let [h, m] = time.split(':').map(Number);
    if (ampm === 'PM' && h !== 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  };
  const now  = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();
  const rise = parse(sunrise);
  const set  = parse(sunset);
  return Math.max(0, Math.min(100, ((nowM - rise) / (set - rise)) * 100));
}

function animateCount(id, target, decimals = 0) {
  const el = document.getElementById(id);
  if (!el) return;
  let current = 0;
  const step = Math.max(0.5, target / 30);
  const timer = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = decimals ? current.toFixed(decimals) : Math.floor(current);
    if (current >= target) {
      el.textContent = decimals ? target.toFixed(decimals) : Math.floor(target);
      clearInterval(timer);
    }
  }, 25);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function formatHour(timeStr) {
  return timeStr.split(' ')[1].slice(0, 5);
}

function uvLabel(index) {
  return UV_LABELS[Math.min(index, UV_LABELS.length - 1)] || 'Low';
}

// ─── Fetch ────────────────────────────────────────────────────────────────────

async function fetchAllCities() {
  const loading = document.getElementById('loading');
  const error   = document.getElementById('error-state');
  const dataSec = document.getElementById('data-section');
  const loadSub = document.getElementById('loading-sub');

  loading.style.display    = 'flex';
  error.style.display      = 'none';
  dataSec.style.display    = 'none';

  try {
    const tabRequests = CITIES.map(c => {
      if (loadSub) loadSub.textContent = `Linking ${c.name}…`;
      return fetch(apiUrl(c.query))
        .then(r => r.json())
        .then(d => ({ id: c.id, temp: Math.round(d.current.temp_c), data: d }))
        .catch(() => ({ id: c.id, temp: '?', data: null }));
    });

    const tabResults = await Promise.all(tabRequests);
    const tabTemps = {};
    tabResults.forEach(r => { tabTemps[r.id] = r.temp; });

    buildCityTabs(tabTemps);
    await fetchCityFull(activeCity);

    loading.style.display = 'none';
    dataSec.style.display = 'block';
  } catch (err) {
    console.error(err);
    loading.style.display = 'none';
    error.style.display   = 'block';
  }
}

async function fetchCityFull(cityId) {
  const city = CITIES.find(c => c.id === cityId);
  if (!city) return;

  const dataSec = document.getElementById('data-section');
  if (dataSec) dataSec.style.opacity = '0.4';

  const data = await fetch(apiUrl(city.query, 'forecast')).then(r => r.json());
  cityData[cityId] = data;

  if (dataSec) {
    dataSec.style.opacity = '1';
    dataSec.style.animation = 'none';
    setTimeout(() => { dataSec.style.animation = 'fadeUp .4s ease both'; }, 10);
  }

  renderCityData(cityId, data);
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────

function buildCityTabs(temps = {}) {
  const container = document.getElementById('city-tabs');
  if (!container) return;
  container.innerHTML = CITIES.map(c => `
    <div class="city-tab ${c.id === activeCity ? 'active' : ''}" id="tab-${c.id}" onclick="switchCity('${c.id}')">
      ${c.flag} ${c.name}
      <span class="city-temp">${temps[c.id] !== undefined ? temps[c.id] + '°' : '—'}</span>
    </div>
  `).join('');
}

function switchCity(cityId) {
  if (cityId === activeCity) return;
  activeCity = cityId;
  document.querySelectorAll('.city-tab').forEach(t => {
    t.classList.toggle('active', t.id === `tab-${cityId}`);
  });
  if (cityData[cityId]) {
    renderCityData(cityId, cityData[cityId]);
  } else {
    fetchCityFull(cityId);
  }
}

// ─── Render ───────────────────────────────────────────────────────────────────

function renderCityData(cityId, data) {
  const c = data.current;
  const l = data.location;
  const f = data.forecast?.forecastday || [];
  const alerts = data.alerts?.alert || [];

  // Alert
  const alertBar = document.getElementById('alert-bar');
  if (alerts.length > 0) {
    setText('alert-text', alerts[0].headline || alerts[0].event);
    alertBar.style.display = 'flex';
  } else {
    alertBar.style.display = 'none';
  }

  // Location
  setText('loc-name', `${l.name}, ${l.country}`);
  setText('loc-meta', `${l.region} · ${l.tz_id}`);

  // Condition text & icon
  const condText = c.condition.text;
  setText('condition-text', condText);
  const iconEl = document.getElementById('condition-icon');
  if (iconEl) iconEl.textContent = weatherIcon(condText);

  // Temperature
  animateCount('temp-val', Math.round(c.temp_c));
  setText('feels-val', Math.round(c.feelslike_c));

  const today = f[0];
  if (today) {
    setText('temp-hi', Math.round(today.day.maxtemp_c));
    setText('temp-lo', Math.round(today.day.mintemp_c));
    const dew = Math.round(c.temp_c - ((100 - c.humidity) / 5));
    setText('dewpoint-val', dew);
  }

  // AQI badge
  const aqiIdx = (c.air_quality?.['us-epa-index'] ?? 1) - 1;
  const badge = document.getElementById('aqi-badge');
  if (badge) {
    badge.className = `badge ${AQI_CLASSES[aqiIdx]}`;
    setText('aqi-text', `AQI · ${AQI_LABELS[aqiIdx]}`);
  }

  // UV
  const uvIdx = c.uv || 0;
  setText('uv-text', `UV ${uvIdx} · ${uvLabel(uvIdx)}`);

  // Stats
  setText('wind-val', `${c.wind_kph}`);
  setText('wind-dir', `${c.wind_dir} ${windDegToDir(c.wind_degree)}`);
  setText('hum-val', `${c.humidity}%`);
  setText('hum-sub', c.humidity > 70 ? 'HIGH' : c.humidity < 40 ? 'DRY' : 'NORMAL');
  setText('vis-val', `${c.vis_km}`);
  setText('cloud-val', `${c.cloud}%`);
  setText('pressure-val', `${c.pressure_mb}`);
  setText('precip-val', `${c.precip_mm}`);

  // Sun arc
  if (today) {
    const astro = today.astro;
    setText('sunrise-val', astro.sunrise);
    setText('sunset-val', astro.sunset);
    const pct = sunProgress(astro.sunrise, astro.sunset);
    const fill = document.getElementById('sun-fill');
    const cursor = document.getElementById('sun-cursor');
    if (fill) fill.style.width = pct + '%';
    if (cursor) cursor.style.left = pct + '%';
  }

  // Compass
  const deg = c.wind_degree;
  const arrow = document.getElementById('compass-arrow');
  if (arrow) arrow.style.transform = `translateX(-50%) rotate(${deg}deg) translateY(-100%)`;
  setText('wind-big', Math.round(c.wind_kph));
  setText('wind-dir-text', `${c.wind_dir} — ${deg}°`);
  setText('wind-gust', `Gust: ${c.gust_kph} km/h`);

  // Mini stat bars
  setText('m-hum', c.humidity);
  setText('m-uv', uvIdx);
  setText('m-uv-label', uvLabel(uvIdx).toUpperCase());
  setText('m-cloud', c.cloud);
  setText('m-vis', c.vis_km);
  setTimeout(() => {
    const bh = document.getElementById('bar-hum');
    const bu = document.getElementById('bar-uv');
    const bc = document.getElementById('bar-cloud');
    const bv = document.getElementById('bar-vis');
    if (bh) bh.style.width = c.humidity + '%';
    if (bu) bu.style.width = Math.min(100, uvIdx * 9) + '%';
    if (bc) bc.style.width = c.cloud + '%';
    if (bv) bv.style.width = Math.min(100, (c.vis_km / 20) * 100) + '%';
  }, 100);

  renderHourly(today?.hour || []);
  renderDaily(f);
  renderAQIPanel(c.air_quality);

  setText('last-updated', 'Last sync: ' + new Date().toLocaleTimeString('en-US', { hour12: false }));
}

// ─── Hourly ───────────────────────────────────────────────────────────────────

function renderHourly(hours) {
  const now = new Date().getHours();
  const container = document.getElementById('hourly-scroll');
  if (!container) return;
  const slice = hours.slice(now, now + 12);
  if (!slice.length) { container.innerHTML = '<div style="color:var(--text-muted);font-size:12px;">No data</div>'; return; }

  container.innerHTML = slice.map(h => {
    const t = formatHour(h.time);
    const icon = weatherIcon(h.condition.text);
    const rain = h.chance_of_rain;
    const isNow = parseInt(t) === now;
    return `<div class="hour-item${isNow ? ' active-hour' : ''}">
      <div class="hour-time">${isNow ? 'NOW' : t}</div>
      <div class="hour-icon">${icon}</div>
      <div class="hour-temp">${Math.round(h.temp_c)}°</div>
      <div class="hour-rain">${rain}% 🌧</div>
    </div>`;
  }).join('');
}

// ─── Daily ────────────────────────────────────────────────────────────────────

function renderDaily(days) {
  const container = document.getElementById('daily-forecast');
  if (!container || !days?.length) { if(container) container.innerHTML = '<div style="color:var(--text-muted);font-size:12px;">No data</div>'; return; }

  const dayNames = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  const allTemps = days.map(x => x.day.maxtemp_c);
  const minAll = Math.min(...allTemps);
  const maxAll = Math.max(...allTemps);

  container.innerHTML = days.map((d, i) => {
    const date   = new Date(d.date);
    const dayStr = i === 0 ? 'TODAY' : i === 1 ? 'TMRW' : dayNames[date.getDay()];
    const icon   = weatherIcon(d.day.condition.text);
    const hi     = Math.round(d.day.maxtemp_c);
    const lo     = Math.round(d.day.mintemp_c);
    const rain   = d.day.daily_chance_of_rain;
    const pctL = maxAll === minAll ? 0 : ((lo - minAll) / (maxAll - minAll)) * 100;
    const pctW = maxAll === minAll ? 100 : ((hi - lo) / (maxAll - minAll)) * 100;

    return `<div class="daily-row">
      <div class="daily-day">${dayStr}</div>
      <div class="daily-icon">${icon}</div>
      <div class="daily-desc">${d.day.condition.text}</div>
      <div class="daily-bar-wrap">
        <div class="daily-bar-inner" style="left:${pctL}%;width:${pctW}%"></div>
      </div>
      <div class="daily-temps">
        <div class="daily-lo">${lo}°</div>
        <div class="daily-hi">${hi}°</div>
      </div>
      <div class="daily-rain-chance">${rain}%</div>
    </div>`;
  }).join('');
}

// ─── AQI Panel ────────────────────────────────────────────────────────────────

function renderAQIPanel(aq) {
  const container = document.getElementById('aqi-details');
  if (!container) return;
  if (!aq) { container.innerHTML = '<div style="color:var(--text-muted);font-size:12px;">No AQI data</div>'; return; }

  const pollutants = [
    { key: 'co',    label: 'CO',    unit: 'μg/m³', max: 10000 },
    { key: 'no2',   label: 'NO₂',   unit: 'μg/m³', max: 200   },
    { key: 'o3',    label: 'O₃',    unit: 'μg/m³', max: 180   },
    { key: 'pm2_5', label: 'PM2.5', unit: 'μg/m³', max: 75    },
    { key: 'pm10',  label: 'PM10',  unit: 'μg/m³', max: 150   },
    { key: 'so2',   label: 'SO₂',   unit: 'μg/m³', max: 350   },
  ];

  container.innerHTML = pollutants.map(p => {
    const val  = aq[p.key] != null ? parseFloat(aq[p.key]).toFixed(1) : '—';
    const pct  = aq[p.key] != null ? Math.min(100, (aq[p.key] / p.max) * 100) : 0;
    const barColor = pct < 33 ? '#34c759' : pct < 66 ? '#ff9500' : '#ff3b30';
    return `<div style="margin-bottom:12px;">
      <div style="display:flex;justify-content:space-between;margin-bottom:5px;">
        <span style="font-size:10px;color:var(--text-muted);letter-spacing:1px;">${p.label}</span>
        <span style="font-size:12px;font-weight:700;color:var(--white);">${val} <span style="font-size:9px;color:var(--text-muted);">${p.unit}</span></span>
      </div>
      <div style="height:3px;background:rgba(255,255,255,0.1);border-radius:3px;overflow:hidden;">
        <div style="height:100%;width:${pct}%;background:${barColor};transition:width .8s ease;border-radius:3px;"></div>
      </div>
    </div>`;
  }).join('');
}

// ─── Retry ────────────────────────────────────────────────────────────────────

function retryAll() {
  cityData = {};
  fetchAllCities();
}

// ─── Init ─────────────────────────────────────────────────────────────────────

fetchAllCities();
