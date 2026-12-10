const SUPABASE_URL = 'https://zzjmjmkzhkhfipcvuqdu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Dd6hfZyRwJTWOH9_NDu7lw_Rso59uPN';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const SUBJECTS = [
  '국어', '영어', '수학', '과학', '역사',
  '기술·가정', '음악', '미술', '체육', '도덕'
];

const CALC_SUBJECTS = ['국어', '영어', '수학', '과학'];
const MID_RATIO = 30;
const FINAL_RATIO = 30;
const PA_TOTAL = 40;

const GRADES = [
  { min: 90, label: 'A', point: 5 },
  { min: 80, label: 'B', point: 4 },
  { min: 70, label: 'C', point: 3 },
  { min: 60, label: 'D', point: 2 },
  { min: 0, label: 'E', point: 1 }
];

const $ = id => document.getElementById(id);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let state = { user: null, profile: null, records: [] };
let currentSubject = null;
let pending = [];

/* ===== 유틸 ===== */

function gradeOf(score) { return GRADES.find(g => score >= g.min); }

function average(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function round1(v) { return Math.round((v + 1e-9) * 10) / 10; }

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2300);
}

function formatDate(value) { return value ? String(value).replace(/-/g, '. ') : ''; }

function numOrNull(v) { return v === null || v === undefined ? null : Number(v); }

function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

function buzz() {
  if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
}

function countUp(el, to, decimals = 1, duration = 900) {
  cancelAnimationFrame(el._raf);
  if (reduceMotion) { el.textContent = to.toFixed(decimals); return; }

  const start = performance.now();
  const tick = now => {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 4);
    el.textContent = (to * eased).toFixed(decimals);
    if (t < 1) el._raf = requestAnimationFrame(tick);
  };
  el._raf = requestAnimationFrame(tick);
}

function confetti(anchor) {
  if (reduceMotion) return;

  const rect = anchor.getBoundingClientRect();
  const box = document.createElement('div');
  box.className = 'confetti';
  box.style.left = rect.left + rect.width / 2 + 'px';
  box.style.top = rect.top + rect.height / 2 + 'px';

  const colors = ['#D4FF00', '#ffffff', '#B0B0B0', '#9bbd00'];

  for (let i = 0; i < 30; i++) {
    const s = document.createElement('span');
    const angle = Math.random() * Math.PI * 2;
    const dist = 70 + Math.random() * 110;
    s.style.background = colors[i % colors.length];
    s.style.setProperty('--x', Math.cos(angle) * dist + 'px');
    s.style.setProperty('--y', Math.sin(angle) * dist - 30 + 'px');
    s.style.setProperty('--r', Math.random() * 720 - 360 + 'deg');
    s.style.animationDelay = Math.random() * 80 + 'ms';
    box.appendChild(s);
  }

  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1500);
}

async function withBusy(btn, task) {
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    await task();
  } catch (e) {
    console.error(e);
    toast('문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
  } finally {
    btn.disabled = false;
  }
}

/* ===== 바텀시트 ===== */

let sheetResolve = null;

function askSheet({ title, desc = '', input = null, placeholder = '', confirmText = '확인', cancelText = '취소', danger = false }) {
  return new Promise(resolve => {
    sheetResolve = resolve;

    $('sheetTitle').textContent = title;
    $('sheetDesc').textContent = desc;
    $('sheetDesc').hidden = !desc;

    const inp = $('sheetInput');
    inp.hidden = input === null;
    inp.value = input ?? '';
    inp.placeholder = placeholder;

    $('sheetError').hidden = true;
    $('sheetOk').textContent = confirmText;
    $('sheetCancel').textContent = cancelText;
    $('sheetOk').classList.toggle('danger', danger);

    const el = $('sheet');
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('open');

    if (input !== null) setTimeout(() => { inp.focus(); inp.select(); }, 300);
  });
}

function closeSheet(result) {
  const el = $('sheet');
  el.classList.remove('open');
  setTimeout(() => { el.hidden = true; }, 350);

  if (sheetResolve) {
    sheetResolve(result);
    sheetResolve = null;
  }
}

$('sheetCancel').addEventListener('click', () => closeSheet(null));
$('sheetBackdrop').addEventListener('click', () => closeSheet(null));

function confirmSheet() {
  const inp = $('sheetInput');

  if (!inp.hidden) {
    const v = inp.value.trim();
    if (!v) {
      $('sheetError').textContent = '이름을 입력해 주세요';
      $('sheetError').hidden = false;
      shake(inp);
      buzz();
      return;
    }
    closeSheet(v);
    return;
  }

  closeSheet(true);
}

$('sheetOk').addEventListener('click', confirmSheet);

$('sheetInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); confirmSheet(); }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(null);
});

/* ===== 서버 데이터 ===== */

