// Standings app grouped as Conference → Division with rotation + logos + manual pager
const leagueEl = document.getElementById('league');
const seasonEl = document.getElementById('season');
const autoEl = document.getElementById('autorefresh');
const gridEl = document.getElementById('grid');
const statusEl = document.getElementById('status');
const viewEl = document.getElementById('viewMode');
const errorEl = document.getElementById('error');

function currentYear(){ return new Date().getFullYear(); }
function fillSeasons(){
  const y=currentYear();
  const years=[];
  for(let i=y+1;i>=y-4;i--) years.push(i);
  seasonEl.innerHTML = years.map(yr=>`<option value="${yr}" ${yr===y?'selected':''}>${yr}</option>`).join('');
}
fillSeasons();

const ESPN_BASE = "https://site.api.espn.com/apis/v2/sports";

// Static division maps to guarantee correct bucketing (fallback when API path/metadata is inconsistent)
const DIVISION_MAP = {
  nba: {
    'Eastern Conference': {
      'Atlantic': ['BOS','BKN','NYK','PHI','TOR'],
      'Central': ['CHI','CLE','DET','IND','MIL'],
      'Southeast': ['ATL','CHA','MIA','ORL','WAS']
    },
    'Western Conference': {
      'Northwest': ['DEN','MIN','OKC','POR','UTA'],
      'Pacific': ['GSW','LAC','LAL','PHX','SAC'],
      'Southwest': ['DAL','HOU','MEM','NOP','SAS']
    }
  },
  nfl: {
    'AFC': {
      'East': ['BUF','MIA','NE','NYJ'],
      'North': ['BAL','CIN','CLE','PIT'],
      'South': ['HOU','IND','JAX','TEN'],
      'West': ['DEN','KC','LAC','LV']
    },
    'NFC': {
      'East': ['DAL','NYG','PHI','WAS'],
      'North': ['CHI','DET','GB','MIN'],
      'South': ['ATL','CAR','NO','TB'],
      'West': ['ARI','LAR','SF','SEA']
    }
  },
  mlb: {
    'American League': {
      'East': ['BAL','BOS','NYY','TB','TOR'],
      'Central': ['CWS','CLE','DET','KC','MIN'],
      'West': ['HOU','LAA','OAK','SEA','TEX']
    },
    'National League': {
      'East': ['ATL','MIA','NYM','PHI','WSH'],
      'Central': ['CHC','CIN','MIL','PIT','STL'],
      'West': ['ARI','COL','LAD','SD','SF']
    }
  }
};

const ALT_ABBR_BY_LEAGUE = {
  mlb: {
    'WSN':'WSH', 'WAS':'WSH',  // normalize any WAS/WSN to WSH (Nationals)
    'SDP':'SD','SFG':'SF','KCR':'KC','TBR':'TB','CHW':'CWS',
    'AZ':'ARI','ARZ':'ARI'
  },
  nba: {
    'WSH':'WAS',               // Wizards
    'NO':'NOP',                // Pelicans
    'GS':'GSW','NY':'NYK','LA':'LAL','SA':'SAS'
  },
  nfl: {
    'WSH':'WAS'                // Commanders
  }
};

function abbrFor(entry, league){
  let a = (entry.team && entry.team.abbreviation) ? entry.team.abbreviation.toUpperCase().replace(/\./g,'') : '';
  if(!a){
    const name = (entry.team?.shortDisplayName || entry.team?.displayName || '').toLowerCase();
    const hints = {
      // MLB
      'athletics':'OAK','a\'s':'OAK','oakland':'OAK','nationals':'WSH',
      // NBA
      'wizards':'WAS','pelicans':'NOP','jazz':'UTA',
      // NFL
      'commanders':'WAS'
    };
    for(const k of Object.keys(hints)){ if(name.includes(k)) { a = hints[k]; break; } }
  }
  const leagueMap = ALT_ABBR_BY_LEAGUE[league] || {};
  return leagueMap[a] || a;
}

