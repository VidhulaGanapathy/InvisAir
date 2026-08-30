/* ================================================================
   InvisAir — application logic
   All air-quality figures are simulated for demonstration purposes.
================================================================ */

(function(){
"use strict";

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ----------------------------------------------------------------
   1. CITY DATA
   x/y are pre-projected onto the 480x640 viewBox used by #india-map,
   generated from a real India state-boundary dataset.
---------------------------------------------------------------- */
const CITIES = [
  { name:"Delhi",               state:"Delhi",              x:151.8, y:123.7, base:320 },
  { name:"Mumbai",              state:"Maharashtra",        x:85.4,  y:270.1, base:150 },
  { name:"Bengaluru",           state:"Karnataka",          x:157.8, y:363.8, base:70  },
  { name:"Chennai",             state:"Tamil Nadu",         x:198.8, y:362.1, base:85  },
  { name:"Kolkata",             state:"West Bengal",        x:323.1, y:216.4, base:210 },
  { name:"Hyderabad",           state:"Telangana",          x:171.5, y:296.1, base:100 },
  { name:"Pune",                state:"Maharashtra",        x:100.4, y:278.6, base:110 },
  { name:"Ahmedabad",           state:"Gujarat",             x:80.7,  y:209.5, base:180 },
  { name:"Jaipur",              state:"Rajasthan",          x:130.0, y:149.8, base:190 },
  { name:"Lucknow",             state:"Uttar Pradesh",      x:209.2, y:150.8, base:240 },
  { name:"Chandigarh",          state:"Chandigarh",         x:145.3, y:91.2,  base:140 },
  { name:"Bhopal",              state:"Madhya Pradesh",     x:155.0, y:205.9, base:120 },
  { name:"Patna",               state:"Bihar",              x:273.5, y:170.1, base:260 },
  { name:"Guwahati",            state:"Assam",              x:374.8, y:161.6, base:100 },
  { name:"Kochi",               state:"Kerala",             x:137.4, y:410.5, base:45  },
  { name:"Nagpur",              state:"Maharashtra",        x:180.7, y:238.3, base:130 },
  { name:"Indore",              state:"Madhya Pradesh",     x:131.1, y:214.2, base:125 },
  { name:"Kanpur",              state:"Uttar Pradesh",      x:199.8, y:156.9, base:280 },
  { name:"Surat",               state:"Gujarat",             x:84.6,  y:238.0, base:140 },
  { name:"Varanasi",            state:"Uttar Pradesh",      x:240.3, y:174.3, base:230 },
  { name:"Amritsar",            state:"Punjab",             x:116.0, y:77.4,  base:170 },
  { name:"Coimbatore",          state:"Tamil Nadu",         x:148.0, y:393.8, base:60  },
  { name:"Visakhapatnam",       state:"Andhra Pradesh",     x:244.1, y:291.4, base:90  },
  { name:"Bhubaneswar",         state:"Odisha",             x:284.1, y:251.4, base:130 },
  { name:"Raipur",              state:"Chhattisgarh",       x:219.7, y:236.7, base:160 },
  { name:"Ranchi",              state:"Jharkhand",          x:276.2, y:204.6, base:150 },
  { name:"Dehradun",            state:"Uttarakhand",        x:164.5, y:97.6,  base:90  },
  { name:"Shillong",            state:"Meghalaya",          x:377.2, y:170.3, base:55  },
  { name:"Srinagar",            state:"Jammu & Kashmir",    x:114.8, y:39.8,  base:65  },
  { name:"Thiruvananthapuram",  state:"Kerala",             x:147.7, y:432.1, base:40  },
];

/* deterministic pseudo-random so a city's "personality" stays stable across renders */
function seededRand(seed){
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}
function cityHash(name, salt){
  let h = salt;
  for(let i=0;i<name.length;i++) h = (h*31 + name.charCodeAt(i)) % 100000;
  return h;
}

CITIES.forEach((c,i)=>{
  c.id = c.name.toLowerCase().replace(/\s+/g,'-');
  c.jitterSeed = i * 7.13;
});

/* ----------------------------------------------------------------
   2. AQI helpers
---------------------------------------------------------------- */
function aqiCategory(aqi){
  if(aqi <= 50)  return { key:'safe',      label:'Safe',      color:'var(--aq-safe)',      hex:'#7fa66f' };
  if(aqi <= 150) return { key:'moderate',  label:'Moderate',  color:'var(--aq-moderate)',  hex:'#d1a24a' };
  if(aqi <= 300) return { key:'unhealthy', label:'Unhealthy', color:'var(--aq-unhealthy)', hex:'#c1683c' };
  return              { key:'hazardous', label:'Hazardous', color:'var(--aq-hazardous)', hex:'#7a2b2e' };
}

function liveAqi(city, tickOffset){
  tickOffset = tickOffset || 0;
  const wobble = (seededRand(city.jitterSeed + tickOffset*0.31) - 0.5) * 18;
  return Math.max(8, Math.round(city.base + wobble));
}
function deriveMetrics(city, aqi){
  const seed = city.jitterSeed;
  const pm25 = Math.max(4, Math.round(aqi * 0.62 + seededRand(seed+1)*10));
  const pm10 = Math.max(pm25+8, Math.round(aqi * 0.9 + seededRand(seed+2)*14));
  const humidity = Math.round(38 + seededRand(seed+3)*45);
  const temp = Math.round(21 + seededRand(seed+4)*14);
  return { pm25, pm10, humidity, temp };
}
function trendFor(city){
  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  return days.map((d,i)=>{
    const aqi = Math.max(10, Math.round(city.base + (seededRand(city.jitterSeed + i*1.7) - 0.5) * 90));
    const m = deriveMetrics(city, aqi);
    return { day:d, aqi, pm25:m.pm25, humidity:m.humidity };
  });
}

/* ----------------------------------------------------------------
   3. Clock — analog + digital, IST
---------------------------------------------------------------- */
const clockTicksG = document.getElementById('clock-ticks');
const clockNumG = document.getElementById('clock-numerals');
(function buildClockFace(){
  if(!clockTicksG) return;
  const cx=120, cy=120, rOuter=100, rInnerMajor=86, rInnerMinor=92, rNum=72;
  for(let i=0;i<60;i++){
    const angle = (i/60) * Math.PI*2 - Math.PI/2;
    const major = i % 5 === 0;
    const r1 = major ? rInnerMajor : rInnerMinor;
    const x1 = cx + r1*Math.cos(angle), y1 = cy + r1*Math.sin(angle);
    const x2 = cx + rOuter*Math.cos(angle), y2 = cy + rOuter*Math.sin(angle);
    const line = document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1',x1); line.setAttribute('y1',y1);
    line.setAttribute('x2',x2); line.setAttribute('y2',y2);
    line.setAttribute('class', major ? 'clock-tick-major' : 'clock-tick');
    clockTicksG.appendChild(line);
  }
  for(let n=1;n<=12;n++){
    const angle = (n/12) * Math.PI*2 - Math.PI/2;
    const x = cx + rNum*Math.cos(angle), y = cy + rNum*Math.sin(angle);
    const t = document.createElementNS('http://www.w3.org/2000/svg','text');
    t.setAttribute('x',x); t.setAttribute('y',y);
    t.setAttribute('class','clock-numeral');
    t.textContent = n;
    clockNumG.appendChild(t);
  }
})();

function getISTParts(){
  // IST = UTC+5:30, no DST
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset()*60000;
  const ist = new Date(utcMs + 5.5*3600000);
  return ist;
}
function pad2(n){ return n.toString().padStart(2,'0'); }
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const handHour = document.getElementById('hand-hour');
const handMin = document.getElementById('hand-min');
const handSec = document.getElementById('hand-sec');

function tickClock(){
  const ist = getISTParts();
  const h = ist.getHours(), m = ist.getMinutes(), s = ist.getSeconds();
  const timeStr = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  const dateStr = `${ist.getDate()} ${MONTHS[ist.getMonth()]} ${ist.getFullYear()}`;

  ['topbar-time','map-time','detail-time'].forEach(id=>{ const el=document.getElementById(id); if(el) el.textContent=timeStr; });
  ['topbar-date','map-date','detail-date'].forEach(id=>{ const el=document.getElementById(id); if(el) el.textContent=dateStr; });
  const digital = document.getElementById('clock-digital');
  if(digital) digital.textContent = timeStr;

  if(handHour){
    const hourDeg = ((h%12) + m/60) * 30;
    const minDeg = (m + s/60) * 6;
    const secDeg = s * 6;
    handHour.setAttribute('transform', `rotate(${hourDeg} 120 120)`);
    handMin.setAttribute('transform', `rotate(${minDeg} 120 120)`);
    handSec.setAttribute('transform', `rotate(${secDeg} 120 120)`);
  }
}
tickClock();
setInterval(tickClock, 1000);

/* ----------------------------------------------------------------
   4. Haze particle canvas — density scales with average AQI
---------------------------------------------------------------- */
const canvas = document.getElementById('haze-canvas');
const ctx = canvas.getContext('2d');
let W,H, particles=[];
let currentHazeLevel = 0.45; // 0..1, updated per view

function resizeCanvas(){
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function initParticles(){
  const count = REDUCED_MOTION ? 0 : Math.round(40 + currentHazeLevel*90);
  particles = [];
  for(let i=0;i<count;i++){
    particles.push({
      x: Math.random()*W,
      y: Math.random()*H,
      r: 20 + Math.random()*70,
      speed: (0.08 + Math.random()*0.25) * (0.5 + currentHazeLevel),
      drift: (Math.random()-0.5)*0.15,
      alpha: 0.02 + Math.random()*0.05 * (0.6+currentHazeLevel)
    });
  }
}
initParticles();

function drawParticles(){
  ctx.clearRect(0,0,W,H);
  ctx.fillStyle = '#c9d3d6';
  particles.forEach(p=>{
    ctx.beginPath();
    ctx.globalAlpha = p.alpha;
    ctx.filter = 'blur(0px)';
    const grad = ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r);
    grad.addColorStop(0, `rgba(201,211,214,${p.alpha})`);
    grad.addColorStop(1, 'rgba(201,211,214,0)');
    ctx.fillStyle = grad;
    ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
    ctx.fill();
    p.x += p.speed;
    p.y += p.drift;
    if(p.x - p.r > W) p.x = -p.r;
    if(p.y < -p.r) p.y = H+p.r;
    if(p.y > H+p.r) p.y = -p.r;
  });
  ctx.globalAlpha = 1;
  if(!REDUCED_MOTION) requestAnimationFrame(drawParticles);
}
if(!REDUCED_MOTION) requestAnimationFrame(drawParticles);
else drawParticles();

function setHazeLevel(level){
  currentHazeLevel = Math.max(0, Math.min(1, level));
  initParticles();
}

/* ----------------------------------------------------------------
   5. Routing
---------------------------------------------------------------- */
const views = { home:document.getElementById('view-home'), map:document.getElementById('view-map'), detail:document.getElementById('view-detail') };

function showView(name){
  Object.values(views).forEach(v=>v.classList.remove('view-active'));
  views[name].classList.add('view-active');
  window.scrollTo(0,0);
}

function navigate(hash){
  window.location.hash = hash;
}

function handleRoute(){
  const hash = window.location.hash.replace('#','') || 'home';
  if(hash === 'home'){
    showView('home');
    setHazeLevel(avgAqiRatio());
  } else if(hash === 'map'){
    showView('map');
    setHazeLevel(avgAqiRatio());
    renderMapMarkers();
  } else if(hash.startsWith('city:')){
    const cityId = hash.slice(5);
    const city = CITIES.find(c=>c.id===cityId);
    if(city){
      showView('detail');
      renderDetail(city);
    } else {
      navigate('map');
    }
  } else {
    showView('home');
  }
}
window.addEventListener('hashchange', handleRoute);

function avgAqiRatio(){
  const avg = CITIES.reduce((s,c)=>s+c.base,0) / CITIES.length;
  return Math.min(1, avg/350);
}

document.getElementById('btn-view-map').addEventListener('click', ()=> navigate('map'));
document.getElementById('btn-back-home').addEventListener('click', ()=> navigate('home'));
document.getElementById('btn-back-map').addEventListener('click', ()=> navigate('map'));

/* ----------------------------------------------------------------
   6. Map markers, tooltip, nearby panel
---------------------------------------------------------------- */
const markersG = document.getElementById('map-markers');
const tooltip = document.getElementById('map-tooltip');
let mapRendered = false;

function renderMapMarkers(){
  if(mapRendered) return; // static positions, only draw once
  mapRendered = true;
  CITIES.forEach((city, idx)=>{
    const aqi = liveAqi(city);
    const cat = aqiCategory(aqi);
    const g = document.createElementNS('http://www.w3.org/2000/svg','g');
    g.setAttribute('class', 'city-marker marker-enter' + (cat.key==='unhealthy'||cat.key==='hazardous' ? ' pulsing' : ''));
    g.setAttribute('data-city', city.id);
    g.style.animationDelay = (idx*0.025)+'s';
    g.style.color = cat.hex;

    const ripple = document.createElementNS('http://www.w3.org/2000/svg','circle');
    ripple.setAttribute('cx', city.x); ripple.setAttribute('cy', city.y); ripple.setAttribute('r', 6);
    ripple.setAttribute('class','marker-ripple');
    ripple.setAttribute('stroke', cat.hex);
    g.appendChild(ripple);

    const dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
    dot.setAttribute('cx', city.x); dot.setAttribute('cy', city.y); dot.setAttribute('r', 5.5);
    dot.setAttribute('class','marker-dot');
    dot.setAttribute('fill', cat.hex);
    dot.setAttribute('stroke', '#1b2129');
    dot.setAttribute('stroke-width', '1.2');
    g.appendChild(dot);

    g.addEventListener('mouseenter', (e)=> showTooltip(city, e));
    g.addEventListener('mousemove', (e)=> positionTooltip(e));
    g.addEventListener('mouseleave', hideTooltip);
    g.addEventListener('click', ()=> openNearby(city));

    markersG.appendChild(g);
  });
}

function showTooltip(city, e){
  tooltip.textContent = city.name;
  tooltip.classList.add('visible');
  positionTooltip(e);
}
function positionTooltip(e){
  tooltip.style.left = e.clientX + 'px';
  tooltip.style.top = e.clientY + 'px';
}
function hideTooltip(){ tooltip.classList.remove('visible'); }

function nearestCities(origin, count){
  return CITIES
    .filter(c=>c.name!==origin.name)
    .map(c=>({ c, d: Math.hypot(c.x-origin.x, c.y-origin.y) }))
    .sort((a,b)=>a.d-b.d)
    .slice(0,count)
    .map(o=>o.c);
}

const nearbyPanel = document.getElementById('nearby-panel');
const nearbyScrim = document.getElementById('nearby-scrim');
const nearbyList = document.getElementById('nearby-list');
const nearbyOrigin = document.getElementById('nearby-origin');

function openNearby(city){
  nearbyOrigin.textContent = city.name;
  document.querySelectorAll('.city-marker').forEach(m=>m.classList.remove('marker-active'));
  const activeMarker = markersG.querySelector(`[data-city="${city.id}"]`);
  if(activeMarker) activeMarker.classList.add('marker-active');

  const list = [city, ...nearestCities(city, 5)];
  nearbyList.innerHTML = '';
  list.forEach(c=>{
    const aqi = liveAqi(c);
    const cat = aqiCategory(aqi);
    const li = document.createElement('li');
    li.className = 'nearby-item';
    li.innerHTML = `
      <div class="nearby-item-left">
        <span class="nearby-status-dot" style="background:${cat.hex}"></span>
        <div>
          <div class="nearby-name">${c.name}</div>
          <div class="nearby-dist">${c.name===city.name ? 'selected location' : c.state}</div>
        </div>
      </div>
      <span class="nearby-aqi" style="color:${cat.hex}">${aqi}</span>
    `;
    li.addEventListener('click', ()=> navigate('city:'+c.id));
    nearbyList.appendChild(li);
  });

  nearbyPanel.classList.add('open');
  nearbyScrim.classList.add('visible');
  nearbyPanel.setAttribute('aria-hidden','false');
}
function closeNearby(){
  nearbyPanel.classList.remove('open');
  nearbyScrim.classList.remove('visible');
  nearbyPanel.setAttribute('aria-hidden','true');
}
document.getElementById('nearby-close').addEventListener('click', closeNearby);
nearbyScrim.addEventListener('click', closeNearby);

/* ----------------------------------------------------------------
   7. Detail page
---------------------------------------------------------------- */
const TIPS_BY_CATEGORY = {
  safe: [
    ["🏃","Great day for outdoor exercise — go for that run."],
    ["🪟","Open your windows and let fresh air circulate."],
    ["🌳","A walk in the park won't do any harm today."],
  ],
  moderate: [
    ["😷","Sensitive groups should carry a mask when outdoors."],
    ["🏃‍♀️","Keep outdoor workouts shorter than usual."],
    ["🪟","Air out your home in the early morning hours."],
  ],
  unhealthy: [
    ["🏃‍♂️","Skip the mid-day jog — try an indoor workout instead."],
    ["😷","Wear an N95 mask if you're heading outside."],
    ["🪟","Keep windows closed during peak traffic hours."],
    ["🌬️","Run an air purifier indoors if you have one."],
  ],
  hazardous: [
    ["🚫","Avoid outdoor activity entirely, especially for children and the elderly."],
    ["😷","An N95 mask is essential for any time spent outside."],
    ["🪟","Seal windows and doors; run purifiers on high."],
    ["🏥","Anyone with respiratory conditions should keep medication on hand."],
  ],
};

const PULSE_OPTIONS = [
  { emoji:'😊', name:'Fine' },
  { emoji:'😐', name:'Okay' },
  { emoji:'😷', name:'Heavy' },
  { emoji:'🤧', name:'Irritated' },
];

let currentCity = null;
let updateTimer = null;
let countdownSeconds = 15*60;
let microTickCount = 0;

function renderDetail(city){
  currentCity = city;
  countdownSeconds = 15*60;
  microTickCount = 0;

  document.getElementById('d-state').textContent = city.state;
  document.getElementById('d-place-name').textContent = city.name;

  refreshDetailReadings(true);

  setHazeLevel(Math.min(1, city.base/350));
  buildTrendChart('aqi');
  buildTips();
  buildForecast('today');
  buildCompare();
  buildPulse();
  resetNotify();
  setUpdatedNow();

  if(updateTimer) clearInterval(updateTimer);
  updateTimer = setInterval(detailTick, 1000);

  document.getElementById('detail-scroll').scrollTop = 0;
  document.querySelectorAll('.reveal').forEach(el=>el.classList.remove('in-view'));
  requestAnimationFrame(setupScrollReveal);
}

function setUpdatedNow(){
  const ist = getISTParts();
  document.getElementById('d-updated-time').textContent = `${pad2(ist.getHours())}:${pad2(ist.getMinutes())} IST`;
}

function detailTick(){
  microTickCount++;
  countdownSeconds--;
  if(countdownSeconds <= 0){
    countdownSeconds = 15*60;
    refreshDetailReadings(true);
    setUpdatedNow();
  } else if(microTickCount % 4 === 0){
    refreshDetailReadings(false); // subtle live jitter without a "new reading" timestamp
  }
  const mm = Math.floor(countdownSeconds/60), ss = countdownSeconds%60;
  const el = document.getElementById('d-next-update');
  if(el) el.textContent = `${pad2(mm)}:${pad2(ss)}`;
}

function refreshDetailReadings(bigChange){
  const city = currentCity;
  const offset = bigChange ? Math.floor(Date.now()/900000) : Math.floor(Date.now()/4000);
  const aqi = liveAqi(city, bigChange ? offset : offset*0.15);
  const cat = aqiCategory(aqi);
  const metrics = deriveMetrics(city, aqi);

  animateGauge(aqi, cat);
  document.getElementById('gauge-status').textContent = cat.label;
  document.getElementById('gauge-status').style.background = cat.hex + '33';
  document.getElementById('gauge-status').style.color = cat.hex;
  document.getElementById('gauge-glow').style.setProperty('--glow-color', cat.hex+'55');

  const pct = Math.min(100, aqi/500*100);
  document.getElementById('range-marker').style.left = pct+'%';

  document.getElementById('stat-pm25').textContent = metrics.pm25;
  document.getElementById('stat-pm10').textContent = metrics.pm10;
  document.getElementById('stat-humidity').textContent = metrics.humidity;
  document.getElementById('stat-temp').textContent = metrics.temp;
}

let gaugeCurrentValue = 0;
function animateGauge(aqi, cat){
  const circumference = 2*Math.PI*92;
  const ratio = Math.min(1, aqi/500);
  const offset = circumference * (1-ratio);
  const fill = document.getElementById('gauge-fill');
  fill.style.stroke = cat.hex;
  fill.style.strokeDashoffset = offset;

  const numEl = document.getElementById('gauge-number');
  const from = gaugeCurrentValue;
  const to = aqi;
  gaugeCurrentValue = aqi;
  if(REDUCED_MOTION){ numEl.textContent = to; return; }
  const dur = 900, start = performance.now();
  function step(t){
    const p = Math.min(1, (t-start)/dur);
    const eased = 1 - Math.pow(1-p, 3);
    numEl.textContent = Math.round(from + (to-from)*eased);
    if(p<1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

/* before/after slider */
const baRange = document.getElementById('ba-range');
const baBefore = document.getElementById('ba-before');
const baHandle = document.getElementById('ba-handle');
if(baRange){
  baRange.addEventListener('input', ()=>{
    const v = baRange.value;
    baBefore.style.clipPath = `inset(0 ${100-v}% 0 0)`;
    baHandle.style.left = v+'%';
  });
}

/* trend chart */
const METRIC_META = {
  aqi:{ unit:'', max:500 },
  pm25:{ unit:'', max:250 },
  humidity:{ unit:'%', max:100 },
};
function buildTrendChart(metric){
  const chart = document.getElementById('trend-chart');
  chart.innerHTML = '';
  const data = trendFor(currentCity);
  const meta = METRIC_META[metric];
  data.forEach((d,i)=>{
    const val = d[metric];
    const col = document.createElement('div');
    col.className = 'trend-bar-col';
    const bar = document.createElement('div');
    bar.className = 'trend-bar';
    const cat = metric==='aqi' ? aqiCategory(val) : aqiCategory(d.aqi);
    bar.style.background = cat.hex;
    const valueLabel = document.createElement('span');
    valueLabel.className = 'trend-bar-value';
    valueLabel.textContent = val + meta.unit;
    const dayLabel = document.createElement('span');
    dayLabel.className = 'trend-bar-day';
    dayLabel.textContent = d.day;
    col.appendChild(valueLabel);
    col.appendChild(bar);
    col.appendChild(dayLabel);
    chart.appendChild(col);
    const pct = Math.min(100, (val/meta.max)*100);
    requestAnimationFrame(()=>{
      setTimeout(()=>{ bar.style.height = pct+'%'; }, i*70);
    });
  });
}
document.getElementById('trend-tabs').addEventListener('click', (e)=>{
  const btn = e.target.closest('.trend-tab');
  if(!btn) return;
  document.querySelectorAll('.trend-tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  buildTrendChart(btn.dataset.metric);
});

/* tips */
function buildTips(){
  const aqi = liveAqi(currentCity);
  const cat = aqiCategory(aqi);
  const list = document.getElementById('tips-list');
  list.innerHTML = '';
  TIPS_BY_CATEGORY[cat.key].forEach(([emoji,text])=>{
    const li = document.createElement('li');
    li.className = 'tip-item';
    li.innerHTML = `<span class="tip-emoji">${emoji}</span><span>${text}</span>`;
    list.appendChild(li);
  });
}

/* forecast */
function buildForecast(day){
  const base = liveAqi(currentCity);
  const tomorrowOffset = (seededRand(currentCity.jitterSeed + 99) - 0.5) * 60;
  const aqi = day==='today' ? base : Math.max(10, Math.round(base + tomorrowOffset));
  const cat = aqiCategory(aqi);
  document.getElementById('forecast-number').textContent = aqi;
  document.getElementById('forecast-status').textContent = cat.label;
  document.querySelector('.forecast-dial').style.borderColor = cat.hex;
  const descs = {
    safe:"Clear conditions expected. A good day to be outdoors.",
    moderate:"Air is breathable but sensitive groups should stay cautious.",
    unhealthy:"Prolonged outdoor exposure isn't advised, particularly for children and older adults.",
    hazardous:"Conditions are severe. Limit outdoor exposure as much as possible.",
  };
  document.getElementById('forecast-desc').textContent = descs[cat.key];
}
document.getElementById('forecast-toggle').addEventListener('click', (e)=>{
  const btn = e.target.closest('.forecast-btn');
  if(!btn) return;
  document.querySelectorAll('.forecast-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  buildForecast(btn.dataset.day);
});

/* compare nearby */
function buildCompare(){
  const list = document.getElementById('compare-list');
  list.innerHTML = '';
  nearestCities(currentCity, 5).forEach(c=>{
    const aqi = liveAqi(c);
    const cat = aqiCategory(aqi);
    const li = document.createElement('li');
    li.className = 'compare-item';
    li.innerHTML = `
      <div class="compare-left">
        <span class="compare-dot" style="background:${cat.hex}"></span>
        <span>${c.name}</span>
      </div>
      <span class="compare-aqi" style="color:${cat.hex}">${aqi} · ${cat.label}</span>
    `;
    li.style.cursor = 'pointer';
    li.addEventListener('click', ()=> navigate('city:'+c.id));
    list.appendChild(li);
  });
}
const compareToggle = document.getElementById('compare-toggle');
const compareBody = document.getElementById('compare-body');
compareToggle.addEventListener('click', ()=>{
  const open = compareBody.classList.toggle('open');
  compareToggle.setAttribute('aria-expanded', open);
});

/* community pulse — simulated live percentages stored per-city in localStorage */
function buildPulse(){
  const grid = document.getElementById('pulse-grid');
  grid.innerHTML = '';
  const storeKey = 'invisair-pulse-' + currentCity.id;
  let counts = JSON.parse(localStorage.getItem(storeKey) || 'null');
  if(!counts){
    counts = PULSE_OPTIONS.map((_,i)=> 10 + Math.round(seededRand(currentCity.jitterSeed+i)*40));
    localStorage.setItem(storeKey, JSON.stringify(counts));
  }
  function total(){ return counts.reduce((a,b)=>a+b,0); }
  function render(){
    grid.innerHTML = '';
    const t = total();
    PULSE_OPTIONS.forEach((opt,i)=>{
      const pct = Math.round((counts[i]/t)*100);
      const chip = document.createElement('button');
      chip.className = 'pulse-chip';
      chip.innerHTML = `<span class="pulse-emoji">${opt.emoji}</span><span class="pulse-pct">${pct}%</span><span class="pulse-name">${opt.name}</span>`;
      chip.addEventListener('click', ()=>{
        counts[i]++;
        localStorage.setItem(storeKey, JSON.stringify(counts));
        render();
        chip.classList.add('picked');
      });
      grid.appendChild(chip);
    });
  }
  render();
}

/* notify toggle */
function resetNotify(){
  const toggle = document.getElementById('notify-toggle');
  toggle.setAttribute('aria-checked','false');
}
document.getElementById('notify-toggle').addEventListener('click', function(){
  const on = this.getAttribute('aria-checked') === 'true';
  this.setAttribute('aria-checked', String(!on));
  if(!on && 'Notification' in window && Notification.permission === 'default'){
    Notification.requestPermission();
  }
});

/* scroll reveal with stagger */
function setupScrollReveal(){
  const scroller = document.getElementById('detail-scroll');
  const sections = document.querySelectorAll('.reveal');
  if(REDUCED_MOTION){
    sections.forEach(s=>s.classList.add('in-view'));
    return;
  }
  const io = new IntersectionObserver((entries)=>{
    entries.forEach((entry, i)=>{
      if(entry.isIntersecting){
        setTimeout(()=> entry.target.classList.add('in-view'), i*90);
        io.unobserve(entry.target);
      }
    });
  }, { root: scroller, threshold:0.15 });
  sections.forEach(s=> io.observe(s));
}

/* ----------------------------------------------------------------
   Init
---------------------------------------------------------------- */
handleRoute();

})();