function mapProfile(row) {
  return {
    schoolName: row.school_name,
    grade: String(row.grade),
    classNumber: row.class_number,
    name: row.name,
    shareRanking: row.share_ranking
  };
}

function mapRecord(row) {
  return {
    id: row.id,
    title: row.title,
    date: formatDate(row.exam_date),
    subjects: (row.exam_scores || [])
      .map(s => ({
        name: s.subject,
        score: Number(s.score),
        grade: s.grade,
        point: s.point,
        midterm: numOrNull(s.midterm),
        finalExam: numOrNull(s.final_exam),
        pa1Score: numOrNull(s.pa1_score),
        pa1Ratio: numOrNull(s.pa1_ratio),
        pa2Score: numOrNull(s.pa2_score),
        pa2Ratio: numOrNull(s.pa2_ratio)
      }))
      .sort((a, b) => SUBJECTS.indexOf(a.name) - SUBJECTS.indexOf(b.name))
  };
}

async function loadProfile() {
  const { data, error } = await db
    .from('profiles')
    .select('*')
    .eq('id', state.user.id)
    .maybeSingle();

  if (error) throw error;
  state.profile = data ? mapProfile(data) : null;
}

async function loadRecords() {
  const { data, error } = await db
    .from('exam_records')
    .select(`
      id, title, exam_date, created_at,
      exam_scores(subject, score, grade, point, midterm, final_exam,
                  pa1_score, pa1_ratio, pa2_score, pa2_ratio)
    `)
    .order('created_at', { ascending: true });

  if (error) throw error;
  state.records = (data || []).map(mapRecord);
}

async function saveProfile({ schoolName, grade, classNumber, name, shareRanking, termsAgreedAt }) {
  const row = {
    id: state.user.id,
    school_name: schoolName,
    grade: Number(grade),
    class_number: classNumber,
    name,
    share_ranking: shareRanking
  };

  if (termsAgreedAt) row.terms_agreed_at = termsAgreedAt;

  const { data, error } = await db
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select()
    .single();

  if (error) throw error;
  state.profile = mapProfile(data);
}

/* ===== 시작 ===== */

function showLoading(on) { $('loading').hidden = !on; }

async function boot() {
  showLoading(true);
  $('errorPage').hidden = true;

  try {
    let { data: { session } } = await db.auth.getSession();

    if (!session) {
      const { data, error } = await db.auth.signInAnonymously();
      if (error) throw error;
      session = data.session;
    }

    state.user = session.user;

    await Promise.all([loadProfile(), loadRecords()]);

    showLoading(false);

    if (state.profile) showDashboard();
    else showWelcome();
  } catch (e) {
    console.error(e);
    showLoading(false);
    $('welcomePage').hidden = true;
    $('dashboardPage').hidden = true;
    $('subPage').hidden = true;
    $('bottomNav').hidden = true;
    $('errorPage').hidden = false;
  }
}

$('retryBtn').addEventListener('click', boot);

function showWelcome() {
  stopTypewriter();
  $('welcomePage').hidden = false;
  $('dashboardPage').hidden = true;
  $('subPage').hidden = true;
  $('bottomNav').hidden = true;
  resetOnboarding();
}

function showDashboard() {
  $('welcomePage').hidden = true;
  $('dashboardPage').hidden = false;
  $('subPage').hidden = true;
  $('bottomNav').hidden = false;

  updateDashboard();
  updateInstallBox();
  setActiveNav('dashboard');
  startTypewriter();
  window.scrollTo(0, 0);
}

/* ===== 온보딩 ===== */

const OB_LAST = 4;
const ob = { step: 0, grade: '2', terms: { service: false, privacy: false, ranking: false } };

function setTerm(key, on) {
  ob.terms[key] = on;
  const t = document.querySelector(`.term[data-term="${key}"]`);
  t.classList.toggle('on', on);
  t.querySelector('.term-row').setAttribute('aria-checked', String(on));
}

function afterTermChange() {
  const all = Object.values(ob.terms).every(Boolean);
  $('agreeAll').classList.toggle('on', all);
  $('agreeAll').setAttribute('aria-checked', String(all));

  if (ob.terms.service && ob.terms.privacy) {
    $('terms').classList.remove('error');
    $('termError').hidden = true;
  }
}

function showTermError() {
  $('terms').classList.add('error');
  $('termError').hidden = false;
  shake($('terms'));
  buzz();
}

$('terms').addEventListener('click', e => {
  if (e.target.closest('#agreeAll')) {
    const next = !Object.values(ob.terms).every(Boolean);
    Object.keys(ob.terms).forEach(k => setTerm(k, next));
    afterTermChange();
    return;
  }

  const more = e.target.closest('.term-more');
  if (more) {
    const term = more.closest('.term');
    const body = term.querySelector('.term-body');
    const open = body.hidden;
    body.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    term.classList.toggle('open', open);
    return;
  }

  const row = e.target.closest('.term-row');
  if (row) {
    const key = row.closest('.term').dataset.term;
    setTerm(key, !ob.terms[key]);
    afterTermChange();
  }
});

