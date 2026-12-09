// 과목 목록
const SUBJECTS = ['국어', '영어', '수학', '과학', '역사', '기술·가정', '음악', '미술', '체육', '도덕'];

// 성취평가제 기준
const GRADES = [
  { min: 90, label: 'A', point: 5 },
  { min: 80, label: 'B', point: 4 },
  { min: 70, label: 'C', point: 3 },
  { min: 60, label: 'D', point: 2 },
  { min: 0,  label: 'E', point: 1 },
];

const MAX_POINT = GRADES[0].point;
const STORAGE_KEY = 'naesin-v2';

const $ = (id) => document.getElementById(id);
let state = loadState();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 평균 숫자 카운트업
function countUp(el, to, duration = 700) {
  cancelAnimationFrame(el._raf);

  if (reduceMotion) {
    el.textContent = to.toFixed(1);
    return;
  }

  const start = performance.now();

  const tick = (now) => {
    const p = Math.min((now - start) / duration, 1);
    el.textContent = (to * (1 - Math.pow(1 - p, 4))).toFixed(1);

    if (p < 1) {
      el._raf = requestAnimationFrame(tick);
    }
  };

  el._raf = requestAnimationFrame(tick);
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (saved && Array.isArray(saved.selected)) {
      return {
        selected: saved.selected.filter((n) => SUBJECTS.includes(n)),
        scores: saved.scores && typeof saved.scores === 'object' ? saved.scores : {},
      };
    }
  } catch (e) {}

  return { selected: [], scores: {} };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function gradeOf(score) {
  return GRADES.find((g) => score >= g.min);
}

/* 1단계: 과목 선택 */
function renderPicker() {
  const box = $('picker');
  box.replaceChildren();

  SUBJECTS.forEach((name) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pick';
    btn.textContent = name;
    btn.setAttribute('aria-pressed', String(state.selected.includes(name)));

    btn.addEventListener('click', () => {
      const on = state.selected.includes(name);

      state.selected = on
        ? state.selected.filter((n) => n !== name)
        : SUBJECTS.filter((n) => n === name || state.selected.includes(n));

      btn.setAttribute('aria-pressed', String(!on));
      saveState();
      updateNextBtn();
    });

    box.append(btn);
  });

  updateNextBtn();
}

function updateNextBtn() {
  const n = state.selected.length;
  const btn = $('nextBtn');

  btn.disabled = n === 0;
  btn.textContent = n === 0 ? '과목을 골라주세요' : `${n}개 과목 선택 완료`;
}

/* 2단계: 점수 입력 */
function renderScores() {
  const box = $('scoreList');
  box.replaceChildren();

  state.selected.forEach((name) => {
    const row = document.createElement('div');
    row.className = 'row';

    const label = document.createElement('span');
    label.className = 'name';
    label.textContent = name;

    const input = document.createElement('input');
    input.className = 'input';
    input.type = 'number';
    input.inputMode = 'decimal';
    input.min = 0;
    input.max = 100;
    input.placeholder = '점수';
    input.value = state.scores[name] ?? '';
    input.setAttribute('aria-label', `${name} 점수`);

    input.addEventListener('input', () => {
      state.scores[name] = input.value;
      saveState();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') calculate();
    });

    row.append(label, input);
    box.append(row);
  });
}

function calculate() {
  const valid = state.selected
    .map((name) => ({
      name,
      score: parseFloat(state.scores[name])
    }))
    .filter((s) => !Number.isNaN(s.score) && s.score >= 0 && s.score <= 100);

  const result = $('result');
  const list = $('resultList');
  const total = $('total');

  list.replaceChildren();
  result.hidden = false;
  total.classList.remove('error');

  if (!valid.length) {
    $('avg').textContent = '-';
    total.textContent = '0~100 사이의 점수를 입력해 주세요.';
    total.classList.add('error');
    return;
  }

  const sum = valid.reduce((acc, s) => acc + s.score, 0);

  const pointSum = valid.reduce(
    (acc, s) => acc + gradeOf(s.score).point,
    0
  );

  // 평균 카운트업 적용
  countUp($('avg'), sum / valid.length);

  total.textContent = `환산점수 ${pointSum} / ${valid.length * MAX_POINT}점`;

  valid.forEach((s) => {
    const li = document.createElement('li');

    const left = document.createElement('span');
    left.textContent = s.name;

    const right = document.createElement('span');
    right.className = 'right';

    const num = document.createElement('span');
    num.textContent = `${s.score}점`;

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = gradeOf(s.score).label;

    right.append(num, badge);
    li.append(left, right);
    list.append(li);
  });

  result.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

/* 화면 전환 */
function showStep(step) {
  $('stepSelect').hidden = step !== 'select';
  $('stepInput').hidden = step !== 'input';
  window.scrollTo(0, 0);
}

$('nextBtn').addEventListener('click', () => {
  if (!state.selected.length) return;

  $('result').hidden = true;
  renderScores();
  showStep('input');
});

$('backBtn').addEventListener('click', () => showStep('select'));
$('calcBtn').addEventListener('click', calculate);

renderPicker();