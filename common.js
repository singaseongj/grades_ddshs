// index.html(학생별 화면)과 data/all_students.html(전체학생 분석)이 함께 쓰는 설정과 함수.
// 두 화면의 등수·등급이 서로 달라지지 않도록 과목, 가중치, 제외 명단은 이 파일에서만 고친다.

const STORAGE_KEY = 'grades:studentDataset';
const EXAM_STEPS = [
  { key: 'semester1', label: '1학기', prefix: 'S1_' },
  { key: 'semester2', label: '2학기', prefix: 'S2_' }
];
const TERM_SUBJECTS = {
  semester1: ['공통수학1','공통수학2','통합과학1','통합과학2','융합탐구','정보과학','공통국어1','공통영어1','통합사회1'],
  semester2: ['대수','미적분','역학과 에너지','화학','생명과학','지구과학','공통국어2','공통영어2','통합사회2']
};
const SUBJECTS = [...TERM_SUBJECTS.semester1, ...TERM_SUBJECTS.semester2];
const SUBJECT_DISPLAY_NAMES = {
  '공통국어1': '공통국어 (1학기)',
  '공통국어2': '공통국어 (2학기)',
  '공통영어1': '공통영어 (1학기)',
  '공통영어2': '공통영어 (2학기)',
  '통합사회1': '통합사회 (1학기)',
  '통합사회2': '통합사회 (2학기)',
  '공통수학1': '공통수학1 (1학기)',
  '공통수학2': '공통수학2 (1학기)',
  '통합과학1': '통합과학1 (1학기)',
  '통합과학2': '통합과학2 (1학기)',
  '융합탐구': '융합탐구 (1학기)',
  '대수': '대수 (2학기)',
  '미적분': '미적분 (2학기)',
  '역학과 에너지': '역학과 에너지 (2학기)',
  '화학': '화학 (2학기)',
  '생명과학': '생명과학 (2학기)',
  '지구과학': '지구과학 (2학기)',
  '정보과학': '정보과학 (1학기)'
};
// 기본 가중치 = 교육과정편제표의 시수. SUBJECTS와 같은 순서.
const DEFAULT_SUBJECT_WEIGHTS = [
  3, 3, 4, 4, 3, 2, 3, 3, 3,
  3, 3, 3, 3, 3, 3, 3, 3, 3
];
const SUBJECTS_WITHOUT_GRADES = new Set(['융합탐구']);
const SCIENCE_MATH_SUBJECTS = [
  '공통수학1','공통수학2','대수','미적분','통합과학1','통합과학2',
  '역학과 에너지','화학','생명과학','지구과학','정보과학'
];
// 1~5등급 비율(%)
const GRADE_CONFIG = [10, 24, 32, 24, 10];
// 전체학생 분석과 종합성적의 등수·등급 계산에서 제외하는 학생
const EXCLUDED_STUDENT_NAMES = new Set(['정성진', '양하원']);

function toFiniteNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

// === 조정한 가중치 ===
// '전체학생 분석'에서 기본값과 다르게 바꾼 가중치만 { 과목: 가중치 }로 브라우저에 저장한다.
// 학생별 화면의 종합성적과 그래프도 이 값을 쓴다. [기본값으로 되돌리기]나 [초기화]를 누를 때까지 유지된다.
const WEIGHT_STORAGE_KEY = 'grades:adjustedWeights';

function normalizeWeightValue(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, Math.round(numeric)) : 0;
}

function loadAdjustedWeights() {
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(WEIGHT_STORAGE_KEY));
  } catch (err) {
    console.error('저장된 가중치를 불러오는 중 문제가 발생했습니다.', err);
  }
  const adjustedWeights = {};
  SUBJECTS.forEach((subject, index) => {
    if (toFiniteNumber(stored?.[subject]) === null) return;
    const weight = normalizeWeightValue(stored[subject]);
    if (weight !== DEFAULT_SUBJECT_WEIGHTS[index]) adjustedWeights[subject] = weight;
  });
  return adjustedWeights;
}

function saveAdjustedWeights(adjustedWeights) {
  try {
    if (Object.keys(adjustedWeights).length) {
      localStorage.setItem(WEIGHT_STORAGE_KEY, JSON.stringify(adjustedWeights));
    } else {
      localStorage.removeItem(WEIGHT_STORAGE_KEY);
    }
  } catch (err) {
    console.error('가중치를 저장하는 중 문제가 발생했습니다.', err);
  }
}