function renderGradeChoices() {
  document.querySelectorAll('#gradeChoices .choice').forEach(btn => {
    btn.classList.toggle('on', btn.dataset.grade === ob.grade);
  });
}

$('gradeChoices').addEventListener('click', e => {
  const btn = e.target.closest('.choice');
  if (!btn) return;
  ob.grade = btn.dataset.grade;
  renderGradeChoices();
});

function clearObError() {
  $('obError').hidden = true;
  document.querySelectorAll('.big-input').forEach(i => i.classList.remove('error'));
}

function obFail(inputEl, msg) {
  const e = $('obError');
  e.textContent = msg;
  e.hidden = false;
  if (inputEl) {
    inputEl.classList.add('error');
    shake(inputEl);
  }
  buzz();
}

['obSchool', 'obClass', 'obName'].forEach(id => {
  $(id).addEventListener('input', clearObError);
  $(id).addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); obNextStep(); }
  });
});

function showStep(n, dir = 1, instant = false) {
  document.querySelectorAll('.ob-step').forEach(el => {
    const on = Number(el.dataset.step) === n;
    el.hidden = !on;
    el.classList.remove('slide-r', 'slide-l');
    if (on && !instant) el.classList.add(dir >= 0 ? 'slide-r' : 'slide-l');
  });

  ob.step = n;
  $('obBack').hidden = n === 0;
  $('obBar').style.width = ((n + 1) / (OB_LAST + 1)) * 100 + '%';
  $('obNext').textContent =
    n === 0 ? '동의하고 시작하기' : n === OB_LAST ? '완료' : '다음';

  clearObError();

  const input = document.querySelector(`.ob-step[data-step="${n}"] input`);
  if (input && !instant) setTimeout(() => input.focus(), 380);
}

function resetOnboarding() {
  Object.keys(ob.terms).forEach(k => setTerm(k, false));
  afterTermChange();
  $('terms').classList.remove('error');
  $('termError').hidden = true;

  ob.grade = '2';
  renderGradeChoices();

  ['obSchool', 'obClass', 'obName'].forEach(id => { $(id).value = ''; });

  showStep(0, 1, true);
}

function obNextStep() {
  const n = ob.step;

  if (n === 0) {
    if (!(ob.terms.service && ob.terms.privacy)) { showTermError(); return; }
    showStep(1);
    return;
  }

  if (n === 1) {
    if (!$('obSchool').value.trim()) { obFail($('obSchool'), '학교 이름을 입력해 주세요'); return; }
    showStep(2);
    return;
  }

  if (n === 2) { showStep(3); return; }

  if (n === 3) {
    const v = Number($('obClass').value);
    if (!Number.isInteger(v) || v < 1 || v > 30) {
      obFail($('obClass'), '1부터 30 사이의 숫자를 입력해 주세요');
      return;
    }
    showStep(4);
    return;
  }

  if (n === 4) {
    if (!$('obName').value.trim()) { obFail($('obName'), '이름을 입력해 주세요'); return; }
    finishOnboarding();
  }
}

function playSuccess(name) {
  return new Promise(resolve => {
    $('successText').textContent = `${name}님, 환영해요!`;
    const el = $('successOverlay');
    el.hidden = false;
    setTimeout(() => { el.hidden = true; resolve(); }, 1800);
  });
}

function finishOnboarding() {
  withBusy($('obNext'), async () => {
    const p = {
      schoolName: $('obSchool').value.trim(),
      grade: ob.grade,
      classNumber: Number($('obClass').value),
      name: $('obName').value.trim(),
      shareRanking: ob.terms.ranking,
      termsAgreedAt: new Date().toISOString()
    };

    await saveProfile(p);
    await playSuccess(p.name);
    showDashboard();
  });
}

$('obNext').addEventListener('click', obNextStep);
$('obBack').addEventListener('click', () => { if (ob.step > 0) showStep(ob.step - 1, -1); });

/* ===== 대시보드 (Claude 시작 화면 스타일) ===== */

function getRecordAverage(record) { return average(record.subjects.map(s => s.score)); }
function getAllAverages() { return state.records.map(getRecordAverage); }
function getOverallAverage() { return average(getAllAverages()); }

function greetingText(name) {
  const h = new Date().getHours();
  const g = h < 5 ? '늦게까지 수고했어요'
    : h < 12 ? '좋은 아침이에요'
    : h < 18 ? '안녕하세요'
    : '오늘도 수고했어요';
  return `${g}, ${name}님`;
}

