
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

const KEY = 'grade-platform-v1';

const $ = id => document.getElementById(id);

let state = loadData();
let selected = [];
let lastCalculated = null;

function loadData() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data && data.profile && Array.isArray(data.records)) {
      return data;
    }
  } catch (e) {}

  return {
    profile: null,
    records: []
  };
}

function saveData() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    toast('저장 공간이 부족합니다.');
  }
}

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

/* 시작 및 프로필 */

function initialize() {
  if (state.profile) {
    showDashboard();
  } else {
    showWelcome();
  }
}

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

$('startBtn').addEventListener('click', () => {
  const grade = $('grade').value;
  const classNumber = Number($('classNumber').value);
  const name = $('studentName').value.trim();

  if (!name || !Number.isInteger(classNumber) ||
      classNumber < 1 || classNumber > 30) {
    toast('이름과 올바른 반을 입력해 주세요.');
    return;
  }

  state.profile = {
    grade,
    classNumber,
    name
  };

  saveData();
  showDashboard();
  toast('내신 관리 공간이 만들어졌어요!');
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
    `MIDDLE SCHOOL ${p.grade} · ${p.classNumber} CLASS`;

  $('dashboardAvg').textContent =
    records.length ? avg.toFixed(1) : '--';

  $('dashboardCount').textContent =
    records.length
      ? `총 ${records.length}회의 시험 기록`
      : '아직 등록된 시험이 없어요.';

  $('dashboardGrade').textContent =
    records.length ? gradeOf(avg).label + 등급 : '-';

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

  if (!VIEWS.includes(page)) return;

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

/* 시험 성적 저장 */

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

  if (!title.trim()) {
    toast('시험 이름을 입력해 주세요.');
    return;
  }

  const record = {
    id: Date.now(),
    title: title.trim(),
    date: new Date().toLocaleDateString('ko-KR'),
    subjects: lastCalculated.subjects.map(s => ({ ...s }))
  };

  state.records.push(record);
  saveData();

  updateDashboard();
  toast('시험 성적이 저장되었습니다!');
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

/* 학급 순위 */

function renderRanking() {
  const p = state.profile;

  $('rankGrade').textContent = `중학교 ${p.grade}학년`;
  $('rankClass').textContent = `${p.classNumber}반`;
  $('rankPeople').textContent = '서버 연결 전';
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
        <button class="delete-btn" data-delete="${record.id}">
          기록 삭제
        </button>
      </div>
    </article>
  `).join('');
}

$('recordList').addEventListener('click', e => {
  const btn = e.target.closest('[data-delete]');
  if (!btn) return;

  const id = Number(btn.dataset.delete);

  if (!confirm('이 시험 기록을 삭제할까요?')) return;

  state.records = state.records.filter(r => r.id !== id);
  saveData();

  renderRecords();
  updateDashboard();
  toast('기록이 삭제되었습니다.');
});

/* 프로필 */

function renderProfile() {
  const p = state.profile;

  $('avatar').textContent = p.name.charAt(0);
  $('profileDisplayName').textContent = p.name;
  $('profileDisplayClass').textContent =
    `중학교 ${p.grade}학년 · ${p.classNumber}반`;

  $('editGrade').value = p.grade;
  $('editClass').value = p.classNumber;
  $('editName').value = p.name;
}

$('updateProfileBtn').addEventListener('click', () => {
  const grade = $('editGrade').value;
  const classNumber = Number($('editClass').value);
  const name = $('editName').value.trim();

  if (!name || !Number.isInteger(classNumber) ||
      classNumber < 1 || classNumber > 30) {
    toast('이름과 올바른 반을 입력해 주세요.');
    return;
  }

  state.profile = {
    grade,
    classNumber,
    name
  };

  saveData();
  updateDashboard();
  renderProfile();

  toast('프로필이 수정되었습니다.');
});

/* 전체 데이터 초기화 */

$('resetBtn').addEventListener('click', () => {
  const ok = confirm(
    '프로필과 모든 시험 기록이 삭제됩니다. 계속할까요?'
  );

  if (!ok) return;

  localStorage.removeItem(KEY);

  state = {
    profile: null,
    records: []
  };

  selected = [];
  lastCalculated = null;

  showWelcome();
  toast('데이터가 초기화되었습니다.');
});

/* 실행 */

initialize();