const NAME_TO_ABBR = {
  'nationals':'WSH',
  // MLB
  'athletics':'OAK','a\'s':'OAK','oakland':'OAK',
  'rays':'TB','devil rays':'TB',
  'diamondbacks':'ARI','d-backs':'ARI',
  'cardinals':'STL','st. louis':'STL',
  'white sox':'CWS','guardians':'CLE',
  'dodgers':'LAD','giants':'SF','padres':'SD','rockies':'COL','mariners':'SEA','angels':'LAA','rangers':'TEX','astros':'HOU',
  // NBA
  'wizards':'WAS','pelicans':'NOP','jazz':'UTA',
  // NFL
  'commanders':'WAS'
};

function findBucketByMap(league, abbr, entry){
  const L = DIVISION_MAP[league];
  if(!L) return null;
  // first pass: direct abbr
  for(const conf of Object.keys(L)){
    for(const div of Object.keys(L[conf])){
      if(L[conf][div].includes(abbr)) return {conference: conf, division: div};
    }
  }
  // second pass: name-based alias (handles "Athletics" edge case)
  const name = (entry?.team?.shortDisplayName || entry?.team?.displayName || '').toLowerCase();
  for(const key of Object.keys(NAME_TO_ABBR)){
    if(name.includes(key)){
      const ab2 = NAME_TO_ABBR[key];
      for(const conf of Object.keys(L)){
        for(const div of Object.keys(L[conf])){
          if(L[conf][div].includes(ab2)) return {conference: conf, division: div};
        }
      }
    }
  }
  return null;
}


const ENDPOINTS = {
  mlb: `${ESPN_BASE}/baseball/mlb/standings`,
  nfl: `${ESPN_BASE}/football/nfl/standings`,
  nba: `${ESPN_BASE}/basketball/nba/standings`,
};

function urlFor(league, season){
  const base = ENDPOINTS[league];
  const p = new URL(base);
  if(season) p.searchParams.set('season', season);
  p.searchParams.set('region','us');
  return p.toString();
}