function resolveSubjectWeight(adjustedWeights, subjectIndex) {
  return adjustedWeights[SUBJECTS[subjectIndex]] ?? DEFAULT_SUBJECT_WEIGHTS[subjectIndex] ?? 0;
}

// 바꾼 과목마다 '과목 기본값→조정값' 형태의 설명을 만든다.
function describeAdjustedWeights(adjustedWeights) {
  return SUBJECTS
    .map((subject, index) => ({ subject, index }))
    .filter(({ subject }) => subject in adjustedWeights)
    .map(({ subject, index }) => ({ index, text: `${subject} ${DEFAULT_SUBJECT_WEIGHTS[index]}→${adjustedWeights[subject]}` }));
}

// 다른 탭에서 가중치를 바꾸거나, 브라우저의 뒤로 가기로 돌아온 화면은 저절로 다시 계산되지 않으므로 알려준다.
function onWeightsChangedElsewhere(callback) {
  window.addEventListener('storage', event => {
    if (event.key === WEIGHT_STORAGE_KEY || event.key === null) callback();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) callback();
  });
}

// === 예전 버전이 브라우저에 저장한 데이터 읽기 ===
// 2026년 5월 이전 버전은 정보과학을 2학기 과목(지구과학 다음)으로 저장해, 그 뒤 과목들의 칸이 지금과 다르다.
// 지금은 학생마다 layoutVersion을 함께 저장하므로, 그 값이 없는 데이터만 예전 순서인지 확인한다.
const DATASET_LAYOUT_VERSION = 2;
const LEGACY_SUBJECTS = [
  '공통수학1','공통수학2','통합과학1','통합과학2','융합탐구','공통국어1','공통영어1','통합사회1',
  '대수','미적분','역학과 에너지','화학','생명과학','지구과학','정보과학','공통국어2','공통영어2','통합사회2'
];

function usesLegacySubjectOrder(students) {
  if (students.some(info => Number(info?.layoutVersion) >= DATASET_LAYOUT_VERSION)) return false;
  const hasScore = (info, termKey, index) => toFiniteNumber(info?.[termKey]?.[index]) !== null;

  // 같은 칸이 지금은 1학기 통합사회1, 예전에는 2학기 대수였다. 한 명이라도 점수가 있으면 순서를 확정할 수 있다.
  const sharedIndex = SUBJECTS.indexOf('통합사회1');
  if (students.some(info => hasScore(info, 'semester1', sharedIndex))) return false;
  if (students.some(info => hasScore(info, 'semester2', sharedIndex))) return true;

  // 그 칸이 모두 비어 있으면, 예전 순서의 1학기 마지막 세 과목이 모두 채워진 학생이 있는지로 판단한다.
  const legacyTail = ['공통국어1','공통영어1','통합사회1'].map(subject => LEGACY_SUBJECTS.indexOf(subject));
  return students.some(info => legacyTail.every(index => hasScore(info, 'semester1', index)));
}

// 저장된 데이터를 지금의 과목 순서로 맞춘다. 학생 한 명이 아니라 데이터 전체를 보고 판단하므로,
// 일부 과목 점수가 빈 학생의 점수가 다른 과목으로 밀리지 않는다. 읽을 수 없는 데이터면 null을 돌려준다.
function normalizeDatasetLayout(dataset) {
  if (!dataset || typeof dataset !== 'object') return null;
  const students = Object.values(dataset);

  // 2025년 9월 시험판은 과목 수가 달라 칸과 과목을 짝지을 수 없다. 틀린 점수를 보여주지 않고 다시 업로드하게 한다.
  const hasUnknownLayout = students.some(info => EXAM_STEPS.some(({ key }) =>
    Array.isArray(info?.[key]) && info[key].length !== SUBJECTS.length));
  if (hasUnknownLayout) return null;

  const isLegacy = usesLegacySubjectOrder(students);
  const storedSubjects = isLegacy ? LEGACY_SUBJECTS : SUBJECTS;

  const normalized = {};
  Object.entries(dataset).forEach(([key, info]) => {
    const readScore = (termKey, subject) => toFiniteNumber(info?.[termKey]?.[storedSubjects.indexOf(subject)]);
    const buildTerm = termKey => SUBJECTS.map(subject => {
      if (!TERM_SUBJECTS[termKey].includes(subject)) return null;
      if (isLegacy && subject === '정보과학') return readScore('semester2', subject);
      return readScore(termKey, subject);
    });
    normalized[key] = { ...info, semester1: buildTerm('semester1'), semester2: buildTerm('semester2') };
  });
  return normalized;
}
