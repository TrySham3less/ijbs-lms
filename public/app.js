const app = document.querySelector('#app');

function getApiBase() {
  const { protocol, hostname, port } = window.location;
  if (protocol === 'file:') {
    return 'http://localhost:3000';
  }
  const onLocalDevPreview = ['localhost', '127.0.0.1'].includes(hostname) && port && port !== '3000';
  if (onLocalDevPreview) {
    return 'http://localhost:3000';
  }
  return '';
}

const API_BASE = getApiBase();

const state = {
  user: JSON.parse(localStorage.getItem('courseblue:user') || 'null'),
  data: null,
  publicData: null,
  view: window.location.hash.replace('#', '') || localStorage.getItem('courseblue:view') || 'catalog',
  filters: {
    query: '',
    departmentId: '',
    profession: '',
    categoryId: ''
  },
  selectedQuiz: null,
  selectedAttempt: null,
  selectedLesson: null,
  selectedQuizForEdit: null,
  selectedCourseForEdit: null,
  selectedLessonForEdit: null,
  selectedCourseLessonsEditId: null,
  adminTab: 'overview',
  toast: '',
  reportPages: {
    employees: 1,
    matrix: 1,
    certificates: 1,
    audit: 1
  }
};

const REPORT_PAGE_SIZE = 10;

const formatNames = {
  'moodle-course': 'Курс Moodle',
  scorm: 'SCORM-модуль',
  'quiz-first': 'Сначала тест',
  mixed: 'Смешанный формат'
};

const roleNames = {
  admin: 'Администратор',
  hr: 'HR',
  manager: 'Руководитель',
  employee: 'Сотрудник'
};

const statusNames = {
  assigned: 'Назначено',
  in_progress: 'В процессе',
  completed: 'Завершено'
};

const statusClass = {
  assigned: 'badge neutral',
  in_progress: 'badge warning',
  completed: 'badge success'
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value));
}

function paginateItems(items, page, pageSize = REPORT_PAGE_SIZE) {
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const start = (safePage - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    pageCount,
    total,
    pageSize,
    hasPrev: safePage > 1,
    hasNext: safePage < pageCount
  };
}

function paginationBar(key, meta) {
  if (meta.total <= meta.pageSize) return '';

  return `
    <nav class="pagination" aria-label="Навигация по страницам">
      <button class="ghost small pagination-btn" type="button" ${meta.hasPrev ? '' : 'disabled'} onclick="setReportPage('${key}', ${meta.page - 1})">← Назад</button>
      <span class="pagination-info">${meta.page} / ${meta.pageCount}</span>
      <button class="ghost small pagination-btn" type="button" ${meta.hasNext ? '' : 'disabled'} onclick="setReportPage('${key}', ${meta.page + 1})">Вперёд →</button>
    </nav>
  `;
}

function setReportPage(key, page) {
  if (!state.reportPages[key]) {
    state.reportPages[key] = 1;
  }
  state.reportPages[key] = Math.max(1, page);
  render();
}

function activeData() {
  return state.data || state.publicData;
}

function canManage() {
  return state.user?.role === 'admin';
}

function canViewReports() {
  return ['admin', 'hr', 'manager'].includes(state.user?.role);
}

function canAdminister() {
  return state.user?.role === 'admin';
}

function getDepartment(id) {
  return activeData()?.departments.find((item) => item.id === id)?.name || 'Без отдела';
}

function getCategory(id) {
  return activeData()?.categories.find((item) => item.id === id)?.name || 'Без категории';
}

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
}

function courseDepartments(course) {
  return Array.isArray(course.targetDepartments) ? course.targetDepartments : [];
}

function courseProfessions(course) {
  return Array.isArray(course.professions) ? course.professions : [];
}

let filterTimeout;
function updateCatalogFilter(name, value) {
  state.filters[name] = value;
  clearTimeout(filterTimeout);
  filterTimeout = setTimeout(() => {
    render();
  }, 300);
}

function resetCatalogFilters() {
  state.filters = {
    query: '',
    departmentId: '',
    profession: '',
    categoryId: ''
  };
  render();
}

function toast(message) {
  state.toast = message;
  render();
  setTimeout(() => {
    state.toast = '';
    render();
  }, 3000);
}

async function api(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(state.user ? { 'X-User-Id': state.user.id } : {}),
        ...(options.headers || {})
      }
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Сервер вернул некорректный формат. Откройте приложение через http://localhost:3000');
    }

    let payload;
    try {
      payload = await response.json();
    } catch (e) {
      throw new Error('Ошибка парсинга ответа сервера');
    }

    if (!response.ok) {
      const errorMsg = payload?.error || `Ошибка ${response.status}`;
      throw new Error(errorMsg);
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Сервер не отвечает. Убедитесь что запущен: node server.js');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function downloadCsv(path, filename) {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: {
        ...(state.user ? { 'X-User-Id': state.user.id } : {})
      }
    });
    if (!response.ok) {
      const payload = await response.json();
      throw new Error(payload.error || 'Ошибка выгрузки');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    await refresh();
    toast('Файл выгружен');
  } catch (error) {
    toast(error.message);
  }
}

function setView(view) {
  state.view = view;
  localStorage.setItem('courseblue:view', view);
  if (window.location.hash !== `#${view}`) {
    window.location.hash = view;
  }
  render();
}

function setAdminTab(tab) {
  state.adminTab = tab;
  render();
}

async function loadPublicCatalog() {
  state.publicData = await api('/api/public');
}

async function refresh() {
  if (!state.user) {
    await loadPublicCatalog();
    render();
    return;
  }

  try {
    state.data = await api('/api/dashboard');
    state.user = state.data.me;
    localStorage.setItem('courseblue:user', JSON.stringify(state.user));
  } catch (error) {
    localStorage.removeItem('courseblue:user');
    state.user = null;
    state.data = null;
    state.view = 'catalog';
    await loadPublicCatalog();
    toast(error.message);
    return;
  }
  render();
}

async function login(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);

  try {
    const payload = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        email: form.get('email'),
        password: form.get('password')
      })
    });
    state.user = payload.user;
    state.data = payload.dashboard;
    localStorage.setItem('courseblue:user', JSON.stringify(state.user));
    setView('cabinet');
    toast(`Вы вошли как ${state.user.name}`);
  } catch (error) {
    toast(error.message);
  }
}

async function register(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);

  try {
    const payload = await api('/api/register', {
      method: 'POST',
      body: JSON.stringify({
        name: form.get('name'),
        email: form.get('email'),
        password: form.get('password'),
        position: form.get('position'),
        departmentId: form.get('departmentId')
      })
    });
    state.user = payload.user;
    state.data = payload.dashboard;
    localStorage.setItem('courseblue:user', JSON.stringify(state.user));
    setView('cabinet');
    toast('Регистрация завершена. Обязательные курсы уже назначены.');
  } catch (error) {
    toast(error.message);
  }
}

function logout() {
  localStorage.removeItem('courseblue:user');
  state.user = null;
  state.data = null;
  state.view = 'catalog';
  loadPublicCatalog().then(() => {
    setView('catalog');
    toast('Вы вышли из системы');
  });
}