async function fetchStandings(league, season){
  const u = urlFor(league, season);
  const res = await fetch(u, {cache:'no-store'});
  if(!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function collectNodes(node, path=[], out=[]){
  if(!node || typeof node!=='object') return out;
  const name = node.name || node.abbreviation || node.abbrev;
  const path2 = name ? [...path, String(name)] : path;
  if(node.standings && Array.isArray(node.standings.entries)){
    out.push({ path: path2, node });
  }
  const kids = node.children || node.groups || node.childrenGroups || node.nodes || node.items;
  if(Array.isArray(kids)) kids.forEach(k=>collectNodes(k, path2, out));
  return out;
}


function normalizeConfDiv(conf, div, league){
  if(!conf) conf = 'Other';
  if(!div) div = 'Division';
  if(league==='mlb'){
    if(/american/i.test(conf)) conf='American League';
    else if(/national/i.test(conf)) conf='National League';
    if(/east/i.test(div)) div='East';
    else if(/central/i.test(div)) div='Central';
    else if(/west/i.test(div)) div='West';
  }else if(league==='nfl'){
    if(/^afc$/i.test(conf) || /american football/i.test(conf)) conf='AFC';
    else if(/^nfc$/i.test(conf) || /national football/i.test(conf)) conf='NFC';
    if(/east/i.test(div)) div='East';
    else if(/north/i.test(div)) div='North';
    else if(/south/i.test(div)) div='South';
    else if(/west/i.test(div)) div='West';
  }else if(league==='nba'){
    if(/eastern/i.test(conf)) conf='Eastern Conference';
    else if(/western/i.test(conf)) conf='Western Conference';
    if(/atlantic/i.test(div)) div='Atlantic';
    else if(/central/i.test(div)) div='Central';
    else if(/southeast/i.test(div)) div='Southeast';
    else if(/northwest/i.test(div)) div='Northwest';
    else if(/pacific/i.test(div)) div='Pacific';
    else if(/southwest/i.test(div)) div='Southwest';
  }
  return {conference: conf, division: div};
}

// Get conference/division from entry metadata (preferred)
function getConfDivFromEntry(entry, league){
  try{
    const groups = entry.team?.groups || entry.team?.group || [];
    const arr = Array.isArray(groups) ? groups : [groups];
    // Find deepest node (division) that has a parent (conference)
    for(const g of arr){
      const divName = g?.name || g?.shortName || g?.abbreviation;
      const confName = g?.parent?.name || g?.parent?.shortName || g?.parent?.abbreviation;
      if(divName && confName){
        return normalizeConfDiv(confName, divName, league);
      }
      // Sometimes the 'g' is conference and its children array contains divisions
      if(g?.children?.length){
        for(const c of g.children){
          const d = c?.name || c?.shortName || c?.abbreviation;
          if(d){
            const conf = g?.name || g?.shortName || g?.abbreviation;
            return normalizeConfDiv(conf, d, league);
          }
        }
      }
    }
  }catch{}
  return null;
}

function inferBuckets(path, league){
  const s = path.join(' / ');
  let conf='Other', div='Division';
  if(league==='mlb'){
    conf = /American/i.test(s) ? 'American League' : (/National/i.test(s) ? 'National League' : 'Other');
    div = /East/i.test(s) ? 'East' : (/Central/i.test(s) ? 'Central' : (/West/i.test(s) ? 'West' : 'Division'));
  }else if(league==='nfl'){
    conf = /AFC/i.test(s) ? 'AFC' : (/NFC/i.test(s) ? 'NFC' : 'Other');
    div = /East/i.test(s) ? 'East' : (/North/i.test(s) ? 'North' : (/South/i.test(s) ? 'South' : (/West/i.test(s) ? 'West' : 'Division')));
  }else if(league==='nba'){
    conf = /Eastern/i.test(s) ? 'Eastern Conference' : (/Western/i.test(s) ? 'Western Conference' : 'Other');
    div = /Atlantic/i.test(s) ? 'Atlantic'
        : /Central/i.test(s) ? 'Central'
        : /Southeast/i.test(s) ? 'Southeast'
        : /Northwest/i.test(s) ? 'Northwest'
        : /Pacific/i.test(s) ? 'Pacific'
        : /Southwest/i.test(s) ? 'Southwest'
        : 'Division';
  }
  return {conference: conf, division: div};
}

function getStat(entry, type, fallback=''){
  const list = entry.stats || entry.team?.record?.items || [];
  const it = (list || []).find(s=> s && (s.type===type || s.name===type || s.abbreviation===type));
  if(!it) return fallback;
  return it.value ?? it.displayValue ?? fallback;
}
function getPct(entry){
  const v = getStat(entry,'winPercent','');
  if(v!=='' && v!=null) return Number(v);
  const pct = getStat(entry,'pct','');
  if(pct!=='') return Number(pct);
  const w = Number(getStat(entry,'wins',0));
  const l = Number(getStat(entry,'losses',0));
  const t = w+l;
  return t>0? (w/t): 0;
}
function computeGB(rows){
  if(!rows.length) return rows;
  const leader = [...rows].sort((a,b)=> (b.pct - a.pct) || (b.wins - a.wins) || (a.losses - b.losses))[0];
  for(const r of rows){
    const diff = ((leader.wins - r.wins) + (r.losses - leader.losses)) / 2;
    r.gb = diff.toFixed(1).replace(/\.0$/,'');
  }
  return rows;
}
function fmtPct(p){ return p ? p.toFixed(3).replace(/^0/,'') : '.000'; }

// ---- Apple Sports–style card helpers ----
function logoFor(team){
  const logos = team.logos || [];
  // Prefer the "dark" variant (made for dark backgrounds), like Apple Sports
  const dark = logos.find(l => Array.isArray(l.rel) && l.rel.includes('dark'));
  return (dark || logos[0])?.href || team.logo || '';
}
function shortName(team){
  return team.shortDisplayName || team.name || team.displayName || team.abbreviation;
}
function rowFromEntry(e){
  const team = e.team || e;
  const w = Number(getStat(e,'wins',0));
  const l = Number(getStat(e,'losses',0));
  const t = Number(getStat(e,'ties',0)) || 0;
  return {name: shortName(team), w, l, t, wins:w, losses:l, ties:t, pct:getPct(e), logo:logoFor(team)};
}
function columnsFor(league, view){
  if(league==='nfl') return ['W','L','T','PCT'];
  return ['W','L','PCT', view==='wildcard' ? 'WCGB' : 'GB'];
}
function cellValue(r, col){
  switch(col){
    case 'W': return r.wins;
    case 'L': return r.losses;
    case 'T': return r.ties;
    case 'PCT': return fmtPct(r.pct);
    case 'GB': return r.gb==='0' ? '—' : r.gb;
    case 'WCGB': return r.wcgb==='0' ? '—' : r.wcgb;
  }
  return '';
}
function cardHtml({conf, label, rows, league, view, cutoff=-1}){
  const cols = columnsFor(league, view);
  const head = `<tr><th class="rank"></th><th class="team">Team</th>${cols.map(c=>`<th class="num">${c}</th>`).join('')}</tr>`;
  const body = rows.map((r,i)=>`
    <tr class="${i===cutoff?'cutoff':''}">
      <td class="rank">${i+1}</td>
      <td class="team"><div class="team-cell">
        <span class="logo">${r.logo? `<img alt="" src="${r.logo}" loading="lazy">` : ''}</span>
        <span>${r.name}</span>
      </div></td>
      ${cols.map(c=>`<td class="num">${cellValue(r,c)}</td>`).join('')}
    </tr>`).join('');
  return `<article class="card" data-conf="${conf}" role="region" aria-label="${conf} ${label}">
    <h3>${conf} <span class="dot">•</span> ${label}</h3>
    <table class="table">
      <thead>${head}</thead>
      <tbody>${body}</tbody>
    </table>
  </article>`;
}

function buildTableCard(conf, div, entries, league){
  const rows = entries.map(rowFromEntry)
    .sort((a,b)=> (b.pct - a.pct) || (b.wins - a.wins) || (a.losses - b.losses));
  computeGB(rows);
  return cardHtml({conf, label:div, rows, league, view:'divisions'});
}




function bucketEntriesByConfDiv(data, league){
  const nodes = collectNodes(data);
  const confMap = new Map();
  function add(conf, div, entry){
    if(!confMap.has(conf)) confMap.set(conf, new Map());
    const divMap = confMap.get(conf);
    if(!divMap.has(div)) divMap.set(div, []);
    divMap.get(div).push(entry);
  }
  for(const {path, node} of nodes){
    for(const e of node.standings.entries){
      const meta = findBucketByMap(league, abbrFor(e, league), e) || getConfDivFromEntry(e, league) || inferBuckets(path, league);
      add(meta.conference, meta.division, e);
    }
  }
  return confMap;
}

function groupAndRender(data, league){
  const nodes = collectNodes(data);
  const confMap = new Map();

  function addRow(conf, div, standingsEntries){
    if(!confMap.has(conf)) confMap.set(conf, new Map());
    const divMap = confMap.get(conf);
    if(!divMap.has(div)) divMap.set(div, []);
    divMap.get(div).push(standingsEntries);
  }

  // Prefer per-entry grouping using team.groups; fallback to path inference
  if(nodes.length){
    // Build a flat list of entries and bucket each one
    for(const {path, node} of nodes){
      for(const e of node.standings.entries){
        const byMap = findBucketByMap(league, abbrFor(e, league), e);
        const meta = byMap || getConfDivFromEntry(e, league) || inferBuckets(path, league);
        addRow(meta.conference, meta.division, {entries:[e]});
      }
    }
  }

  // Render
  let html = '';
  [...confMap.keys()].sort().forEach(conf=>{
    html += `<div class="section"><h2>${conf}</h2></div>`;
    const divs = [...confMap.get(conf).keys()].sort((a,b)=>{
      const orderMLB = {'East':1,'Central':2,'West':3};
      const orderNFL = {'East':1,'North':2,'South':3,'West':4};
      const orderNBAE = {'Atlantic':1,'Central':2,'Southeast':3};
      const orderNBAW = {'Northwest':1,'Pacific':2,'Southwest':3};
      let order = {};
      if(league==='mlb') order = orderMLB;
      else if(league==='nfl') order = orderNFL;
      else if(league==='nba' && conf==='Eastern Conference') order = orderNBAE;
      else if(league==='nba' && conf==='Western Conference') order = orderNBAW;
      const ia = (order[a] ?? 99), ib = (order[b] ?? 99);
      return ia-ib || a.localeCompare(b);
    });
    divs.forEach(d=>{
      // merge entries under same division
      const merged = [].concat(...confMap.get(conf).get(d).map(x=>x.entries));
      html += buildTableCard(conf, d, merged, league);
    });
  });

  gridEl.innerHTML = html;
}


// Manual vs Auto rotation
const manualToggle = document.getElementById('manualToggle');
const pager = document.getElementById('pager');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const rotateSecsEl = document.getElementById('rotateSecs');

// Rotation speed: remembered in this browser between visits
try{ const saved = localStorage.getItem('rotateSecs'); if(saved && [...rotateSecsEl.options].some(o=>o.value===saved)) rotateSecsEl.value = saved; }catch{}
function rotateMs(){ return (Number(rotateSecsEl.value)||15) * 1000; }

// Slide, like swiping in Apple Sports: a copy of the current divisions glides
// out to the left while the next ones glide in from the right, at the same time.
const SLIDE_MS = 1100;   // matches .slide-in / .slide-out in styles.css
let switching = false;
function goToPage(next){
  if(switching || !getCards().length) return;
  switching = true;
  const ghost = gridEl.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.setAttribute('aria-hidden','true');
  ghost.classList.remove('slide-in');
  ghost.classList.add('ghost','slide-out');
  gridEl.after(ghost);
  showOnly(next);
  gridEl.classList.remove('slide-in'); void gridEl.offsetWidth; gridEl.classList.add('slide-in');
  setTimeout(()=>{ ghost.remove(); switching = false; }, SLIDE_MS);
}
let rotateTimer = null;
let currentIdx = 0;

function getCards(){ return Array.from(gridEl.querySelectorAll('.card')); }

// ---- Pages: which cards are on screen together, scaled to fill the screen ----
// Landscape: one card per page. Portrait: as many divisions of the same
// conference as fit (NFL: 2, MLB/NBA: 3) without shrinking the text.
const CARD_GAP = 28;      // px between stacked cards (before scaling)
const SCREEN_FILL = 0.95; // use 95% of the screen
const MIN_PORTRAIT_SCALE = 1.0;
const BASE_ROW_H = 82;   // matches .table td height in styles.css
let pages = [];

function isPortrait(){ return window.innerHeight > window.innerWidth; }

function buildPages(){
  const cards = getCards();
  // Group consecutive cards by conference
  const groups = [];
  for(const c of cards){
    const last = groups[groups.length-1];
    if(last && last.conf === c.dataset.conf) last.cards.push(c);
    else groups.push({conf: c.dataset.conf, cards: [c]});
  }
  let perPage = 1;
  if(isPortrait() && cards.length){
    // Measure the cards at natural size
    gridEl.style.zoom = 1;
    gridEl.style.removeProperty('--row-h');
    document.body.classList.remove('rotating');
    const tallest = Math.max(...cards.map(c=>c.offsetHeight));
    const width = cards[0].offsetWidth;
    const smallest = Math.min(...groups.map(g=>g.cards.length));
    for(let n = smallest; n >= 1; n--){
      if(smallest % n) continue; // keep pages within one conference
      const total = n*tallest + (n-1)*CARD_GAP;
      const scale = Math.min(window.innerWidth*SCREEN_FILL/width, window.innerHeight*SCREEN_FILL/total);
      if(scale >= MIN_PORTRAIT_SCALE || n === 1){ perPage = n; break; }
    }
  }
  pages = [];
  for(const g of groups){
    for(let i=0; i<g.cards.length; i+=perPage) pages.push(g.cards.slice(i, i+perPage));
  }
}

function fitToScreen(){
  const shown = getCards().filter(c=>c.classList.contains('active'));
  if(!shown.length) return;
  gridEl.style.zoom = 1;
  gridEl.style.removeProperty('--row-h');
  const width = Math.max(...shown.map(c=>c.offsetWidth));
  const total = shown.reduce((h,c)=>h+c.offsetHeight, 0) + (shown.length-1)*CARD_GAP;
  const scale = Math.min(window.innerWidth*SCREEN_FILL/width, window.innerHeight*SCREEN_FILL/total);
  // If width is the limit (portrait), spread the spare height across the rows
  const spare = window.innerHeight*SCREEN_FILL/scale - total;
  const rows = shown.reduce((n,c)=>n + c.querySelectorAll('tbody tr').length, 0);
  const extra = rows ? Math.max(0, Math.min(40, spare/rows)) : 0;
  gridEl.style.setProperty('--row-h', (BASE_ROW_H + extra) + 'px');
  gridEl.style.zoom = scale;
  gridEl.style.height = (window.innerHeight/scale) + 'px';
}

function showOnly(idx){
  if(!pages.length) buildPages();
  if(!pages.length) return;
  const i = ((idx % pages.length) + pages.length) % pages.length;
  getCards().forEach(c=>c.classList.remove('active'));
  document.body.classList.add('rotating');
  pages[i].forEach(c=>c.classList.add('active'));
  currentIdx = i;
  fitToScreen();
}

let resizeTimer = null;
window.addEventListener('resize', ()=>{
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(()=>{ buildPages(); showOnly(currentIdx); }, 200);
});
function startAuto(keepPlace=false){
  const cards = getCards();
  if(cards.length===0) return;
  document.body.classList.add('rotating');
  showOnly(keepPlace ? currentIdx : 0);
  if(rotateTimer) clearInterval(rotateTimer);
  rotateTimer = setInterval(()=> goToPage(currentIdx+1), rotateMs());
}
function stopAuto(){ if(rotateTimer) clearInterval(rotateTimer); }

manualToggle.addEventListener('change', ()=>{
  if(manualToggle.checked){
    pager.classList.remove('hidden');
    stopAuto();
    showOnly(0);
  }else{
    pager.classList.add('hidden');
    startAuto();
  }
});
prevBtn.addEventListener('click', ()=> goToPage(currentIdx-1));
nextBtn.addEventListener('click', ()=> goToPage(currentIdx+1));
rotateSecsEl.addEventListener('change', ()=>{
  try{ localStorage.setItem('rotateSecs', rotateSecsEl.value); }catch{}
  if(!manualToggle.checked) startAuto(true);
});

setInterval(()=>{ if(autoEl.checked) render(true); }, 60*1000);

async function render(keepPlace=false){
  errorEl.classList.add('hidden'); errorEl.textContent='';
  statusEl.textContent = 'Loading...';
  try{
    const data = await fetchStandings(leagueEl.value, seasonEl.value);
    if(viewEl.value==='wildcard') renderWildcard(data, leagueEl.value);
    else groupAndRender(data, leagueEl.value);
    buildPages();
    statusEl.textContent = `Updated ${new Date().toLocaleString()}`;
    if(manualToggle.checked){ pager.classList.remove('hidden'); stopAuto(); showOnly(keepPlace ? currentIdx : 0); }
    else { pager.classList.add('hidden'); startAuto(keepPlace); }
  }catch(err){
    statusEl.textContent = 'Failed to load.';
    errorEl.textContent = String(err && err.message || err);
    errorEl.classList.remove('hidden');
  }
}

leagueEl.addEventListener('change', ()=>render());
seasonEl.addEventListener('change', ()=>render());
viewEl.addEventListener('change', ()=>render());
autoEl.addEventListener('change', ()=>{ if(autoEl.checked && !manualToggle.checked) render(); });

document.getElementById('fullscreenBtn').addEventListener('click', ()=>{
  if(!document.fullscreenElement) document.documentElement.requestFullscreen().catch(()=>{});
  else document.exitFullscreen().catch(()=>{});
});


// ---- Wild Card rendering ----
function buildWildcardCard(title, entries, league, slots){
  const rows = entries.map(e=> ({...rowFromEntry(e), abbr: abbrFor(e, league), entry: e}));

  const byDiv = new Map();
  for(const r of rows){
    const meta = findBucketByMap(league, r.abbr, r.entry) || {division:'Division'};
    if(!byDiv.has(meta.division)) byDiv.set(meta.division, []);
    byDiv.get(meta.division).push(r);
  }
  const winners = new Set();
  for(const [div, arr] of byDiv){
    arr.sort((a,b)=> (b.pct-a.pct) || (b.wins-a.wins) || (a.losses-b.losses));
    if(arr[0]) winners.add(arr[0].abbr);
  }

  const wcPool = rows.filter(r=> !winners.has(r.abbr))
                     .sort((a,b)=> (b.pct-a.pct) || (b.wins-a.wins) || (a.losses-b.losses));

  const pivot = wcPool[Math.min(slots-1, wcPool.length-1)];
  for(const r of wcPool){
    const diff = pivot ? ((pivot.wins - r.wins) + (r.losses - pivot.losses))/2 : 0;
    r.wcgb = diff.toFixed(1).replace(/\.0$/,'');
  }

  // A divider line under the last playoff spot, like Apple Sports
  return cardHtml({conf:title, label:'Wild Card', rows:wcPool, league, view:'wildcard', cutoff:slots});
}

function renderWildcard(data, league){
  const confMap = bucketEntriesByConfDiv(data, league);
  let html = '';
  if(league==='nba'){
    html = `<article class="card">
      <h3>NBA <span class="dot">•</span> Wild Card</h3>
      <div class="meta" style="padding:12px 14px 20px;font-size:20px;text-align:center">The NBA doesn’t use a Wild Card format.</div>
    </article>`;
  }else{
    const slots = (league==='mlb'||league==='nfl') ? 3 : 0;
    for(const conf of [...confMap.keys()].sort()){
      const entries = [].concat(...[...confMap.get(conf).values()].map(arr=>arr));
      html += buildWildcardCard(conf, entries, league, slots);
    }
  }
  gridEl.innerHTML = html;
}
// ---- End Wild Card ----

// Auto-hide header after idle
(function(){
  let t=null; const top = document.querySelector('.topbar'); const bot = document.querySelector('.bottombar');
  const show=()=>{ top.classList.remove('hide'); bot.classList.remove('hide'); };
  const hide=()=>{ top.classList.add('hide'); bot.classList.add('hide'); };
  const reset=()=>{ show(); if(t)clearTimeout(t); t=setTimeout(hide, 5000); };
  ['mousemove','keydown','click','touchstart'].forEach(ev=> window.addEventListener(ev, reset, {passive:true}));
  reset();
})();

// Kick off
render();