function updateDashboard() {
  if (!state.profile) return;

  const p = state.profile;
  const records = state.records;

  $('helloName').textContent = greetingText(p.name);
  $('schoolInfo').textContent = `${p.schoolName} · ${p.grade}학년 ${p.classNumber}반`;
  $('topAvatar').textContent = p.name.charAt(0);

  if (records.length) {
    const avg = getOverallAverage();
    countUp($('statAvg'), avg, 1);
    $('statGrade').textContent = gradeOf(avg).label;
  } else {
    $('statAvg').textContent = '--';
    $('statGrade').textContent = '-';
  }

  countUp($('statCount'), records.length, 0, 700);

  renderRecent();
}

function renderRecent() {
  const box = $('recentRecords');
  const recent = [...state.records].reverse().slice(0, 2);

  if (!recent.length) {
    box.innerHTML =
      '<p class="empty">아직 시험 기록이 없어요.<br>위에서 과목을 골라 첫 기록을 만들어 볼까요?</p>';
    return;
  }

  box.innerHTML = recent.map((record, i) => `
    <div class="record-item" style="--i:${i + 10}">
      <div class="record-head">
        <h3>${escapeHTML(record.title)}</h3>
        <strong>${getRecordAverage(record).toFixed(1)}점</strong>
      </div>
      <div class="record-meta">
        ${escapeHTML(record.date)} · ${record.subjects.length}개 과목
      </div>
    </div>
  `).join('');
}

/* 질문 박스 */

const ASK_PHRASES = [
  '수학 점수를 계산해 볼까요?',
  '내 성적 변화가 궁금해요',
  '우리 반 순위를 볼까요?',
  '지난 시험 기록을 확인해 볼까요?'
];

let typeTimer = null;

function stopTypewriter() { clearTimeout(typeTimer); }

function startTypewriter() {
  stopTypewriter();

  const input = $('askInput');
  let p = 0, c = 0, del = false;

  const tick = () => {
    if (document.activeElement === input || input.value) {
      input.placeholder = '과목이나 메뉴를 입력해 보세요';
      typeTimer = setTimeout(tick, 700);
      return;
    }

    const full = ASK_PHRASES[p];

    if (!del) {
      c++;
      input.placeholder = full.slice(0, c);
      if (c === full.length) { del = true; typeTimer = setTimeout(tick, 1700); return; }
      typeTimer = setTimeout(tick, 70);
    } else {
      c--;
      input.placeholder = full.slice(0, c);
      if (c === 0) {
        del = false;
        p = (p + 1) % ASK_PHRASES.length;
        typeTimer = setTimeout(tick, 350);
        return;
      }
      typeTimer = setTimeout(tick, 30);
    }
  };

  if (reduceMotion) { input.placeholder = ASK_PHRASES[0]; return; }
  tick();
}

function pulseChips() {
  const chips = $('chips');
  chips.classList.remove('pulse');
  void chips.offsetWidth;
  chips.classList.add('pulse');
}

const ROUTES = [
  ['분석', 'analysis'], ['추이', 'analysis'], ['그래프', 'analysis'],
  ['순위', 'ranking'], ['랭킹', 'ranking'], ['등수', 'ranking'],
  ['기록', 'records'], ['저장', 'records'],
  ['프로필', 'profile'], ['설정', 'profile'], ['정보', 'profile'],
  ['계산', 'calculator']
];

function handleAsk(raw) {
  const t = raw.trim().replace(/\s+/g, '');

  if (!t) {
    shake($('askForm'));
    buzz();
    toast('과목이나 메뉴를 입력해 볼까요?');
    return;
  }

  const subject = CALC_SUBJECTS.find(s => t.includes(s));

  if (subject) {
    currentSubject = subject;
    $('askInput').value = '';
    $('askForm').classList.remove('has-text');
    openPage('calculator');
    return;
  }

  const hit = ROUTES.find(([k]) => t.includes(k));

  if (hit) {
    $('askInput').value = '';
    $('askForm').classList.remove('has-text');
    openPage(hit[1]);
    return;
  }

  shake($('askForm'));
  buzz();
  toast('국어, 영어, 수학, 과학 중에서 골라 볼까요?');
  pulseChips();
}

$('askForm').addEventListener('submit', e => {
  e.preventDefault();
  handleAsk($('askInput').value);
});

$('askInput').addEventListener('input', () => {
  $('askForm').classList.toggle('has-text', !!$('askInput').value);
});

$('chips').addEventListener('click', e => {
  const chip = e.target.closest('[data-ask]');
  if (chip) handleAsk(chip.dataset.ask);
});

$('modePill').addEventListener('click', () => openPage('calculator'));

/* ===== 페이지 이동 ===== */

const VIEWS = ['calculator', 'analysis', 'ranking', 'records', 'profile'];

const TITLES = {
  calculator: '내신 계산기',
  analysis: '성적 분석',
  ranking: '학급 순위',
  records: '시험별 기록',
  profile: '내 프로필'
};