async function createCourse(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const payload = await api('/api/courses', {
      method: 'POST',
      body: JSON.stringify({
        title: form.get('title'),
        categoryId: form.get('categoryId'),
        format: form.get('format'),
        durationHours: form.get('durationHours'),
        required: form.get('required') === 'on',
        audience: form.get('audience'),
        description: form.get('description'),
        moodleRef: form.get('moodleRef'),
        competencies: String(form.get('competencies') || '').split(',').map((item) => item.trim()).filter(Boolean)
      })
    });
    state.data = payload.dashboard;
    toast('Курс добавлен');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function createEnrollment(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const payload = await api('/api/enrollments', {
      method: 'POST',
      body: JSON.stringify({
        userId: form.get('userId'),
        courseId: form.get('courseId'),
        dueDate: form.get('dueDate')
      })
    });
    state.data = payload.dashboard;
    toast('Обучение назначено');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function uploadProfilePhoto(file) {
  if (!file) {
    return;
  }
  if (!file.type.startsWith('image/')) {
    toast('Выберите файл изображения');
    return;
  }
  if (file.size > 600 * 1024) {
    toast('Фото должно быть не больше 600 КБ');
    return;
  }

  try {
    const photoData = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(file);
    });
    const payload = await api('/api/profile/photo', {
      method: 'PATCH',
      body: JSON.stringify({ photoData })
    });
    state.user = payload.user;
    state.data = payload.dashboard;
    localStorage.setItem('courseblue:user', JSON.stringify(state.user));
    toast('Фото профиля обновлено');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function updateProgress(enrollmentId, progress) {
  if (!state.user) {
    setView('register');
    toast('Сначала зарегистрируйтесь, потом можно проходить курсы');
    return;
  }

  try {
    const payload = await api(`/api/enrollments/${enrollmentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ progress })
    });
    state.data = payload.dashboard;
    toast(progress >= 100 ? 'Курс завершен, сертификат создан' : 'Прогресс обновлен');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function submitQuiz(event, quizId, enrollmentId) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const answers = {};
  for (const [key, value] of form.entries()) {
    answers[key] = value;
  }

  try {
    const payload = await api('/api/attempts', {
      method: 'POST',
      body: JSON.stringify({ quizId, enrollmentId, answers })
    });
    state.data = payload.dashboard;
    
    // Store answers for detailed view
    const attempt = payload.attempt;
    const quiz = state.data.quizzes.find((q) => q.id === quizId);
    state.selectedAttempt = { attempt, quiz, userAnswers: answers };
    
    toast(`Результат теста: ${payload.attempt.score}%`);
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function createQuiz(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const payload = await api('/api/quizzes', {
      method: 'POST',
      body: JSON.stringify({
        courseId: form.get('courseId'),
        title: form.get('title'),
        passScore: form.get('passScore')
      })
    });
    state.data = payload.dashboard;
    state.selectedQuizForEdit = payload.quiz.id;
    toast('Тест создан. Теперь добавьте вопросы.');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function deleteQuiz(quizId) {
  if (!confirm('Вы уверены, что хотите удалить этот тест? Это действие не может быть отменено.')) {
    return;
  }
  try {
    const payload = await api(`/api/quizzes/${quizId}`, {
      method: 'DELETE'
    });
    state.data = payload.dashboard;
    state.selectedQuizForEdit = null;
    toast('Тест удален');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function addQuestion(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const quizId = state.selectedQuizForEdit;
  if (!quizId) {
    toast('Сначала создайте тест');
    return;
  }
  try {
    const options = [];
    for (let i = 1; i <= 4; i++) {
      const val = form.get(`option-${i}`);
      if (val && val.trim()) {
        options.push(val.trim());
      }
    }
    const answer = form.get('answer');
    const text = form.get('text');
    
    if (!text || !text.trim()) {
      toast('Введите текст вопроса');
      return;
    }
    if (options.length < 2) {
      toast('Необходимо минимум 2 варианта ответа');
      return;
    }
    if (!answer || !answer.trim()) {
      toast('Выберите правильный ответ');
      return;
    }
    if (!options.includes(answer.trim())) {
      toast('Правильный ответ должен совпадать ровно с одним из введённых вариантов');
      return;
    }
    
    const payload = await api(`/api/quizzes/${quizId}/questions`, {
      method: 'POST',
      body: JSON.stringify({
        text: text.trim(),
        options: options,
        answer: answer.trim()
      })
    });
    state.data = payload.dashboard;
    state.selectedQuizForEdit = quizId;
    toast('Вопрос добавлен успешно');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function deleteQuestion(quizId, questionId) {
  if (!confirm('Удалить вопрос?')) return;
  try {
    const payload = await api(`/api/quizzes/${quizId}/questions/${questionId}`, {
      method: 'DELETE'
    });
    state.data = payload.dashboard;
    toast('Вопрос удален');
  } catch (error) {
    toast(error.message);
  }
}

async function editCourse(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const courseId = form.get('courseId');
  if (!courseId) {
    toast('Выберите курс для редактирования');
    return;
  }
  try {
    const competencies = String(form.get('competencies') || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    
    const payload = await api(`/api/courses/${courseId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: form.get('title'),
        description: form.get('description'),
        categoryId: form.get('categoryId'),
        durationHours: form.get('durationHours'),
        format: form.get('format'),
        audience: form.get('audience'),
        moodleRef: form.get('moodleRef'),
        competencies,
        required: form.get('required') === 'on'
      })
    });
    state.data = payload.dashboard;
    state.selectedCourseForEdit = null;
    toast('Курс отредактирован');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function deleteCourse(courseId) {
  if (!confirm('Вы уверены, что хотите удалить этот курс? Это действие не может быть отменено.')) {
    return;
  }
  try {
    const payload = await api(`/api/courses/${courseId}`, {
      method: 'DELETE'
    });
    state.data = payload.dashboard;
    state.selectedCourseForEdit = null;
    toast('Курс удален');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function createLesson(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const highlights = String(form.get('highlights') || '')
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
    
    const payload = await api('/api/lessons', {
      method: 'POST',
      body: JSON.stringify({
        courseId: form.get('courseId'),
        title: form.get('title'),
        content: form.get('content'),
        highlights: highlights,
        order: Number(form.get('order') || 1)
      })
    });
    state.data = payload.dashboard;
    state.selectedCourseLessonsEditId = form.get('courseId');
    toast('Материал добавлен');
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function editLesson(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const lessonId = form.get('lessonId');
  if (!lessonId) {
    toast('Выберите материал для редактирования');
    return;
  }
  try {
    const highlights = String(form.get('highlights') || '')
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
    
    const payload = await api(`/api/lessons/${lessonId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: form.get('title'),
        content: form.get('content'),
        highlights: highlights,
        order: Number(form.get('order') || 1)
      })
    });
    state.data = payload.dashboard;
    state.selectedLessonForEdit = null;
    toast('Материал отредактирован');
    render();
  } catch (error) {
    toast(error.message);
  }
}


function closeAttemptDetails() {
  state.selectedAttempt = null;
  render();
}


function shell(content) {
  const navItems = state.user
    ? [
        ['catalog', 'Курсы'],
        ['cabinet', 'Кабинет'],
        ['learning', 'Мое обучение'],
        ...(canViewReports() ? [['reports', 'Отчеты']] : []),
        ...(canAdminister() ? [['admin', 'Админ']] : [])
      ]
    : [
        ['catalog', 'Курсы'],
        ['login', 'Вход'],
        ['register', 'Регистрация']
      ];

  return `
    <div class="app-shell">
      <aside class="sidebar">
        <button class="logo" onclick="setView('catalog')" aria-label="ИжБС LMS">
          <span>ИБ</span>
          <strong>ИжБС LMS</strong>
        </button>
        <nav>
          ${navItems.map(([view, label]) => `
            <button class="${state.view === view ? 'active' : ''}" onclick="setView('${view}')">${label}</button>
          `).join('')}
        </nav>
        <div class="profile">
          ${state.user ? `
            <span>${escapeHtml(roleNames[state.user.role])}</span>
            <strong>${escapeHtml(state.user.name)}</strong>
            <small>${escapeHtml(state.user.position)}</small>
            <button onclick="logout()">Выйти</button>
          ` : `
            <span>Гость</span>
            <strong>Просмотр каталога</strong>
            <small>Прохождение доступно после регистрации</small>
            <button onclick="setView('register')">Зарегистрироваться</button>
          `}
        </div>
      </aside>
      <section class="workspace">
        <div class="topbar">
          <div>
            <span>ИжБС LMS</span>
            <strong>${state.user ? escapeHtml(getDepartment(state.user.departmentId)) : 'Публичный каталог'}</strong>
          </div>
          <div>
            <span>${state.user ? escapeHtml(roleNames[state.user.role]) : 'Гостевой доступ'}</span>
            <strong>${new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())}</strong>
          </div>
        </div>
        ${content}
      </section>
      ${toastTemplate()}
    </div>
  `;
}

function toastTemplate() {
  return state.toast ? `<div class="toast">${escapeHtml(state.toast)}</div>` : '';
}

function metric(label, value) {
  return `
    <article class="metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </article>
  `;
}

function renderCatalog() {
  const data = activeData();
  const professions = unique(data.courses.flatMap(courseProfessions));
  const query = normalize(state.filters.query);
  const filteredCourses = data.courses.filter((course) => {
    const departments = courseDepartments(course);
    const professionsForCourse = courseProfessions(course);
    const searchable = normalize([
      course.title,
      course.description,
      course.audience,
      getCategory(course.categoryId),
      course.competencies?.join(' '),
      departments.map(getDepartment).join(' '),
      professionsForCourse.join(' ')
    ].join(' '));

    const matchesQuery = !query || searchable.includes(query);
    const matchesDepartment = !state.filters.departmentId || departments.includes(state.filters.departmentId) || departments.length === 0;
    const matchesProfession = !state.filters.profession || professionsForCourse.includes(state.filters.profession);
    const matchesCategory = !state.filters.categoryId || course.categoryId === state.filters.categoryId;

    return matchesQuery && matchesDepartment && matchesProfession && matchesCategory;
  });
  const coursesByCategory = data.categories.map((category) => ({
    ...category,
    courses: filteredCourses.filter((course) => course.categoryId === category.id)
  })).filter((category) => category.courses.length > 0);

  return shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">ИжБС · LMS</p>
        <h1>Каталог обучения производства БПЛА</h1>
        <p class="muted">Курсы для подразделений ИжБС: производство дронов, отдел информационных систем, финансы, ОТК, конструкторское бюро и логистика.</p>
      </div>
      ${state.user ? '<button class="primary" onclick="setView(\'learning\')">Моё обучение</button>' : '<button class="primary" onclick="setView(\'register\')">Зарегистрироваться</button>'}
    </header>
    <section class="metrics">
      ${metric('Найдено', filteredCourses.length)}
      ${metric('Обязательные', data.summary?.required || data.courses.filter((course) => course.required).length)}
      ${metric('Категории', data.categories.length)}
      ${metric('Профессии', professions.length)}
    </section>
    <section class="panel catalog-filters">
      <label class="filter-search">
        Поиск по курсу, профессии или отделу
        <input value="${escapeHtml(state.filters.query)}" oninput="updateCatalogFilter('query', this.value)" placeholder="Например: оператор БПЛА, финансовый отдел, информационные системы">
      </label>
      <label>
        Отдел
        <select onchange="updateCatalogFilter('departmentId', this.value)">
          <option value="">Все отделы</option>
          ${data.departments.map((department) => `<option value="${department.id}" ${state.filters.departmentId === department.id ? 'selected' : ''}>${escapeHtml(department.name)}</option>`).join('')}
        </select>
      </label>
      <label>
        Профессия
        <select onchange="updateCatalogFilter('profession', this.value)">
          <option value="">Все профессии</option>
          ${professions.map((profession) => `<option value="${escapeHtml(profession)}" ${state.filters.profession === profession ? 'selected' : ''}>${escapeHtml(profession)}</option>`).join('')}
        </select>
      </label>
      <label>
        Категория
        <select onchange="updateCatalogFilter('categoryId', this.value)">
          <option value="">Все категории</option>
          ${data.categories.map((category) => `<option value="${category.id}" ${state.filters.categoryId === category.id ? 'selected' : ''}>${escapeHtml(category.name)}</option>`).join('')}
        </select>
      </label>
      <button class="ghost filter-reset" onclick="resetCatalogFilters()">Сбросить</button>
    </section>
    <section class="catalog-grid">
      ${filteredCourses.length ? coursesByCategory.map((category) => `
        <div class="panel category-panel">
          <div class="panel-title">
            <h2>${escapeHtml(category.name)}</h2>
            <span>${category.courses.length}</span>
          </div>
          ${category.courses.map(courseCard).join('') || emptyState('Курсы пока не добавлены')}
        </div>
      `).join('') : emptyState('Курсы по выбранным фильтрам не найдены')}
    </section>
  `);
}

function courseCard(course) {
  const enrollment = state.data?.enrollments.find((item) => item.courseId === course.id);
  const departments = courseDepartments(course);
  const professions = courseProfessions(course);
  return `
    <article class="course-card">
      <div class="course-topline">
        <span class="badge ${course.required ? 'danger' : 'neutral'}">${course.required ? 'Обязательный' : 'Рекомендуемый'}</span>
        <span>${escapeHtml(course.durationHours)} ч</span>
      </div>
      <h3>${escapeHtml(course.title)}</h3>
      <p>${escapeHtml(course.description)}</p>
      <div class="course-facts">
        <span><strong>Формат</strong>${escapeHtml(formatNames[course.format] || course.format)}</span>
        <span><strong>Длительность</strong>${escapeHtml(course.durationHours)} ч</span>
        <span><strong>Аудитория</strong>${escapeHtml(course.audience)}</span>
        <span><strong>Код</strong>${escapeHtml(course.moodleRef || 'Не задан')}</span>
      </div>
      <div class="chips">
        ${course.competencies.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}
      </div>
      <div class="course-targets">
        <span>Отделы: ${departments.length ? departments.map(getDepartment).map(escapeHtml).join(', ') : 'Все подразделения'}</span>
        <span>Профессии: ${professions.length ? professions.map(escapeHtml).join(', ') : 'Все сотрудники'}</span>
      </div>
      <div class="course-meta">
        <span>${escapeHtml(getCategory(course.categoryId))}</span>
        <span>${escapeHtml(course.moodleRef || 'Moodle ID не задан')}</span>
      </div>
      <div class="actions-row">
        ${state.user
          ? enrollment
            ? `<button class="primary small" onclick="setView('learning')">Пройти курс</button>`
            : '<button class="ghost" type="button">Курс доступен после назначения</button>'
          : `<button class="primary small" onclick="setView('register')">Зарегистрироваться для прохождения</button>`}
      </div>
    </article>
  `;
}

function renderLogin() {
  return shell(`
    <section class="auth-page">
      <form class="panel auth-panel" onsubmit="login(event)">
        <p class="eyebrow">Вход</p>
        <h1>Войти в личный кабинет</h1>
        <p class="muted">После входа откроется раздел с назначенными курсами.</p>
        <label>Email<input name="email" type="email" placeholder="email@company.local" required></label>
        <label>Пароль<input name="password" type="password" required></label>
        <button class="primary" type="submit">Войти</button>
      </form>
    </section>
  `);
}

function renderRegister() {
  const data = activeData();
  return shell(`
    <section class="auth-page">
      <form class="panel auth-panel" onsubmit="register(event)">
        <p class="eyebrow">Регистрация</p>
        <h1>Создать аккаунт сотрудника</h1>
        <p class="muted">После регистрации обязательные курсы назначатся автоматически.</p>
        <label>ФИО<input name="name" placeholder="Иван Петров" required></label>
        <label>Email<input name="email" type="email" placeholder="ivan@company.local" required></label>
        <label>Пароль<input name="password" type="password" minlength="4" required></label>
        <label>Должность<input name="position" value="Сотрудник"></label>
        <label>
          Отдел
          <select name="departmentId" required>
            ${data.departments.map((department) => `<option value="${department.id}">${escapeHtml(department.name)}</option>`).join('')}
          </select>
        </label>
        <button class="primary" type="submit">Зарегистрироваться</button>
      </form>
    </section>
  `);
}

function renderDashboard() {
  const { summary, announcements } = state.data;
  return shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">Панель управления</p>
        <h1>Контроль обучения персонала</h1>
      </div>
      <button class="ghost" onclick="refresh()">Обновить</button>
    </header>
    <section class="metrics">
      ${metric('Сотрудники', summary.employees)}
      ${metric('Курсы', summary.courses)}
      ${metric('Средний прогресс', `${summary.averageProgress}%`)}
      ${metric('Обязательное обучение', `${summary.compliance}%`)}
      ${metric('Просрочено', summary.overdue)}
      ${metric('Сертификаты', summary.certificates)}
    </section>
    <section class="two-column">
      <div class="panel">
        <div class="panel-title"><h2>Активные назначения</h2><span>${state.data.enrollments.length}</span></div>
        ${state.data.enrollments.slice(0, 5).map(enrollmentCard).join('') || emptyState('Назначений пока нет')}
      </div>
      <div class="panel">
        <div class="panel-title"><h2>Объявления</h2><span>${announcements.length}</span></div>
        ${announcements.map((item) => `
          <article class="announcement">
            <strong>${escapeHtml(item.title)}</strong>
            <p>${escapeHtml(item.text)}</p>
            <small>${formatDate(item.createdAt)}</small>
          </article>
        `).join('')}
      </div>
    </section>
  `);
}

function renderLearning() {
  const learningEnrollments = canAdminister()
    ? state.data.enrollments
    : state.data.enrollments.filter((item) => item.userId === state.user.id);
  const inProgress = learningEnrollments.filter((item) => item.status !== 'completed').length;
  const completed = learningEnrollments.filter((item) => item.status === 'completed').length;

  return shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">Учебный план</p>
        <h1>${canManage() ? 'Назначения и прохождение' : 'Моё обучение'}</h1>
        <p class="muted">Изучите материалы курса, затем пройдите итоговый тест. Сертификат выдаётся автоматически.</p>
      </div>
      ${!canManage() ? '<button class="ghost" onclick="setView(\'catalog\')">Каталог курсов</button>' : ''}
    </header>
    <section class="metrics metrics-compact">
      ${metric('Назначено', learningEnrollments.length)}
      ${metric('В процессе', inProgress)}
      ${metric('Завершено', completed)}
      ${metric('Просрочено', learningEnrollments.filter((item) => item.status !== 'completed' && new Date(item.dueDate) < new Date()).length)}
    </section>
    <section class="learning-list">
      ${learningEnrollments.length ? learningEnrollments.map(enrollmentCard).join('') : emptyState('Назначений пока нет. Обратитесь в HR или зарегистрируйтесь для получения обязательных курсов.')}
    </section>
    ${state.selectedLesson ? lessonModal() : ''}
    ${state.selectedQuiz ? quizModal() : ''}
    ${state.selectedAttempt ? attemptDetailsModal() : ''}
  `);
}

function userInitials(user) {
  return String(user?.name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'П';
}

function profilePhotoBlock() {
  const photo = state.user.photoData;
  return `
    <div class="profile-photo-card">
      <div class="profile-photo">
        ${photo ? `<img src="${escapeHtml(photo)}" alt="Фото профиля">` : `<span>${escapeHtml(userInitials(state.user))}</span>`}
      </div>
      <div class="profile-photo-actions">
        <strong>${escapeHtml(state.user.name)}</strong>
        <small>${escapeHtml(roleNames[state.user.role])} · ${escapeHtml(getDepartment(state.user.departmentId))}</small>
        <input id="profilePhotoInput" type="file" accept="image/png,image/jpeg,image/webp" onchange="uploadProfilePhoto(this.files[0])" hidden>
        <button class="ghost" type="button" onclick="document.getElementById('profilePhotoInput').click()">Добавить фото</button>
      </div>
    </div>
  `;
}

function renderCabinet() {
  const myEnrollments = state.data.allEnrollments.filter((item) => item.userId === state.user.id);
  const myCertificates = state.data.certificates.filter((item) => item.userId === state.user.id);
  const completed = myEnrollments.filter((item) => item.status === 'completed').length;
  const averageProgress = Math.round(
    myEnrollments.reduce((sum, item) => sum + item.progress, 0) / Math.max(myEnrollments.length, 1)
  );

  return shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">Личный кабинет</p>
        <h1>${escapeHtml(state.user.name)}</h1>
        <p class="muted">${escapeHtml(state.user.position)} · ${escapeHtml(getDepartment(state.user.departmentId))}</p>
      </div>
      <button class="ghost" onclick="setView('learning')">Перейти к обучению</button>
    </header>
    ${profilePhotoBlock()}
    <section class="metrics">
      ${metric('Назначено курсов', myEnrollments.length)}
      ${metric('Завершено', completed)}
      ${metric('Средний прогресс', `${averageProgress}%`)}
      ${metric('Сертификаты', myCertificates.length)}
    </section>
    <section class="two-column">
      <div class="panel">
        <div class="panel-title"><h2>Моя ведомость прохождения</h2><span>${myEnrollments.length}</span></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Курс</th><th>Статус</th><th>Прогресс</th><th>Срок</th><th>Балл</th></tr>
            </thead>
            <tbody>
              ${myEnrollments.map((item) => `
                <tr class="clickable-row" onclick="setView('learning')">
                  <td>${escapeHtml(item.course?.title)}</td>
                  <td><span class="${statusClass[item.status]}">${statusNames[item.status]}</span></td>
                  <td>${item.progress}%</td>
                  <td>${formatDate(item.dueDate)}</td>
                  <td>${item.score ?? '-'}</td>
                </tr>
              `).join('') || '<tr><td colspan="5">Назначений пока нет</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
      <div class="panel">
        <div class="panel-title"><h2>Мои сертификаты</h2><span>${myCertificates.length}</span></div>
        ${myCertificates.length ? myCertificates.map(certificateCard).join('') : emptyState('Сертификаты появятся после завершения курсов')}
      </div>
    </section>
  `);
}

function enrollmentCard(item) {
  const quiz = state.data.quizzes.find((entry) => entry.courseId === item.course.id);
  const lessons = state.data.lessons.filter((l) => l.courseId === item.course.id).sort((a, b) => a.order - b.order);
  const firstLesson = lessons.length > 0 ? lessons[0] : null;
  const overdue = item.status !== 'completed' && new Date(item.dueDate) < new Date();
  const lessonLabel = lessons.length
    ? `${lessons.length} ${lessons.length === 1 ? 'урок' : lessons.length < 5 ? 'урока' : 'уроков'}`
    : 'Материалы не добавлены';
  const steps = [
    lessons.length ? 'Материалы' : null,
    quiz ? 'Тест' : null,
    'Сертификат'
  ].filter(Boolean);

  const metaParts = [
    canManage() ? escapeHtml(item.user?.name || state.user.name) : null,
    escapeHtml(getDepartment(item.user?.departmentId || state.user.departmentId)),
    `срок ${formatDate(item.dueDate)}`,
    lessonLabel
  ].filter(Boolean);

  return `
    <article class="enrollment-card ${overdue ? 'enrollment-overdue' : ''} ${item.status === 'completed' ? 'enrollment-completed' : ''}">
      <div class="enrollment-accent" aria-hidden="true"></div>
      <div class="enrollment-main">
        <div class="enrollment-body">
          <div class="course-topline enrollment-topline">
            <span class="${statusClass[item.status]}">${statusNames[item.status]}</span>
            <div class="badge-group">
              ${item.course.required ? '<span class="badge danger">Обязательный</span>' : ''}
              ${overdue ? '<span class="badge danger">Просрочено</span>' : ''}
            </div>
          </div>
          <h3>${escapeHtml(item.course.title)}</h3>
          <p class="enrollment-desc">${escapeHtml(item.course.description)}</p>
          <div class="enrollment-meta">
            ${metaParts.map((part) => `<span>${part}</span>`).join('')}
          </div>
          <div class="course-steps">
            ${steps.map((step, index) => {
              const done = (step === 'Материалы' && item.progress >= 50) ||
                (step === 'Тест' && item.score !== null) ||
                (step === 'Сертификат' && item.status === 'completed');
              const active = !done && (index === 0 || steps.slice(0, index).every((s) =>
                (s === 'Материалы' && item.progress >= 50) ||
                (s === 'Тест' && item.score !== null)
              ));
              return `<span class="course-step ${done ? 'done' : active ? 'active' : ''}">${escapeHtml(step)}</span>`;
            }).join('')}
          </div>
        </div>
        <div class="progress-box enrollment-progress">
          <div class="progress-ring" style="--progress: ${item.progress}">
            <span class="progress-ring-value">${item.progress}%</span>
          </div>
          <div class="progress enrollment-progress-bar">
            <span style="width:${item.progress}%"></span>
          </div>
        </div>
      </div>
      <div class="actions-row enrollment-actions">
        ${canManage() ? `
          <button class="ghost" onclick="updateProgress('${item.id}', ${Math.min(item.progress + 25, 100)})">+25%</button>
          <button class="ghost" onclick="updateProgress('${item.id}', 100)">Завершить</button>
        ` : ''}
        ${firstLesson ? `<button class="primary small" onclick="openLesson('${item.course.id}', '${firstLesson.id}')">📚 Изучить материал</button>` : ''}
        ${quiz ? `<button class="${item.progress >= 50 || !firstLesson ? 'primary' : 'ghost'} small" onclick="openQuiz('${quiz.id}', '${item.id}')">✅ Пройти тест</button>` : ''}
      </div>
    </article>
  `;
}

function renderReports() {
  if (!canViewReports()) {
    return shell(emptyState('Недостаточно прав для просмотра отчетов'));
  }

  const isManager = state.user.role === 'manager';
  const rows = (state.data.allEnrollments || state.data.enrollments)
    .filter((item) => !isManager || item.user?.departmentId === state.user.departmentId);
  const visibleEmployees = state.data.users
    .filter((user) => user.role === 'employee')
    .filter((user) => !isManager || user.departmentId === state.user.departmentId);
  const visibleEmployeeIds = new Set(visibleEmployees.map((user) => user.id));
  const certificates = state.data.certificates
    .filter((certificate) => !isManager || visibleEmployeeIds.has(certificate.userId));
  const reportScope = state.user.role === 'manager'
    ? `Отдел: ${getDepartment(state.user.departmentId)}`
    : 'Все подразделения ИжБС';
  const employeeRows = visibleEmployees.map((user) => {
    const userRows = rows.filter((item) => item.userId === user.id);
    const completed = userRows.filter((item) => item.status === 'completed').length;
    const average = Math.round(userRows.reduce((sum, item) => sum + item.progress, 0) / Math.max(userRows.length, 1));
    return { user, total: userRows.length, completed, average };
  });

  const employeesPage = paginateItems(employeeRows, state.reportPages.employees);
  state.reportPages.employees = employeesPage.page;

  const matrixPage = paginateItems(rows, state.reportPages.matrix);
  state.reportPages.matrix = matrixPage.page;

  const certificatesPage = paginateItems(certificates, state.reportPages.certificates);
  state.reportPages.certificates = certificatesPage.page;

  const auditPage = isManager
    ? null
    : paginateItems(state.data.auditLog || [], state.reportPages.audit);
  if (auditPage) {
    state.reportPages.audit = auditPage.page;
  }

  return shell(`
    <header class="page-header">
      <div>
        <p class="eyebrow">Аналитика</p>
        <h1>Отчеты по обучению</h1>
        <p class="muted">${escapeHtml(reportScope)}</p>
      </div>
      <div class="header-actions">
        <button class="ghost" onclick="downloadCsv('/api/export/enrollments', 'ijbs-enrollments.csv')">Экспорт прохождения</button>
        <button class="ghost" onclick="downloadCsv('/api/export/certificates', 'ijbs-certificates.csv')">Экспорт сертификатов</button>
      </div>
    </header>
    <section class="panel">
      <div class="panel-title"><h2>Сводка по сотрудникам</h2><span>${employeeRows.length}</span></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Сотрудник</th><th>Отдел</th><th>Должность</th><th>Курсов</th><th>Завершено</th><th>Средний прогресс</th></tr>
          </thead>
          <tbody>
            ${employeesPage.items.map((item) => `
              <tr>
                <td>${escapeHtml(item.user.name)}</td>
                <td>${escapeHtml(getDepartment(item.user.departmentId))}</td>
                <td>${escapeHtml(item.user.position)}</td>
                <td>${item.total}</td>
                <td>${item.completed}</td>
                <td>${item.average}%</td>
              </tr>
            `).join('') || '<tr><td colspan="6">Сотрудников в области отчета нет</td></tr>'}
          </tbody>
        </table>
      </div>
      ${paginationBar('employees', employeesPage)}
    </section>
    <section class="panel">
      <div class="panel-title"><h2>Матрица прохождения</h2><span>${rows.length}</span></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Сотрудник</th><th>Отдел</th><th>Курс</th><th>Статус</th><th>Прогресс</th><th>Срок</th><th>Балл</th></tr>
          </thead>
          <tbody>
            ${matrixPage.items.map((item) => `
              <tr>
                <td>${escapeHtml(item.user?.name)}</td>
                <td>${escapeHtml(getDepartment(item.user?.departmentId))}</td>
                <td>${escapeHtml(item.course?.title)}</td>
                <td><span class="${statusClass[item.status]}">${statusNames[item.status]}</span></td>
                <td>${item.progress}%</td>
                <td>${formatDate(item.dueDate)}</td>
                <td>${item.score ?? '-'}</td>
              </tr>
            `).join('') || '<tr><td colspan="7">Назначений в области отчета нет</td></tr>'}
          </tbody>
        </table>
      </div>
      ${paginationBar('matrix', matrixPage)}
    </section>
    <section class="panel">
      <div class="panel-title"><h2>Реестр сертификатов</h2><span>${certificates.length}</span></div>
      ${certificatesPage.items.length ? certificatesPage.items.map((certificate) => certificateCard(certificate)).join('') : emptyState('Сертификаты появятся после завершения курсов')}
      ${paginationBar('certificates', certificatesPage)}
    </section>
    ${auditPage ? `
    <section class="panel">
      <div class="panel-title"><h2>Журнал действий</h2><span>${auditPage.total}</span></div>
      <div class="audit-list">
        ${auditPage.items.map((entry) => `
          <article class="audit-row">
            <div>
              <strong>${escapeHtml(entry.actorName)}</strong>
              <span>${escapeHtml(entry.message || entry.action)}</span>
            </div>
            <small>${escapeHtml(entry.action)} · ${formatDate(entry.createdAt)}</small>
          </article>
        `).join('') || emptyState('Действий пока нет')}
      </div>
      ${paginationBar('audit', auditPage)}
    </section>
    ` : ''}
  `);
}

function certificateCard(certificate) {
  const user = state.data.users.find((item) => item.id === certificate.userId) || state.user;
  const course = state.data.courses.find((item) => item.id === certificate.courseId);
  return `
    <article class="certificate">
      <strong>${escapeHtml(certificate.number)}</strong>
      <span>${escapeHtml(user?.name)} · ${escapeHtml(course?.title)}</span>
      <small>Выдан ${formatDate(certificate.issuedAt)}</small>
    </article>
  `;
}

function adminTabButton(id, label, icon) {
  return `
    <button type="button" class="admin-tab ${state.adminTab === id ? 'active' : ''}" onclick="setAdminTab('${id}')">
      <span class="admin-tab-icon">${icon}</span>
      <span>${label}</span>
    </button>
  `;
}

function adminOverviewPanel() {
  const courses = state.data.courses;
  const lessons = state.data.lessons;
  const quizzes = state.data.quizzes;
  const withLessons = courses.filter((c) => lessons.some((l) => l.courseId === c.id)).length;
  const withQuizzes = courses.filter((c) => quizzes.some((q) => q.courseId === c.id)).length;

  return `
    <section class="admin-stats">
      ${metric('Курсов в каталоге', courses.length)}
      ${metric('С материалами', withLessons)}
      ${metric('С тестами', withQuizzes)}
      ${metric('Назначений', state.data.enrollments.length)}
    </section>
    <section class="panel">
      <div class="panel-title"><h2>Быстрые действия</h2></div>
      <div class="admin-quick-actions">
        <button type="button" class="admin-quick-card" onclick="setAdminTab('assign')">
          <strong>Назначить курс</strong>
          <span>Записать сотрудника на обучение</span>
        </button>
        <button type="button" class="admin-quick-card" onclick="setAdminTab('courses')">
          <strong>Создать курс</strong>
          <span>Добавить новый курс в каталог</span>
        </button>
        <button type="button" class="admin-quick-card" onclick="setAdminTab('lessons')">
          <strong>Добавить материал</strong>
          <span>Уроки и учебные тексты</span>
        </button>
        <button type="button" class="admin-quick-card" onclick="setAdminTab('quizzes')">
          <strong>Настроить тест</strong>
          <span>Вопросы и проходной балл</span>
        </button>
      </div>
    </section>
    <section class="panel">
      <div class="panel-title"><h2>Курсы без контента</h2><span>${courses.length - withLessons}</span></div>
      <div class="admin-course-list">
        ${courses.filter((c) => !lessons.some((l) => l.courseId === c.id)).slice(0, 8).map((course) => `
          <article class="admin-course-row">
            <div>
              <strong>${escapeHtml(course.title)}</strong>
              <small>${escapeHtml(getCategory(course.categoryId))} · ${course.required ? 'Обязательный' : 'Рекомендуемый'}</small>
            </div>
            <button type="button" class="ghost small" onclick="state.selectedCourseLessonsEditId='${course.id}'; setAdminTab('lessons')">+ Материал</button>
          </article>
        `).join('') || emptyState('У всех курсов есть материалы')}
      </div>
    </section>
  `;
}

function renderAdmin() {
  if (!canAdminister()) {
    return shell(emptyState('Недостаточно прав для администрирования'));
  }

  const employees = state.data.users.filter((user) => user.role === 'employee');
  const selectedCourseId = state.selectedCourseForEdit || '';
  const selectedCourse = selectedCourseId ? state.data.courses.find((c) => c.id === selectedCourseId) : null;
  const selectedQuizId = state.selectedQuizForEdit || '';
  const selectedQuiz = selectedQuizId ? state.data.quizzes.find((q) => q.id === selectedQuizId) : null;

  const assignPanel = `
    <form class="panel form-grid admin-form" onsubmit="createEnrollment(event)">
      <div class="panel-title"><h2>Назначить курс сотруднику</h2></div>
      <p class="muted full">Выберите сотрудника, курс и срок завершения. Если запись уже существует, система сообщит об этом.</p>
      <label>Сотрудник<select name="userId" required>${employees.map((user) => `<option value="${user.id}">${escapeHtml(user.name)} · ${escapeHtml(user.position)}</option>`).join('')}</select></label>
      <label>Курс<select name="courseId" required>${state.data.courses.map((course) => `<option value="${course.id}">${escapeHtml(course.title)}</option>`).join('')}</select></label>
      <label>Срок завершения<input name="dueDate" type="date" required></label>
      <button class="primary" type="submit">Назначить обучение</button>
    </form>
  `;

  const coursesPanel = `
    <section class="two-column admin-split">
      <form class="panel form-grid admin-form" onsubmit="createCourse(event)">
        <div class="panel-title"><h2>Новый курс</h2></div>
        <label>Название<input name="title" required placeholder="Например: Работа с MES"></label>
        <label>Категория<select name="categoryId" required>${state.data.categories.map((category) => `<option value="${category.id}">${escapeHtml(category.name)}</option>`).join('')}</select></label>
        <label>Формат<select name="format">${Object.entries(formatNames).map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
        <label>Часы<input name="durationHours" type="number" min="1" value="2" required></label>
        <label>Аудитория<input name="audience" value="Все сотрудники"></label>
        <label>Moodle ID<input name="moodleRef" placeholder="IJBS-000"></label>
        <label class="full">Описание<textarea name="description" required placeholder="Цель курса и ключевые темы"></textarea></label>
        <label class="full">Компетенции через запятую<input name="competencies" placeholder="MES, ОТК, Безопасность"></label>
        <label class="check-row full"><input name="required" type="checkbox"><span>Обязательный курс для новых сотрудников</span></label>
        <button class="primary" type="submit">Создать курс</button>
      </form>
      <div class="panel admin-form">
        <div class="panel-title"><h2>Редактирование курса</h2></div>
        <label>Выбрать курс
          <select onchange="state.selectedCourseForEdit = this.value; render()">
            <option value="">— Выберите курс —</option>
            ${state.data.courses.map((course) => `<option value="${course.id}" ${selectedCourseId === course.id ? 'selected' : ''}>${escapeHtml(course.title)}</option>`).join('')}
          </select>
        </label>
        ${selectedCourse ? `
          <form onsubmit="editCourse(event)" class="form-grid">
            <input type="hidden" name="courseId" value="${selectedCourse.id}">
            <label>Название<input name="title" required value="${escapeHtml(selectedCourse.title)}"></label>
            <label>Категория<select name="categoryId" required>
              ${state.data.categories.map((cat) => `<option value="${cat.id}" ${selectedCourse.categoryId === cat.id ? 'selected' : ''}>${escapeHtml(cat.name)}</option>`).join('')}
            </select></label>
            <label>Формат<select name="format">
              ${Object.entries(formatNames).map(([value, label]) => `<option value="${value}" ${selectedCourse.format === value ? 'selected' : ''}>${label}</option>`).join('')}
            </select></label>
            <label>Часы<input name="durationHours" type="number" min="1" value="${selectedCourse.durationHours}" required></label>
            <label>Аудитория<input name="audience" value="${escapeHtml(selectedCourse.audience)}"></label>
            <label>Moodle ID<input name="moodleRef" value="${escapeHtml(selectedCourse.moodleRef || '')}"></label>
            <label class="full">Описание<textarea name="description" required>${escapeHtml(selectedCourse.description)}</textarea></label>
            <label class="full">Компетенции<input name="competencies" value="${escapeHtml((selectedCourse.competencies || []).join(', '))}"></label>
            <label class="check-row full"><input name="required" type="checkbox" ${selectedCourse.required ? 'checked' : ''}><span>Обязательный курс</span></label>
            <div class="admin-form-actions full">
              <button class="primary" type="submit">Сохранить</button>
              <button class="danger" type="button" onclick="deleteCourse('${selectedCourse.id}')">Удалить курс</button>
            </div>
          </form>
        ` : '<p class="muted admin-hint">Выберите курс из списка для редактирования параметров.</p>'}
      </div>
    </section>
  `;

  const lessonsPanel = `
    <section class="two-column admin-split">
      <form class="panel form-grid admin-form" onsubmit="createLesson(event)">
        <div class="panel-title"><h2>Новый учебный материал</h2></div>
        <label>Курс<select name="courseId" required>
          <option value="">— Выберите курс —</option>
          ${state.data.courses.map((course) => `<option value="${course.id}" ${state.selectedCourseLessonsEditId === course.id ? 'selected' : ''}>${escapeHtml(course.title)}</option>`).join('')}
        </select></label>
        <label>Название урока<input name="title" required placeholder="Например: Введение в охрану труда"></label>
        <label>Порядок<input name="order" type="number" min="1" value="1" required></label>
        <label class="full">Содержание<textarea name="content" required rows="8" placeholder="Основной текст. Абзацы разделяйте пустой строкой."></textarea></label>
        <label class="full">Ключевые пункты (по одному на строку)<textarea name="highlights" rows="4" placeholder="Правило 1&#10;Правило 2"></textarea></label>
        <button class="primary" type="submit">Добавить материал</button>
      </form>
      <div class="panel admin-form">
        <div class="panel-title"><h2>Редактировать материал</h2></div>
        <label>Курс
          <select onchange="state.selectedCourseLessonsEditId = this.value; state.selectedLessonForEdit = null; render()">
            <option value="">— Выберите курс —</option>
            ${state.data.courses.map((course) => `<option value="${course.id}" ${state.selectedCourseLessonsEditId === course.id ? 'selected' : ''}>${escapeHtml(course.title)}</option>`).join('')}
          </select>
        </label>
        ${state.selectedCourseLessonsEditId ? `
          <label>Материал
            <select onchange="state.selectedLessonForEdit = this.value; render()">
              <option value="">— Выберите урок —</option>
              ${state.data.lessons.filter((l) => l.courseId === state.selectedCourseLessonsEditId).sort((a, b) => a.order - b.order).map((lesson) => `
                <option value="${lesson.id}" ${state.selectedLessonForEdit === lesson.id ? 'selected' : ''}>${lesson.order}. ${escapeHtml(lesson.title)}</option>
              `).join('')}
            </select>
          </label>
        ` : ''}
        ${state.selectedLessonForEdit ? (() => {
          const lesson = state.data.lessons.find((l) => l.id === state.selectedLessonForEdit);
          if (!lesson) return '';
          return `
            <form onsubmit="editLesson(event)" class="form-grid">
              <input type="hidden" name="lessonId" value="${lesson.id}">
              <label>Название<input name="title" required value="${escapeHtml(lesson.title)}"></label>
              <label>Порядок<input name="order" type="number" min="1" value="${lesson.order}" required></label>
              <label class="full">Содержание<textarea name="content" required rows="8">${escapeHtml(lesson.content)}</textarea></label>
              <label class="full">Ключевые пункты<textarea name="highlights" rows="4">${(lesson.highlights || []).join('\n')}</textarea></label>
              <button class="primary full" type="submit">Сохранить материал</button>
            </form>
          `;
        })() : '<p class="muted admin-hint">Выберите курс и урок для редактирования.</p>'}
      </div>
    </section>
  `;

  const quizEditor = selectedQuiz ? `
    <section class="panel admin-form">
      <div class="panel-title">
        <h2>Вопросы: ${escapeHtml(selectedQuiz.title)}</h2>
        <button type="button" class="danger small" onclick="deleteQuiz('${selectedQuiz.id}')">Удалить тест</button>
      </div>
      <form onsubmit="addQuestion(event)" class="form-grid admin-question-form">
        <label class="full">Текст вопроса<input name="text" required placeholder="Формулировка вопроса"></label>
        <label>Вариант 1<input name="option-1" required></label>
        <label>Вариант 2<input name="option-2" required></label>
        <label>Вариант 3<input name="option-3" placeholder="Необязательно"></label>
        <label>Вариант 4<input name="option-4" placeholder="Необязательно"></label>
        <label class="full">Правильный ответ (точное совпадение с одним из вариантов)<input name="answer" required></label>
        <button class="primary full" type="submit">Добавить вопрос</button>
      </form>
      <div class="admin-questions-list">
        ${selectedQuiz.questions?.length ? selectedQuiz.questions.map((q, idx) => `
          <article class="admin-question-card">
            <div class="admin-question-head">
              <strong>${idx + 1}. ${escapeHtml(q.text)}</strong>
              <button type="button" class="danger small" onclick="deleteQuestion('${selectedQuiz.id}', '${q.id}')">Удалить</button>
            </div>
            <div class="admin-options">
              ${q.options.map((opt) => `
                <span class="admin-option ${opt === q.answer ? 'correct' : ''}">${opt === q.answer ? '✓ ' : ''}${escapeHtml(opt)}</span>
              `).join('')}
            </div>
          </article>
        `).join('') : '<p class="muted admin-hint">Вопросов пока нет — добавьте первый выше.</p>'}
      </div>
    </section>
  ` : '';

  const quizzesPanel = `
    <section class="two-column admin-split">
      <form class="panel form-grid admin-form" onsubmit="createQuiz(event)">
        <div class="panel-title"><h2>Создать тест</h2></div>
        <label>Курс<select name="courseId" required>
          <option value="">— Выберите курс —</option>
          ${state.data.courses.map((course) => `<option value="${course.id}">${escapeHtml(course.title)}</option>`).join('')}
        </select></label>
        <label>Название теста<input name="title" required placeholder="Итоговый тест"></label>
        <label>Проходной балл (%)<input name="passScore" type="number" min="1" max="100" value="80" required></label>
        <button class="primary" type="submit">Создать тест</button>
      </form>
      <div class="panel admin-form">
        <div class="panel-title"><h2>Редактировать тест</h2></div>
        <label>Выберите тест
          <select onchange="state.selectedQuizForEdit = this.value; render()">
            <option value="">— Выберите тест —</option>
            ${state.data.quizzes.map((quiz) => {
              const course = state.data.courses.find((c) => c.id === quiz.courseId);
              return `<option value="${quiz.id}" ${selectedQuizId === quiz.id ? 'selected' : ''}>${escapeHtml(quiz.title)} (${escapeHtml(course?.title || '')})</option>`;
            }).join('')}
          </select>
        </label>
        ${selectedQuiz ? `<p class="muted">Проходной балл: <strong>${selectedQuiz.passScore}%</strong> · Вопросов: <strong>${selectedQuiz.questions?.length || 0}</strong></p>` : ''}
      </div>
    </section>
    ${quizEditor}
  `;

  const tabPanels = {
    overview: adminOverviewPanel(),
    assign: assignPanel,
    courses: coursesPanel,
    lessons: lessonsPanel,
    quizzes: quizzesPanel
  };

  return shell(`
    <header class="page-header admin-header">
      <div>
        <p class="eyebrow">Администрирование</p>
        <h1>Панель управления обучением</h1>
        <p class="muted">Курсы, материалы, тесты и назначения сотрудникам ИжБС</p>
      </div>
    </header>
    <nav class="admin-tabs" aria-label="Разделы админ-панели">
      ${adminTabButton('overview', 'Обзор', '📊')}
      ${adminTabButton('assign', 'Назначения', '👤')}
      ${adminTabButton('courses', 'Курсы', '📚')}
      ${adminTabButton('lessons', 'Материалы', '📝')}
      ${adminTabButton('quizzes', 'Тесты', '✅')}
    </nav>
    <div class="admin-content">
      ${tabPanels[state.adminTab] || tabPanels.overview}
    </div>
  `);
}

function openQuiz(quizId, enrollmentId) {
  if (state.view !== 'learning') {
    state.view = 'learning';
    localStorage.setItem('courseblue:view', 'learning');
  }
  state.selectedQuiz = { quizId, enrollmentId };
  render();
}

function closeQuiz() {
  state.selectedQuiz = null;
  render();
}

function openLesson(courseId, lessonId) {
  if (state.view !== 'learning') {
    state.view = 'learning';
    localStorage.setItem('courseblue:view', 'learning');
  }
  state.selectedLesson = { courseId, lessonId };
  render();
}

function closeLesson() {
  state.selectedLesson = null;
  render();
}

async function goToQuizFromLesson(courseId) {
  if (!state.user || !state.data) return;

  const enrollment = state.data.enrollments.find(
    (item) => item.courseId === courseId && item.userId === state.user.id
  );
  const quiz = state.data.quizzes.find((entry) => entry.courseId === courseId);

  await bumpLessonProgress(courseId, 70);
  state.selectedLesson = null;

  if (quiz && enrollment) {
    state.selectedQuiz = { quizId: quiz.id, enrollmentId: enrollment.id };
  } else if (!quiz) {
    toast('Для этого курса тест не назначен');
  }

  render();
}

async function bumpLessonProgress(courseId, targetProgress) {
  if (!state.user || !state.data) return;
  const enrollment = state.data.enrollments.find(
    (item) => item.courseId === courseId && item.userId === state.user.id
  );
  if (!enrollment || enrollment.progress >= targetProgress) return;

  try {
    const payload = await api(`/api/enrollments/${enrollment.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ progress: targetProgress })
    });
    state.data = payload.dashboard;
  } catch (error) {
    toast(error.message);
  }
}

async function nextLesson(courseId, currentLessonId) {
  const lessons = state.data.lessons.filter((l) => l.courseId === courseId).sort((a, b) => a.order - b.order);
  const currentIndex = lessons.findIndex((l) => l.id === currentLessonId);
  const stepProgress = Math.round(((currentIndex + 1) / Math.max(lessons.length, 1)) * 70);
  await bumpLessonProgress(courseId, Math.max(stepProgress, 25));

  if (currentIndex < lessons.length - 1) {
    state.selectedLesson = { courseId, lessonId: lessons[currentIndex + 1].id };
  } else {
    await bumpLessonProgress(courseId, 70);
    state.selectedLesson = null;
    toast('Материалы изучены. Теперь можно пройти тест.');
  }
  render();
}

function lessonModal() {
  if (!state.selectedLesson) return '';
  const { courseId, lessonId } = state.selectedLesson;
  const lesson = state.data.lessons.find((l) => l.id === lessonId);
  if (!lesson) return '';

  const lessons = state.data.lessons.filter((l) => l.courseId === courseId).sort((a, b) => a.order - b.order);
  const currentIndex = lessons.findIndex((l) => l.id === lessonId);
  const isLastLesson = currentIndex === lessons.length - 1;

  return `
    <div class="modal-backdrop">
      <section class="modal" style="max-height: 90vh; overflow-y: auto; max-width: 900px;">
        <div class="lesson-header">
          <div>
            <span class="lesson-counter">${currentIndex + 1} из ${lessons.length}</span>
            <h2 class="lesson-title">📚 ${escapeHtml(lesson.title)}</h2>
          </div>
          <button class="icon-button" onclick="closeLesson()" aria-label="Закрыть">✕</button>
        </div>

        <div class="lesson-content">
          <div class="lesson-text">
            ${lesson.content.split('\n').map(paragraph => paragraph.trim() ? `<p>${escapeHtml(paragraph)}</p>` : '').join('')}
          </div>

          ${lesson.highlights ? `
            <div class="lesson-highlights">
              <h3>🎯 Ключевые моменты:</h3>
              <ul>
                ${lesson.highlights.map(h => `<li>${escapeHtml(h)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>

        <div class="lesson-footer">
          <div class="lesson-nav">
            ${currentIndex > 0 ? `<button class="ghost" onclick="openLesson('${courseId}', '${lessons[currentIndex - 1].id}')">← Предыдущий</button>` : '<div></div>'}
            ${!isLastLesson ? `<button class="primary" onclick="nextLesson('${courseId}', '${lessonId}')">Далее →</button>` : `<button class="primary" onclick="goToQuizFromLesson('${courseId}')">К тесту ✓</button>`}
          </div>
          <small style="color: var(--muted); text-align: center; margin-top: 12px;">Материал ${currentIndex + 1}/${lessons.length}</small>
        </div>
      </section>
    </div>
  `;
}

function quizModal() {
  const quiz = state.data.quizzes.find((entry) => entry.id === state.selectedQuiz.quizId);
  if (!quiz) return '';

  return `
    <div class="modal-backdrop">
      <section class="modal">
        <div class="panel-title">
          <h2>${escapeHtml(quiz.title)}</h2>
          <button class="icon-button" onclick="closeQuiz()" aria-label="Закрыть">x</button>
        </div>
        <p class="muted">Проходной балл: ${quiz.passScore}%</p>
        <form onsubmit="submitQuiz(event, '${quiz.id}', '${state.selectedQuiz.enrollmentId}')">
          ${quiz.questions.map((question, index) => `
            <fieldset>
              <legend>${index + 1}. ${escapeHtml(question.text)}</legend>
              ${question.options.map((option) => `
                <label class="radio-row">
                  <input type="radio" name="${escapeHtml(question.id)}" value="${escapeHtml(option)}" required>
                  <span>${escapeHtml(option)}</span>
                </label>
              `).join('')}
            </fieldset>
          `).join('')}
          <button class="primary" type="submit">Отправить ответы</button>
        </form>
      </section>
    </div>
  `;
}

function attemptDetailsModal() {
  if (!state.selectedAttempt) return '';
  const { attempt, quiz, userAnswers } = state.selectedAttempt;
  if (!quiz) return '';

  const correctCount = quiz.questions.filter(q => userAnswers[q.id] === q.answer).length;
  const totalCount = quiz.questions.length;

  return `
    <div class="modal-backdrop">
      <section class="modal" style="max-height: 90vh; overflow-y: auto; max-width: 900px;">
        <div class="quiz-result-header">
          <h2 class="quiz-result-title">📋 Результаты теста: ${escapeHtml(quiz.title)}</h2>
          
          <div class="quiz-result-score-container">
            <div class="quiz-result-score-box">
              <div class="quiz-result-big-score">
                <strong>${attempt.score}</strong>
                <span>%</span>
              </div>
              
              <div class="quiz-result-status ${attempt.passed ? 'passed' : 'failed'}">
                ${attempt.passed ? 'ТЕСТ ПРОЙДЕН' : 'ТЕСТ НЕ ПРОЙДЕН'}
              </div>
            </div>
            
            <button class="icon-button" onclick="closeAttemptDetails()" aria-label="Закрыть">✕</button>
          </div>
          
          <div class="quiz-result-progress">
            <div class="quiz-result-progress-label">
              <span>Прогресс</span>
              <span>${correctCount} / ${totalCount}</span>
            </div>
            <div class="quiz-result-progress-bar">
              <div class="quiz-result-progress-fill" style="width: ${(correctCount / totalCount) * 100}%"></div>
            </div>
          </div>
          
          <div class="quiz-result-meta">
            <div class="quiz-result-meta-item">
              <span>Правильных ответов</span>
              <strong>${correctCount}</strong>
            </div>
            <div class="quiz-result-meta-item">
              <span>Неправильных ответов</span>
              <strong>${totalCount - correctCount}</strong>
            </div>
            <div class="quiz-result-meta-item">
              <span>Проходной балл</span>
              <strong>${quiz.passScore}%</strong>
            </div>
            <div class="quiz-result-meta-item">
              <span>Статус</span>
              <strong style="color: ${attempt.passed ? 'var(--success)' : 'var(--accent)'};">${attempt.passed ? 'Пройден ✓' : 'Не пройден ✗'}</strong>
            </div>
          </div>
        </div>
        
        <div class="quiz-questions">
          ${quiz.questions.map((question, index) => {
            const userAnswer = userAnswers[question.id];
            const isCorrect = userAnswer === question.answer;
            return `
              <div class="quiz-question ${isCorrect ? 'correct' : 'incorrect'}">
                <div class="quiz-question-header">
                  <div class="quiz-question-number"></div>
                  <p class="quiz-question-text">${escapeHtml(question.text)}</p>
                </div>
                
                <div class="quiz-answer-section">
                  <div class="quiz-answer-label user-answer">👤 Твой ответ:</div>
                  <div class="quiz-answer-box">${escapeHtml(userAnswer || '(Нет ответа)')}</div>
                </div>
                
                ${!isCorrect ? `
                  <div class="quiz-answer-section">
                    <div class="quiz-answer-label correct-answer">✓ Правильный ответ:</div>
                    <div class="quiz-answer-box">${escapeHtml(question.answer)}</div>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
        
        <div class="quiz-result-footer">
          <button class="primary" onclick="closeAttemptDetails()" style="width: 100%;">Закрыть</button>
        </div>
      </section>
    </div>
  `;
}

function emptyState(text) {
  return `<div class="empty">${escapeHtml(text)}</div>`;
}

function renderLoading(message = 'Загрузка каталога курсов...') {
  app.innerHTML = `
    <div class="loading">
      <strong>${escapeHtml(message)}</strong>
      <p>Если страница не открывается, запустите <code>node server.js</code> и перейдите на <code>http://localhost:3000</code>.</p>
    </div>
    ${toastTemplate()}
  `;
}

function render() {
  if (!state.publicData && !state.data) {
    renderLoading();
    return;
  }

  if (!state.user && !['catalog', 'login', 'register'].includes(state.view)) {
    state.view = 'catalog';
  }

  if (state.user && ['login', 'register'].includes(state.view)) {
    state.view = 'cabinet';
  }

  if (state.user && state.view === 'reports' && !canViewReports()) {
    state.view = 'cabinet';
  }

  if (state.user && state.view === 'admin' && !canAdminister()) {
    state.view = canViewReports() ? 'reports' : 'cabinet';
  }

  const publicViews = {
    catalog: renderCatalog,
    login: renderLogin,
    register: renderRegister
  };

  const privateViews = {
    catalog: renderCatalog,
    cabinet: renderCabinet,
    dashboard: renderDashboard,
    learning: renderLearning,
    reports: renderReports,
    admin: renderAdmin
  };

  const views = state.user ? privateViews : publicViews;
  const renderer = views[state.view] || renderCatalog;
  app.innerHTML = renderer();
}

window.setReportPage = setReportPage;
window.setView = setView;
window.setAdminTab = setAdminTab;
window.updateCatalogFilter = updateCatalogFilter;
window.resetCatalogFilters = resetCatalogFilters;
window.downloadCsv = downloadCsv;
window.login = login;
window.register = register;
window.logout = logout;
window.refresh = refresh;
window.createCourse = createCourse;
window.createLesson = createLesson;
window.editLesson = editLesson;
window.createEnrollment = createEnrollment;
window.uploadProfilePhoto = uploadProfilePhoto;
window.updateProgress = updateProgress;
window.openLesson = openLesson;
window.closeLesson = closeLesson;
window.goToQuizFromLesson = goToQuizFromLesson;
window.nextLesson = nextLesson;
window.openQuiz = openQuiz;
window.closeQuiz = closeQuiz;
window.submitQuiz = submitQuiz;
window.createQuiz = createQuiz;
window.deleteQuiz = deleteQuiz;
window.addQuestion = addQuestion;
window.deleteQuestion = deleteQuestion;
window.editCourse = editCourse;
window.deleteCourse = deleteCourse;
window.closeAttemptDetails = closeAttemptDetails;

window.addEventListener('hashchange', () => {
  const view = window.location.hash.replace('#', '') || 'catalog';
  if (view !== state.view) {
    state.view = view;
    localStorage.setItem('courseblue:view', view);
    render();
  }
});

render();
refresh().catch((error) => {
  renderLoading(error.message);
});