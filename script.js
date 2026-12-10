const SUPABASE_URL = 'https://zzjmjmkzhkhfipcvuqdu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Dd6hfZyRwJTWOH9_NDu7lw_Rso59uPN';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const SUBJECTS = [
  '국어', '영어', '수학', '과학', '역사',
  '기술·가정', '음악', '미술', '체육', '도덕'
];

// 계산기에서 쓰는 과목 (중간 30 + 기말 30 + 수행평가 40)
const CALC_SUBJECTS = ['국어', '영어', '수학', '과학'];
const MID_RATIO = 30;
const FINAL_RATIO = 30;
const PA_TOTAL = 40;

// 중학교 성취평가제 등급컷
const GRADES = [
  { min: 90, label: 'A', point: 5 },
  { min: 80, label: 'B', point: 4 },
  { min: 70, label: 'C', point: 3 },
  { min: 60, label: 'D', point: 2 },
  { min: 0, label: 'E', point: 1 }
];

const $ = id => document.getElementById(id);

let state = { user: null, profile: null, records: [] };
let currentSubject = null;
let pending = [];

/* 공통 유틸 */

function gradeOf(score) {
  return GRADES.find(g => score >= g.min);
}

function average(arr) {
  return arr.length
    ? arr.reduce((a, b) => a + b, 0) / arr.length
    : 0;
}

function round1(v) {
  return Math.round((v + 1e-9) * 10) / 10;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[c]);
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.classList.remove('show');
  }, 2300);
}

function formatDate(value) {
  return value ? String(value).replace(/-/g, '. ') : '';
}

function numOrNull(v) {
  return v === null || v === undefined ? null : Number(v);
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

/* 서버 데이터 */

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

async function saveProfile({ schoolName, grade, classNumber, name, shareRanking }) {
  const { data, error } = await db
    .from('profiles')
    .upsert({
      id: state.user.id,
      school_name: schoolName,
      grade: Number(grade),
      class_number: classNumber,
      name,
      share_ranking: shareRanking
    }, { onConflict: 'id' })
    .select()
    .single();

  if (error) throw error;
  state.profile = mapProfile(data);
}

/* 시작 */

function showLoading(on) {
  $('loading').hidden = !on;
}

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

    if (state.profile) {
      showDashboard();
    } else {
      showWelcome();
    }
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
  $('welcomePage').hidden = false;
  $('dashboardPage').hidden = true;
  $('subPage').hidden = true;
  $('bottomNav').hidden = true;
}

function showDashboard() {
  $('welcomePage').hidden = true;
  $('dashboardPage').hidden = false;
  $('subPage').hidden = true;
  $('bottomNav').hidden = false;

  updateDashboard();
  updateInstallBox();
  setActiveNav('dashboard');
}

function readProfileForm(ids) {
  return {
    schoolName: $(ids.school).value.trim(),
    grade: $(ids.grade).value,
    classNumber: Number($(ids.cls).value),
    name: $(ids.name).value.trim(),
    shareRanking: $(ids.share).checked
  };
}

function isValidProfile(p) {
  return p.schoolName && p.name &&
    Number.isInteger(p.classNumber) &&
    p.classNumber >= 1 && p.classNumber <= 30;
}

$('startBtn').addEventListener('click', () => {
  const p = readProfileForm({
    school: 'schoolName',
    grade: 'grade',
    cls: 'classNumber',
    name: 'studentName',
    share: 'shareRanking'
  });

  if (!isValidProfile(p)) {
    toast('학교, 이름, 올바른 반을 입력해 주세요.');
    return;
  }

  withBusy($('startBtn'), async () => {
    await saveProfile(p);
    showDashboard();
    toast('내신 관리 공간이 만들어졌어요!');
  });
});

/* 대시보드 */

function getRecordAverage(record) {
  return average(record.subjects.map(s => s.score));
}

function getAllAverages() {
  return state.records.map(getRecordAverage);
}

function getOverallAverage() {
  return average(getAllAverages());
}

function updateDashboard() {
  if (!state.profile) return;

  const p = state.profile;
  const records = state.records;
  const avg = getOverallAverage();

  $('helloName').textContent = `안녕하세요, ${p.name}님.`;
  $('schoolInfo').textContent =
    `${p.schoolName} · ${p.grade}학년 ${p.classNumber}반`;

  $('dashboardAvg').textContent =
    records.length ? avg.toFixed(1) : '--';

  $('dashboardCount').textContent =
    records.length
      ? `총 ${records.length}회의 시험 기록`
      : '아직 등록된 시험이 없어요.';

  $('dashboardGrade').textContent =
    records.length ? gradeOf(avg).label + ' 등급' : '-';

  renderRecent();
}

