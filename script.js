const SUPABASE_URL = 'https://zzjmjmkzhkhfipcvuqdu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Dd6hfZyRwJTWOH9_NDu7lw_Rso59uPN';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const SUBJECTS = [
  '국어', '영어', '수학', '과학', '역사',
  '기술·가정', '음악', '미술', '체육', '도덕'
];

const GRADES = [
  { min: 90, label: 'A', point: 5 },
  { min: 80, label: 'B', point: 4 },
  { min: 70, label: 'C', point: 3 },
  { min: 60, label: 'D', point: 2 },
  { min: 0, label: 'E', point: 1 }
];

const $ = id => document.getElementById(id);

let state = { user: null, profile: null, records: [] };
let selected = [];
let lastCalculated = null;

/* 공통 유틸 */

function gradeOf(score) {
  return GRADES.find(g => score >= g.min);
}

function average(arr) {
  return arr.length
    ? arr.reduce((a, b) => a + b, 0) / arr.length
    : 0;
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
        point: s.point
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
    .select('id, title, exam_date, created_at, exam_scores(subject, score, grade, point)')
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

  if (page === 'calculator') {
    renderPicker();
    renderScores();
    $('calcResult').hidden = true;
  }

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

/* 내신 계산기 */

function renderPicker() {
  const box = $('picker');
  box.replaceChildren();

  SUBJECTS.forEach(name => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pick';
    btn.textContent = name;
    btn.setAttribute(
      'aria-pressed',
      String(selected.includes(name))
    );

    btn.addEventListener('click', () => {
      if (selected.includes(name)) {
        selected = selected.filter(s => s !== name);
      } else {
        selected.push(name);
      }

      btn.setAttribute(
        'aria-pressed',
        String(selected.includes(name))
      );

      renderScores();
      $('calcResult').hidden = true;
      lastCalculated = null;
    });

    box.appendChild(btn);
  });
}

function renderScores() {
  const box = $('scoreList');
  box.replaceChildren();

  if (!selected.length) {
    box.innerHTML =
      '<p class="empty">먼저 과목을 선택해 주세요.</p>';
    return;
  }

  selected.forEach(name => {
    const row = document.createElement('div');
    row.className = 'row';

    const label = document.createElement('span');
    label.className = 'name';
    label.textContent = name;

    const input = document.createElement('input');
    input.className = 'input';
    input.type = 'number';
    input.min = '0';
    input.max = '100';
    input.step = '0.1';
    input.placeholder = '점수';
    input.inputMode = 'decimal';
    input.dataset.subject = name;
    input.setAttribute('aria-label', name + ' 점수');

    row.append(label, input);
    box.appendChild(row);
  });
}

function calculate() {
  if (!selected.length) {
    toast('먼저 과목을 선택해 주세요.');
    return;
  }

  const inputs = [
    ...$('scoreList').querySelectorAll('input')
  ];

  const subjects = [];

  for (const input of inputs) {
    const score = Number(input.value);

    if (input.value.trim() === '' ||
        !Number.isFinite(score) ||
        score < 0 || score > 100) {
      toast('모든 과목에 0~100점 사이의 점수를 입력해 주세요.');
      input.focus();
      return;
    }

    subjects.push({
      name: input.dataset.subject,
      score,
      grade: gradeOf(score).label,
      point: gradeOf(score).point
    });
  }

  const avg = average(subjects.map(s => s.score));
  const points = subjects.reduce((sum, s) => sum + s.point, 0);

  lastCalculated = {
    subjects,
    avg,
    points
  };

  $('calcResult').hidden = false;
  $('calcAvg').textContent = avg.toFixed(1);
  $('calcSummary').textContent =
    `환산점수 ${points} / ${subjects.length * 5}점`;

  $('resultList').innerHTML = subjects.map(s => `
    <li>
      <span>${escapeHTML(s.name)}</span>
      <span>
        ${s.score}점
        <span class="badge">${s.grade}</span>
      </span>
    </li>
  `).join('');

  $('calcResult').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

$('calcBtn').addEventListener('click', calculate);

/* 시험 성적 저장 (DB) */

$('saveResultBtn').addEventListener('click', () => {
  if (!lastCalculated) {
    toast('먼저 점수를 계산해 주세요.');
    return;
  }

  const title = prompt(
    '시험 이름을 입력해 주세요.',
    '1학기 중간고사'
  );

  if (title === null) return;

  if (!title.trim() || title.trim().length > 30) {
    toast('시험 이름은 1~30자로 입력해 주세요.');
    return;
  }

  withBusy($('saveResultBtn'), async () => {
    const payload = lastCalculated.subjects.map(s => ({
      name: s.name,
      score: s.score
    }));

    const { error } = await db.rpc('save_exam', {
      p_title: title.trim(),
      p_subjects: payload
    });

    if (error) throw error;

    await loadRecords();
    updateDashboard();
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

      ${record.subjects.map(s => `
        <div class="record-subject">
          <span>${escapeHTML(s.name)}</span>
          <span>${s.score}점 · ${s.grade}</span>
        </div>
      `).join('')}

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
    selected = [];
    lastCalculated = null;

    ['schoolName', 'classNumber', 'studentName'].forEach(id => {
      $(id).value = '';
    });
    $('shareRanking').checked = false;

    showWelcome();
    toast('데이터가 초기화되었습니다.');
  });
});

/* 실행 */

boot();