const NAV_ORDER = ['dashboard', 'calculator', 'analysis', 'records', 'profile'];

function openPage(page) {
  if (page === 'dashboard') { showDashboard(); return; }
  if (!VIEWS.includes(page) || !state.profile) return;

  stopTypewriter();

  $('dashboardPage').hidden = true;
  $('welcomePage').hidden = true;
  $('subPage').hidden = false;
  $('bottomNav').hidden = false;

  $('pageTitle').textContent = TITLES[page];

  VIEWS.forEach(v => { $(v + 'View').hidden = v !== page; });

  if (page === 'calculator') openCalculator();
  if (page === 'analysis') renderAnalysis();
  if (page === 'ranking') renderRanking();
  if (page === 'records') renderRecords();
  if (page === 'profile') renderProfile();

  setActiveNav(page);
  window.scrollTo(0, 0);
}

function setActiveNav(page) {
  const idx = NAV_ORDER.indexOf(page);
  const nav = $('bottomNav');

  nav.classList.toggle('none', idx < 0);
  nav.style.setProperty('--idx', Math.max(idx, 0));

  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-page]');
  if (btn) openPage(btn.dataset.page);
});

$('homeBtn').addEventListener('click', showDashboard);

/* ===== 내신 계산기 ===== */

function openCalculator() {
  renderPicker();
  $('calcResult').hidden = true;

  if (currentSubject) showForm(currentSubject);
  else $('calcForm').hidden = true;

  renderPending();
}

function renderPicker() {
  const box = $('picker');
  box.replaceChildren();

  CALC_SUBJECTS.forEach(name => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pick';
    btn.textContent = name;
    btn.setAttribute('aria-pressed', String(currentSubject === name));

    btn.addEventListener('click', () => {
      currentSubject = name;
      renderPicker();
      showForm(name);
      $('calcResult').hidden = true;
    });

    box.appendChild(btn);
  });
}

function showForm(name) {
  $('calcForm').hidden = false;
  $('calcSubjectTitle').textContent = name;

  const done = pending.find(s => s.name === name);

  $('inMid').value = done ? done.midterm : '';
  $('inFinal').value = done ? done.final_exam : '';
  $('inPa1').value = done && done.pa1_score !== null ? done.pa1_score : '';
  $('inPa1Ratio').value = done && done.pa1_ratio ? done.pa1_ratio : '';
  $('inPa2').value = done && done.pa2_score !== null ? done.pa2_score : '';
  $('inPa2Ratio').value = done && done.pa2_ratio ? done.pa2_ratio : '';

  updateRatioHint();
}