function renderRecent() {
  const box = $('recentRecords');
  const recent = [...state.records].reverse().slice(0, 2);

  if (!recent.length) {
    box.innerHTML =
      '<p class="empty">아직 시험 기록이 없습니다.<br>내신 계산기에서 첫 기록을 만들어 보세요.</p>';
    return;
  }

  box.innerHTML = recent.map(record => `
    <div class="record-item">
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

/* 페이지 이동 */

const VIEWS = [
  'calculator',
  'analysis',
  'ranking',
  'records',
  'profile'
];

const TITLES = {
  calculator: '내신 계산기',
  analysis: '성적 분석',
  ranking: '학급 순위',
  records: '시험별 기록',
  profile: '내 프로필'
};

function openPage(page) {
  if (page === 'dashboard') {
    showDashboard();
    return;
  }

  if (!VIEWS.includes(page) || !state.profile) return;

  $('dashboardPage').hidden = true;
  $('welcomePage').hidden = true;
  $('subPage').hidden = false;
  $('bottomNav').hidden = false;

  $('pageTitle').textContent = TITLES[page];

  VIEWS.forEach(v => {
    $(v + 'View').hidden = v !== page;
  });

  if (page === 'calculator') openCalculator();
  if (page === 'analysis') renderAnalysis();
  if (page === 'ranking') renderRanking();
  if (page === 'records') renderRecords();
  if (page === 'profile') renderProfile();

  setActiveNav(page);
  window.scrollTo(0, 0);
}

function setActiveNav(page) {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-page]');
  if (btn) openPage(btn.dataset.page);
});

$('homeBtn').addEventListener('click', showDashboard);

/* 내신 계산기 (한 과목씩) */

const FORM_INPUTS = ['inMid', 'inFinal', 'inPa1', 'inPa1Ratio', 'inPa2', 'inPa2Ratio'];

function openCalculator() {
  renderPicker();
  $('calcResult').hidden = true;

  if (currentSubject) {
    showForm(currentSubject);
  } else {
    $('calcForm').hidden = true;
  }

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

['inPa1Ratio', 'inPa2Ratio'].forEach(id => {
  $(id).addEventListener('input', updateRatioHint);
});

function inRange(v) {
  return v !== null && Number.isFinite(v) && v >= 0 && v <= 100;
}

function calculate() {
  if (!currentSubject) {
    toast('먼저 과목을 선택해 주세요.');
    return;
  }

  const mid = readNum('inMid');
  const fin = readNum('inFinal');
  const p1 = readNum('inPa1');
  const p2 = readNum('inPa2');
  const r1 = readNum('inPa1Ratio') ?? 0;
  const r2 = readNum('inPa2Ratio') ?? 0;

  if (!inRange(mid)) {
    toast('중간고사 점수를 0~100점으로 입력해 주세요.');
    $('inMid').focus();
    return;
  }

  if (!inRange(fin)) {
    toast('기말고사 점수를 0~100점으로 입력해 주세요.');
    $('inFinal').focus();
    return;
  }

  if (!Number.isFinite(r1) || !Number.isFinite(r2) || r1 < 0 || r2 < 0 ||
      Math.abs(r1 + r2 - PA_TOTAL) > 0.001) {
    toast(`수행평가 반영비율의 합이 ${PA_TOTAL}%가 되어야 해요.`);
    $('inPa1Ratio').focus();
    return;
  }

  if (r1 > 0 && !inRange(p1)) {
    toast('수행평가 1 점수를 0~100점으로 입력해 주세요.');
    $('inPa1').focus();
    return;
  }

  if (r2 > 0 && !inRange(p2)) {
    toast('수행평가 2 점수를 0~100점으로 입력해 주세요.');
    $('inPa2').focus();
    return;
  }

  const pa1Part = r1 > 0 ? p1 * r1 / 100 : 0;
  const pa2Part = r2 > 0 ? p2 * r2 / 100 : 0;

  const score = round1(
    mid * MID_RATIO / 100 +
    fin * FINAL_RATIO / 100 +
    pa1Part + pa2Part
  );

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
  $('calcResult').hidden = false;
  $('calcSubjectName').textContent = `${entry.name} 최종 점수`;
  $('calcAvg').textContent = entry.score.toFixed(1);
  $('calcGradeBadge').textContent = entry.grade;

  const idx = GRADES.findIndex(g => g.label === entry.grade);
  if (idx <= 0) {
    $('calcSummary').textContent = '최고 등급이에요. 정말 잘했어요!';
  } else {
    const next = GRADES[idx - 1];
    const gap = round1(next.min - entry.score);
    $('calcSummary').textContent =
      `${next.label} 등급까지 ${gap.toFixed(1)}점 남았어요.`;
  }

  const rows = [
    ['중간고사', `${entry.midterm}점 × ${MID_RATIO}%`, entry.midterm * MID_RATIO / 100],
    ['기말고사', `${entry.final_exam}점 × ${FINAL_RATIO}%`, entry.final_exam * FINAL_RATIO / 100]
  ];

  if (parts.r1 > 0) {
    rows.push(['수행평가 1', `${entry.pa1_score}점 × ${parts.r1}%`, parts.pa1Part]);
  }

  if (parts.r2 > 0) {
    rows.push(['수행평가 2', `${entry.pa2_score}점 × ${parts.r2}%`, parts.pa2Part]);
  }

  $('resultList').innerHTML = rows.map(([label, formula, value]) => `
    <li>
      <span>${label}<br><span class="result-detail">${formula}</span></span>
      <span>${value.toFixed(1)}점</span>
    </li>
  `).join('');

  $('calcResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('calcBtn').addEventListener('click', calculate);

/* 계산한 과목 목록 */

function renderPending() {
  const card = $('pendingCard');

  if (!pending.length) {
    card.hidden = true;
    return;
  }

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

/* 시험 성적 저장 (DB) */

$('saveResultBtn').addEventListener('click', () => {
  if (!pending.length) {
    toast('먼저 과목을 계산해 주세요.');
    return;
  }

  const title = prompt(
    '기록 이름을 입력해 주세요.',
    `${state.profile.grade}학년 1학기`
  );

  if (title === null) return;

  if (!title.trim() || title.trim().length > 30) {
    toast('기록 이름은 1~30자로 입력해 주세요.');
    return;
  }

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

    const { error } = await db.rpc('save_exam', {
      p_title: title.trim(),
      p_subjects: payload
    });

    if (error) throw error;

    await loadRecords();
    updateDashboard();

    pending = [];
    currentSubject = null;
    $('calcForm').hidden = true;
    $('calcResult').hidden = true;
    renderPicker();
    renderPending();

    toast('시험 성적이 저장되었습니다!');
  });
});

/* 성적 분석 */

function renderAnalysis() {
  const records = state.records;
  const averages = getAllAverages();

  $('examCount').textContent = records.length + '회';

  $('analysisAvg').textContent =
    records.length ? getOverallAverage().toFixed(1) : '--';

  $('bestAvg').textContent =
    averages.length ? Math.max(...averages).toFixed(1) : '--';

  $('latestAvg').textContent =
    averages.length ? averages[averages.length - 1].toFixed(1) : '--';

  renderChart();
  renderSubjectAnalysis();
}

function renderChart() {
  const chart = $('chart');
  const records = state.records;

  if (!records.length) {
    chart.innerHTML =
      '<p class="empty">시험 기록이 쌓이면 그래프가 표시됩니다.</p>';
    return;
  }

  const recent = records.slice(-6);

  chart.innerHTML = recent.map(record => {
    const avg = getRecordAverage(record);
    const height = Math.max(avg, 2);

    return `
      <div class="chart-item">
        <span class="chart-value">${avg.toFixed(1)}</span>
        <div class="chart-bar" style="height:${height}%"></div>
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
      if (!scores[subject.name]) {
        scores[subject.name] = [];
      }

      scores[subject.name].push(subject.score);
    });
  });

  const entries = Object.entries(scores);

  if (!entries.length) {
    box.innerHTML =
      '<p class="empty">아직 분석할 과목이 없습니다.</p>';
    return;
  }

  box.innerHTML = entries.map(([name, values]) => {
    const avg = average(values);

    return `
      <div class="subject-row">
        <div class="subject-info">
          <strong>${escapeHTML(name)}</strong>
          <span>${avg.toFixed(1)}점</span>
        </div>
        <div class="progress">
          <div style="width:${avg}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

/* 학급 순위 (DB) */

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
    notice.textContent =
      '아직 순위에 표시할 기록이 없어요. 시험 기록을 저장하면 순위에 나타나요.';
    return;
  }

  notice.textContent =
    '같은 학교·학년·반에서 참여를 켠 친구들끼리만 보여요. 이름은 가려서 표시돼요.';

  list.innerHTML = rows.map(r => `
    <div class="rank-row ${r.is_me ? 'me' : ''}">
      <span class="rank-no">${r.rank_no}</span>
      <span>${escapeHTML(r.display_name)}${r.is_me ? ' (나)' : ''}</span>
      <span class="rank-sub">${r.exam_count}회</span>
      <strong>${Number(r.avg_score).toFixed(1)}점</strong>
    </div>
  `).join('');
}

/* 시험별 기록 */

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
    box.innerHTML =
      '<p class="empty">저장된 시험 기록이 없습니다.</p>';
    return;
  }

  box.innerHTML = [...state.records].reverse().map(record => `
    <article class="record-item">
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
        <button class="delete-btn" data-delete="${escapeHTML(record.id)}">
          기록 삭제
        </button>
      </div>
    </article>
  `).join('');
}

$('recordList').addEventListener('click', e => {
  const btn = e.target.closest('[data-delete]');
  if (!btn) return;

  const id = btn.dataset.delete;

  if (!confirm('이 시험 기록을 삭제할까요?')) return;

  withBusy(btn, async () => {
    const { error } = await db
      .from('exam_records')
      .delete()
      .eq('id', id);

    if (error) throw error;

    await loadRecords();
    renderRecords();
    updateDashboard();
    toast('기록이 삭제되었습니다.');
  });
});

/* 프로필 */

function renderProfile() {
  const p = state.profile;

  $('avatar').textContent = p.name.charAt(0);
  $('profileDisplayName').textContent = p.name;
  $('profileDisplayClass').textContent =
    `${p.schoolName} · ${p.grade}학년 ${p.classNumber}반`;

  $('editSchool').value = p.schoolName;
  $('editGrade').value = p.grade;
  $('editClass').value = p.classNumber;
  $('editName').value = p.name;
  $('editShare').checked = p.shareRanking;
}

$('updateProfileBtn').addEventListener('click', () => {
  const p = readProfileForm({
    school: 'editSchool',
    grade: 'editGrade',
    cls: 'editClass',
    name: 'editName',
    share: 'editShare'
  });

  if (!isValidProfile(p)) {
    toast('학교, 이름, 올바른 반을 입력해 주세요.');
    return;
  }

  withBusy($('updateProfileBtn'), async () => {
    await saveProfile(p);
    updateDashboard();
    renderProfile();
    toast('프로필이 수정되었습니다.');
  });
});

/* 전체 데이터 초기화 (DB) */

$('resetBtn').addEventListener('click', () => {
  const ok = confirm(
    '프로필과 모든 시험 기록이 삭제됩니다. 계속할까요?'
  );

  if (!ok) return;

  withBusy($('resetBtn'), async () => {
    const r1 = await db
      .from('exam_records')
      .delete()
      .eq('user_id', state.user.id);
    if (r1.error) throw r1.error;

    const r2 = await db
      .from('profiles')
      .delete()
      .eq('id', state.user.id);
    if (r2.error) throw r2.error;

    state.profile = null;
    state.records = [];
    pending = [];
    currentSubject = null;

    ['schoolName', 'classNumber', 'studentName'].forEach(id => {
      $(id).value = '';
    });
    $('shareRanking').checked = false;

    showWelcome();
    toast('데이터가 초기화되었습니다.');
  });
});

/* 앱 설치 (PWA) */

let installPrompt = null;

const INSTALL_KEY = 'grade-install-dismissed';

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone === true;
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isDismissed() {
  try {
    return localStorage.getItem(INSTALL_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function updateInstallBox() {
  const box = $('installBox');
  const iosGuide = isIOS() && !isStandalone();

  const show = !isStandalone() && !isDismissed() &&
    (installPrompt || iosGuide);

  box.hidden = !show;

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
  try {
    localStorage.setItem(INSTALL_KEY, '1');
  } catch (e) {}
  updateInstallBox();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(console.error);
  });
}

/* 실행 */

boot();