function readNum(id) {
  const raw = $(id).value.trim();
  if (raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

function updateRatioHint() {
  const r1 = readNum('inPa1Ratio') || 0;
  const r2 = readNum('inPa2Ratio') || 0;
  const sum = round1(r1 + r2);

  const hint = $('ratioHint');
  hint.textContent = `수행평가 반영비율 합계 ${sum} / ${PA_TOTAL}%`;
  hint.classList.toggle('ok', Math.abs(sum - PA_TOTAL) < 0.001);

  const rest = round1(PA_TOTAL - r1);
  $('inPa2Ratio').placeholder = r1 > 0 && rest >= 0 ? `비율 % (${rest})` : '비율 %';
}

['inPa1Ratio', 'inPa2Ratio'].forEach(id => $(id).addEventListener('input', updateRatioHint));

function inRange(v) { return v !== null && Number.isFinite(v) && v >= 0 && v <= 100; }

function failField(id, msg) {
  toast(msg);
  shake($(id));
  buzz();
  $(id).focus();
}

function calculate() {
  if (!currentSubject) { toast('먼저 과목을 선택해 주세요.'); return; }

  const mid = readNum('inMid');
  const fin = readNum('inFinal');
  const p1 = readNum('inPa1');
  const p2 = readNum('inPa2');
  const r1 = readNum('inPa1Ratio') ?? 0;
  const r2 = readNum('inPa2Ratio') ?? 0;

  if (!inRange(mid)) { failField('inMid', '중간고사 점수를 0~100점으로 입력해 주세요.'); return; }
  if (!inRange(fin)) { failField('inFinal', '기말고사 점수를 0~100점으로 입력해 주세요.'); return; }

  if (!Number.isFinite(r1) || !Number.isFinite(r2) || r1 < 0 || r2 < 0 ||
      Math.abs(r1 + r2 - PA_TOTAL) > 0.001) {
    failField('inPa1Ratio', `수행평가 반영비율의 합이 ${PA_TOTAL}%가 되어야 해요.`);
    shake($('inPa2Ratio'));
    return;
  }

  if (r1 > 0 && !inRange(p1)) { failField('inPa1', '수행평가 1 점수를 0~100점으로 입력해 주세요.'); return; }
  if (r2 > 0 && !inRange(p2)) { failField('inPa2', '수행평가 2 점수를 0~100점으로 입력해 주세요.'); return; }

  const pa1Part = r1 > 0 ? p1 * r1 / 100 : 0;
  const pa2Part = r2 > 0 ? p2 * r2 / 100 : 0;

  const score = round1(mid * MID_RATIO / 100 + fin * FINAL_RATIO / 100 + pa1Part + pa2Part);
  const g = gradeOf(score);

  const entry = {
    name: currentSubject,
    midterm: mid,
    final_exam: fin,
    pa1_score: r1 > 0 ? p1 : null,
    pa1_ratio: r1,
    pa2_score: r2 > 0 ? p2 : null,
    pa2_ratio: r2,
    score,
    grade: g.label,
    point: g.point
  };

  pending = pending.filter(s => s.name !== entry.name);
  pending.push(entry);
  pending.sort((a, b) => SUBJECTS.indexOf(a.name) - SUBJECTS.indexOf(b.name));

  showResult(entry, { pa1Part, pa2Part, r1, r2 });
  renderPending();
}

function showResult(entry, parts) {
  const card = $('calcResult');
  card.hidden = true;
  void card.offsetWidth;
  card.hidden = false;

  $('calcSubjectName').textContent = `${entry.name} 최종 점수`;
  countUp($('calcAvg'), entry.score, 1, 1000);
  $('calcGradeBadge').textContent = entry.grade;

  const idx = GRADES.findIndex(g => g.label === entry.grade);

  if (idx <= 0) {
    $('calcSummary').textContent = '최고 등급이에요. 정말 잘했어요!';
  } else {
    const next = GRADES[idx - 1];
    const gap = round1(next.min - entry.score);
    $('calcSummary').textContent = `${next.label} 등급까지 ${gap.toFixed(1)}점 남았어요.`;
  }

  const rows = [
    ['중간고사', `${entry.midterm}점 × ${MID_RATIO}%`, entry.midterm * MID_RATIO / 100],
    ['기말고사', `${entry.final_exam}점 × ${FINAL_RATIO}%`, entry.final_exam * FINAL_RATIO / 100]
  ];

  if (parts.r1 > 0) rows.push(['수행평가 1', `${entry.pa1_score}점 × ${parts.r1}%`, parts.pa1Part]);
  if (parts.r2 > 0) rows.push(['수행평가 2', `${entry.pa2_score}점 × ${parts.r2}%`, parts.pa2Part]);

  $('resultList').innerHTML = rows.map(([label, formula, value]) => `
    <li>
      <span>${label}<br><span class="result-detail">${formula}</span></span>
      <span>${value.toFixed(1)}점</span>
    </li>
  `).join('');

  card.scrollIntoView({ behavior: 'smooth', block: 'start' });

  if (entry.grade === 'A') setTimeout(() => confetti($('calcGradeBadge')), 500);
}

$('calcBtn').addEventListener('click', calculate);

function renderPending() {
  const card = $('pendingCard');

  if (!pending.length) { card.hidden = true; return; }

  card.hidden = false;

  $('pendingList').innerHTML = pending.map(s => `
    <li>
      <span>${escapeHTML(s.name)}</span>
      <span>
        ${s.score.toFixed(1)}점
        <span class="badge">${s.grade}</span>
        <button class="remove-btn" data-remove="${escapeHTML(s.name)}" aria-label="${escapeHTML(s.name)} 빼기">×</button>
      </span>
    </li>
  `).join('');

  $('pendingSummary').textContent =
    `${pending.length}과목 · 평균 ${average(pending.map(s => s.score)).toFixed(1)}점`;
}

$('pendingList').addEventListener('click', e => {
  const btn = e.target.closest('[data-remove]');
  if (!btn) return;
  pending = pending.filter(s => s.name !== btn.dataset.remove);
  renderPending();
});

$('saveResultBtn').addEventListener('click', async () => {
  if (!pending.length) { toast('먼저 과목을 계산해 주세요.'); return; }

  const title = await askSheet({
    title: '기록 이름을 정해 볼까요?',
    desc: '나중에 찾기 쉬운 이름이면 좋아요.',
    input: `${state.profile.grade}학년 1학기`,
    placeholder: '예: 2학년 1학기',
    confirmText: '저장하기'
  });

  if (!title) return;

  withBusy($('saveResultBtn'), async () => {
    const payload = pending.map(s => ({
      name: s.name,
      midterm: s.midterm,
      final_exam: s.final_exam,
      pa1_score: s.pa1_score,
      pa1_ratio: s.pa1_ratio,
      pa2_score: s.pa2_score,
      pa2_ratio: s.pa2_ratio
    }));

    const { error } = await db.rpc('save_exam', { p_title: title, p_subjects: payload });
    if (error) throw error;

    await loadRecords();
    updateDashboard();

    pending = [];
    currentSubject = null;
    $('calcForm').hidden = true;
    $('calcResult').hidden = true;
    renderPicker();
    renderPending();

    toast('시험 성적을 저장했어요!');
  });
});

/* ===== 성적 분석 ===== */

function renderAnalysis() {
  const records = state.records;
  const averages = getAllAverages();

  $('examCount').textContent = records.length + '회';
  $('analysisAvg').textContent = records.length ? getOverallAverage().toFixed(1) : '--';
  $('bestAvg').textContent = averages.length ? Math.max(...averages).toFixed(1) : '--';
  $('latestAvg').textContent = averages.length ? averages[averages.length - 1].toFixed(1) : '--';

  renderChart();
  renderSubjectAnalysis();
}

function renderChart() {
  const chart = $('chart');
  const records = state.records;

  if (!records.length) {
    chart.innerHTML = '<p class="empty">시험 기록이 쌓이면 그래프가 표시돼요.</p>';
    return;
  }

  chart.innerHTML = records.slice(-6).map((record, i) => {
    const avg = getRecordAverage(record);
    return `
      <div class="chart-item">
        <span class="chart-value">${avg.toFixed(1)}</span>
        <div class="chart-bar" style="height:${Math.max(avg, 2)}%;--i:${i}"></div>
        <span class="chart-label">${escapeHTML(record.title.slice(0, 6))}</span>
      </div>
    `;
  }).join('');
}

function renderSubjectAnalysis() {
  const box = $('subjectAnalysis');
  const scores = {};

  state.records.forEach(record => {
    record.subjects.forEach(subject => {
      (scores[subject.name] = scores[subject.name] || []).push(subject.score);
    });
  });

  const entries = Object.entries(scores);

  if (!entries.length) {
    box.innerHTML = '<p class="empty">아직 분석할 과목이 없어요.</p>';
    return;
  }

  box.innerHTML = entries.map(([name, values], i) => {
    const avg = average(values);
    return `
      <div class="subject-row">
        <div class="subject-info">
          <strong>${escapeHTML(name)}</strong>
          <span>${avg.toFixed(1)}점</span>
        </div>
        <div class="progress"><div style="width:${avg}%;--i:${i}"></div></div>
      </div>
    `;
  }).join('');
}

/* ===== 학급 순위 ===== */

async function renderRanking() {
  const p = state.profile;
  const list = $('rankList');
  const notice = $('rankNotice');

  $('rankSchool').textContent = p.schoolName;
  $('rankGrade').textContent = `중학교 ${p.grade}학년`;
  $('rankClass').textContent = `${p.classNumber}반`;
  $('rankPeople').textContent = '-';
  list.innerHTML = '';

  if (!p.shareRanking) {
    notice.textContent =
      '프로필에서 학급 순위 참여를 켜면 우리 반 순위를 볼 수 있어요. 이름은 가려서 표시돼요.';
    return;
  }

  list.innerHTML = '<p class="empty">불러오는 중이에요</p>';

  const { data, error } = await db.rpc('get_class_ranking');

  if (error) {
    console.error(error);
    list.innerHTML = '';
    notice.textContent = '순위를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
    return;
  }

  const rows = data || [];
  $('rankPeople').textContent = rows.length + '명';

  if (!rows.length) {
    list.innerHTML = '';
    notice.textContent = '아직 순위에 표시할 기록이 없어요. 시험 기록을 저장하면 순위에 나타나요.';
    return;
  }

  notice.textContent = '같은 학교·학년·반에서 참여를 켠 친구들끼리만 보여요. 이름은 가려서 표시돼요.';

  list.innerHTML = rows.map((r, i) => `
    <div class="rank-row ${r.is_me ? 'me' : ''}" style="--i:${i}">
      <span class="rank-no">${r.rank_no}</span>
      <span>${escapeHTML(r.display_name)}${r.is_me ? ' (나)' : ''}</span>
      <span class="rank-sub">${r.exam_count}회</span>
      <strong>${Number(r.avg_score).toFixed(1)}점</strong>
    </div>
  `).join('');
}

/* ===== 시험별 기록 ===== */

function detailText(s) {
  if (s.midterm === null) return '';

  const parts = [`중간 ${s.midterm}`, `기말 ${s.finalExam}`];
  if (s.pa1Ratio > 0) parts.push(`수행1 ${s.pa1Score}(${s.pa1Ratio}%)`);
  if (s.pa2Ratio > 0) parts.push(`수행2 ${s.pa2Score}(${s.pa2Ratio}%)`);

  return parts.join(' · ');
}

function renderRecords() {
  const box = $('recordList');

  if (!state.records.length) {
    box.innerHTML = '<p class="empty">저장된 시험 기록이 아직 없어요.</p>';
    return;
  }

  box.innerHTML = [...state.records].reverse().map((record, i) => `
    <article class="record-item" style="--i:${i}">
      <div class="record-head">
        <h3>${escapeHTML(record.title)}</h3>
        <strong>${getRecordAverage(record).toFixed(1)}점</strong>
      </div>

      <div class="record-meta">
        ${escapeHTML(record.date)} · ${record.subjects.length}개 과목
      </div>

      ${record.subjects.map(s => {
        const detail = detailText(s);
        return `
          <div class="record-subject">
            <span>${escapeHTML(s.name)}</span>
            <span>${s.score}점 · ${s.grade}</span>
            ${detail ? `<span class="record-detail">${escapeHTML(detail)}</span>` : ''}
          </div>
        `;
      }).join('')}

      <div style="text-align:right;margin-top:13px">
        <button class="delete-btn" data-delete="${escapeHTML(record.id)}">기록 삭제</button>
      </div>
    </article>
  `).join('');
}

$('recordList').addEventListener('click', async e => {
  const btn = e.target.closest('[data-delete]');
  if (!btn) return;

  const ok = await askSheet({
    title: '이 기록을 삭제할까요?',
    desc: '삭제하면 되돌릴 수 없어요.',
    confirmText: '삭제하기',
    danger: true
  });

  if (!ok) return;

  withBusy(btn, async () => {
    const { error } = await db.from('exam_records').delete().eq('id', btn.dataset.delete);
    if (error) throw error;

    await loadRecords();
    renderRecords();
    updateDashboard();
    toast('기록을 삭제했어요.');
  });
});

/* ===== 프로필 ===== */

function renderProfile() {
  const p = state.profile;

  $('avatar').textContent = p.name.charAt(0);
  $('profileDisplayName').textContent = p.name;
  $('profileDisplayClass').textContent = `${p.schoolName} · ${p.grade}학년 ${p.classNumber}반`;

  $('editSchool').value = p.schoolName;
  $('editGrade').value = p.grade;
  $('editClass').value = p.classNumber;
  $('editName').value = p.name;
  $('editShare').checked = p.shareRanking;
}

$('updateProfileBtn').addEventListener('click', () => {
  const p = {
    schoolName: $('editSchool').value.trim(),
    grade: $('editGrade').value,
    classNumber: Number($('editClass').value),
    name: $('editName').value.trim(),
    shareRanking: $('editShare').checked
  };

  if (!p.schoolName || !p.name || !Number.isInteger(p.classNumber) ||
      p.classNumber < 1 || p.classNumber > 30) {
    toast('학교, 이름, 올바른 반을 입력해 주세요.');
    buzz();
    return;
  }

  withBusy($('updateProfileBtn'), async () => {
    await saveProfile(p);
    updateDashboard();
    renderProfile();
    toast('프로필을 저장했어요.');
  });
});

$('resetBtn').addEventListener('click', async () => {
  const ok = await askSheet({
    title: '모든 데이터를 지울까요?',
    desc: '프로필과 시험 기록이 모두 삭제되고, 처음부터 다시 시작해요.',
    confirmText: '초기화하기',
    danger: true
  });

  if (!ok) return;

  withBusy($('resetBtn'), async () => {
    const r1 = await db.from('exam_records').delete().eq('user_id', state.user.id);
    if (r1.error) throw r1.error;

    const r2 = await db.from('profiles').delete().eq('id', state.user.id);
    if (r2.error) throw r2.error;

    state.profile = null;
    state.records = [];
    pending = [];
    currentSubject = null;

    showWelcome();
    toast('데이터를 초기화했어요.');
  });
});

/* ===== 앱 설치 (PWA) ===== */

let installPrompt = null;
const INSTALL_KEY = 'grade-install-dismissed';

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }

function isDismissed() {
  try { return localStorage.getItem(INSTALL_KEY) === '1'; } catch (e) { return false; }
}

function updateInstallBox() {
  const iosGuide = isIOS() && !isStandalone();
  const show = !isStandalone() && !isDismissed() && (installPrompt || iosGuide);

  $('installBox').hidden = !show;
  $('installBtn').hidden = !installPrompt;
  $('installText').textContent = installPrompt
    ? '홈 화면에 추가하면 앱처럼 바로 열 수 있어요.'
    : 'Safari 공유 버튼 → "홈 화면에 추가"를 눌러 주세요.';
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
  updateInstallBox();
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  updateInstallBox();
  toast('GRADE 앱이 설치되었어요!');
});

$('installBtn').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  updateInstallBox();
});

$('installClose').addEventListener('click', () => {
  try { localStorage.setItem(INSTALL_KEY, '1'); } catch (e) {}
  updateInstallBox();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(console.error);
  });
}

/* ===== 실행 ===== */

boot();
