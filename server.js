const http = require('http');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DEFAULT_PUBLIC_DIR = path.join(ROOT, 'public');
const DEFAULT_DB_PATH = process.env.DB_PATH || path.join(ROOT, 'data', 'db.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,X-User-Id'
};

const nowIso = () => new Date().toISOString();
const id = (prefix) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

async function readJson(file) {
  const raw = await fs.readFile(file, 'utf8');
  return JSON.parse(raw);
}

async function writeJson(file, value) {
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...CORS_HEADERS
  });
  res.end(JSON.stringify(payload));
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function sendCsv(res, filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(';')).join('\n');
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
    ...CORS_HEADERS
  });
  res.end(`\uFEFF${csv}`);
}

function csvCell(value) {
  const text = String(value ?? '').replaceAll('"', '""');
  return `"${text}"`;
}

async function parseBody(req) {
  let body = '';
  try {
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 1_000_000) {
        throw new Error('Слишком большой запрос');
      }
    }
    return body ? JSON.parse(body) : {};
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('Невалидный JSON в теле запроса');
    }
    throw error;
  }
}

function publicUser(user) {
  const { password, ...safeUser } = user;
  return safeUser;
}

function ensureDbShape(db) {
  if (!Array.isArray(db.auditLog)) {
    db.auditLog = [];
  }
  if (!Array.isArray(db.lessons)) {
    db.lessons = [];
  }
  if (!Array.isArray(db.quizzes)) {
    db.quizzes = [];
  }
  if (!Array.isArray(db.courses)) {
    db.courses = [];
  }
  if (!Array.isArray(db.enrollments)) {
    db.enrollments = [];
  }
  if (!Array.isArray(db.attempts)) {
    db.attempts = [];
  }
  if (!Array.isArray(db.certificates)) {
    db.certificates = [];
  }
  if (!Array.isArray(db.users)) {
    db.users = [];
  }
  if (!Array.isArray(db.categories)) {
    db.categories = [];
  }
  if (!Array.isArray(db.departments)) {
    db.departments = [];
  }
  if (!Array.isArray(db.announcements)) {
    db.announcements = [];
  }
  return db;
}

function getVisibleUsers(db, user) {
  if (user.role === 'employee') {
    return db.users.filter((entry) => entry.id === user.id).map(publicUser);
  }
  if (user.role === 'manager') {
    return db.users
      .filter((entry) => entry.departmentId === user.departmentId)
      .map(publicUser);
  }
  return db.users.map(publicUser);
}

function getSummary(db, enrollments = db.enrollments, users = db.users.map(publicUser), certificates = db.certificates) {
  const requiredEnrollments = enrollments.filter((item) => {
    const course = db.courses.find((entry) => entry.id === item.courseId);
    return course && course.required;
  });

  const completed = enrollments.filter((item) => item.status === 'completed').length;
  const overdue = enrollments.filter((item) => item.status !== 'completed' && new Date(item.dueDate) < new Date()).length;
  const averageProgress = Math.round(
    enrollments.reduce((sum, item) => sum + item.progress, 0) / Math.max(enrollments.length, 1)
  );
  const compliance = Math.round(
    (requiredEnrollments.filter((item) => item.status === 'completed').length / Math.max(requiredEnrollments.length, 1)) * 100
  );

  return {
    employees: users.filter((user) => user.role === 'employee').length,
    courses: db.courses.length,
    completed,
    overdue,
    averageProgress,
    compliance,
    certificates: certificates.length
  };
}

function getDashboard(db, userId) {
  const user = db.users.find((entry) => entry.id === userId);
  if (!user) {
    throw new Error('Пользователь не найден');
  }

  const users = getVisibleUsers(db, user);
  const visibleUserIds = new Set(users.map((entry) => entry.id));
  const enrollments = (db.enrollments || []).map((enrollment) => ({
    ...enrollment,
    user: users.find((entry) => entry.id === enrollment.userId),
    course: db.courses.find((entry) => entry.id === enrollment.courseId)
  }));

  const visibleEnrollments = enrollments.filter((item) => visibleUserIds.has(item.userId));
  const visibleCertificates = (db.certificates || []).filter((certificate) => visibleUserIds.has(certificate.userId));
  const auditLog = getVisibleAuditLog(db, user, visibleUserIds);

  return {
    me: publicUser(user),
    users,
    departments: db.departments || [],
    categories: db.categories || [],
    courses: db.courses || [],
    enrollments: visibleEnrollments,
    allEnrollments: visibleEnrollments,
    quizzes: db.quizzes || [],
    lessons: db.lessons || [],
    attempts: (db.attempts || []).filter((attempt) => visibleUserIds.has(attempt.userId)),
    certificates: visibleCertificates,
    summary: getSummary(db, visibleEnrollments, users, visibleCertificates),
    auditLog,
    announcements: db.announcements || []
  };
}

function canAccessUserData(currentUser, targetUser) {
  if (!targetUser) {
    return false;
  }
  if (['admin', 'hr'].includes(currentUser.role)) {
    return true;
  }
  if (currentUser.role === 'manager') {
    return targetUser.departmentId === currentUser.departmentId;
  }
  return targetUser.id === currentUser.id;
}

function getVisibleAuditLog(db, currentUser, visibleUserIds) {
  if (currentUser.role === 'employee') {
    return db.auditLog
      .filter((entry) => entry.actorId === currentUser.id || entry.targetUserId === currentUser.id)
      .slice(-30)
      .reverse();
  }
  if (currentUser.role === 'manager') {
    return db.auditLog
      .filter((entry) => !entry.targetUserId || visibleUserIds.has(entry.targetUserId) || entry.actorId === currentUser.id)
      .slice(-50)
      .reverse();
  }
  return db.auditLog.slice(-80).reverse();
}

function appendAudit(db, actor, action, details = {}) {
  db.auditLog.push({
    id: id('audit'),
    actorId: actor?.id || 'system',
    actorName: actor?.name || 'Система',
    actorRole: actor?.role || 'system',
    action,
    targetUserId: details.targetUserId || null,
    targetCourseId: details.targetCourseId || null,
    message: details.message || '',
    createdAt: nowIso()
  });
}

function getScopedDashboard(db, currentUser) {
  return getDashboard(db, currentUser.id);
}

function canViewReports(user) {
  return ['admin', 'hr', 'manager'].includes(user.role);
}

function resolveRoleFromPosition(position) {
  const normalized = String(position || '').trim().toLowerCase();
  if (normalized.includes('руководитель') || normalized.includes('начальник')) {
    return 'manager';
  }
  return 'employee';
}

function getPublicCatalog(db) {
  const courses = db.courses || [];
  const certificates = db.certificates || [];
  return {
    departments: db.departments || [],
    categories: db.categories || [],
    courses: courses,
    announcements: db.announcements || [],
    summary: {
      courses: courses.length,
      required: courses.filter((course) => course.required).length,
      certificates: certificates.length
    }
  };
}

function requireManager(user) {
  return user.role === 'admin';
}

function canUpdateTraining(currentUser, targetUser) {
  return currentUser.role === 'admin' || targetUser?.id === currentUser.id;
}

function isValidProfilePhoto(value) {
  return (
    typeof value === 'string' &&
    value.length <= 800_000 &&
    /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

async function handleApi(req, res, pathname, dbPath) {
  try {
    const db = ensureDbShape(await readJson(dbPath));

    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, name: 'Moodle Personnel Training', time: nowIso() });
    }

    if (req.method === 'GET' && pathname === '/api/public') {
      return sendJson(res, 200, getPublicCatalog(db));
    }

  if (req.method === 'POST' && pathname === '/api/login') {
    const body = await parseBody(req);
    const user = db.users.find((entry) => entry.email === body.email && entry.password === body.password);
    if (!user) {
      return sendError(res, 401, 'Неверный email или пароль');
    }
    appendAudit(db, user, 'login', { message: 'Вход в систему' });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { user: publicUser(user), dashboard: getDashboard(db, user.id) });
  }

  if (req.method === 'POST' && pathname === '/api/register') {
    const body = await parseBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '').trim();
    const position = String(body.position || 'Сотрудник').trim();
    const departmentId = body.departmentId || db.departments[0]?.id;

    if (!name || !email || !password) {
      return sendError(res, 400, 'Заполните имя, email и пароль');
    }
    if (password.length < 4) {
      return sendError(res, 400, 'Пароль должен быть не короче 4 символов');
    }
    if (db.users.some((entry) => entry.email.toLowerCase() === email)) {
      return sendError(res, 409, 'Пользователь с таким email уже зарегистрирован');
    }
    if (!db.departments.some((entry) => entry.id === departmentId)) {
      return sendError(res, 400, 'Отдел не найден');
    }

    const role = resolveRoleFromPosition(position);

    const user = {
      id: id('user'),
      name,
      email,
      password,
      role,
      position,
      departmentId
    };
    db.users.push(user);

    const requiredCourses = db.courses.filter((course) => course.required);
    for (const course of requiredCourses) {
      db.enrollments.push({
        id: id('enroll'),
        userId: user.id,
        courseId: course.id,
        status: 'assigned',
        progress: 0,
        score: null,
        assignedBy: 'self_registration',
        assignedAt: nowIso(),
        dueDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 21).toISOString().slice(0, 10)
      });
    }

    appendAudit(db, user, 'register', {
      targetUserId: user.id,
      message: role === 'manager'
        ? 'Самостоятельная регистрация руководителя'
        : 'Самостоятельная регистрация сотрудника'
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { user: publicUser(user), dashboard: getDashboard(db, user.id) });
  }

  const userId = req.headers['x-user-id'];
  const currentUser = db.users.find((entry) => entry.id === userId);
  if (!currentUser) {
    return sendError(res, 401, 'Требуется вход в систему');
  }

  if (req.method === 'GET' && pathname === '/api/dashboard') {
    return sendJson(res, 200, getDashboard(db, currentUser.id));
  }

  if (req.method === 'PATCH' && pathname === '/api/profile/photo') {
    const body = await parseBody(req);
    const photoData = String(body.photoData || '');
    if (!isValidProfilePhoto(photoData)) {
      return sendError(res, 400, 'Загрузите изображение PNG, JPG или WebP размером до 600 КБ');
    }
    currentUser.photoData = photoData;
    appendAudit(db, currentUser, 'update_profile_photo', {
      targetUserId: currentUser.id,
      message: 'Обновлено фото профиля'
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { user: publicUser(currentUser), dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'GET' && pathname === '/api/audit') {
    if (!canViewReports(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для просмотра отчетов');
    }
    const dashboard = getDashboard(db, currentUser.id);
    return sendJson(res, 200, { auditLog: dashboard.auditLog });
  }

  if (req.method === 'GET' && pathname === '/api/export/enrollments') {
    if (!canViewReports(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для экспорта отчетов');
    }
    const dashboard = getDashboard(db, currentUser.id);
    const rows = [
      ['Сотрудник', 'Отдел', 'Должность', 'Курс', 'Категория', 'Статус', 'Прогресс', 'Балл', 'Срок'],
      ...dashboard.allEnrollments.map((item) => [
        item.user?.name,
        db.departments.find((entry) => entry.id === item.user?.departmentId)?.name,
        item.user?.position,
        item.course?.title,
        db.categories.find((entry) => entry.id === item.course?.categoryId)?.name,
        item.status,
        `${item.progress}%`,
        item.score ?? '',
        item.dueDate
      ])
    ];
    appendAudit(db, currentUser, 'export_enrollments', { message: 'Экспорт матрицы прохождения' });
    await writeJson(dbPath, db);
    return sendCsv(res, 'ijbs-enrollments.csv', rows);
  }

  if (req.method === 'GET' && pathname === '/api/export/certificates') {
    if (!canViewReports(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для экспорта отчетов');
    }
    const dashboard = getDashboard(db, currentUser.id);
    const rows = [
      ['Номер', 'Сотрудник', 'Отдел', 'Курс', 'Дата выдачи'],
      ...dashboard.certificates.map((certificate) => {
        const user = dashboard.users.find((entry) => entry.id === certificate.userId);
        const course = db.courses.find((entry) => entry.id === certificate.courseId);
        return [
          certificate.number,
          user?.name,
          db.departments.find((entry) => entry.id === user?.departmentId)?.name,
          course?.title,
          certificate.issuedAt
        ];
      })
    ];
    appendAudit(db, currentUser, 'export_certificates', { message: 'Экспорт реестра сертификатов' });
    await writeJson(dbPath, db);
    return sendCsv(res, 'ijbs-certificates.csv', rows);
  }

  if (req.method === 'POST' && pathname === '/api/courses') {
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для создания курса');
    }
    const body = await parseBody(req);
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const categoryId = body.categoryId;
    if (!title || !categoryId || !description) {
      return sendError(res, 400, 'Заполните название, категорию и описание курса');
    }
    if (!db.categories.some((cat) => cat.id === categoryId)) {
      return sendError(res, 400, 'Выбранная категория не существует');
    }
    const course = {
      id: id('course'),
      title: title,
      categoryId: categoryId,
      format: body.format || 'mixed',
      durationHours: Math.max(1, Number(body.durationHours || 1)),
      required: Boolean(body.required),
      audience: String(body.audience || 'Все сотрудники').trim(),
      description: description,
      competencies: Array.isArray(body.competencies) ? body.competencies.map(c => String(c).trim()).filter(Boolean) : [],
      moodleRef: body.moodleRef || '',
      targetDepartments: Array.isArray(body.targetDepartments) ? body.targetDepartments : [],
      professions: Array.isArray(body.professions) ? body.professions : [],
      createdAt: nowIso()
    };
    db.courses.push(course);
    appendAudit(db, currentUser, 'create_course', {
      targetCourseId: course.id,
      message: `Создан курс: ${course.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { course, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'POST' && pathname === '/api/enrollments') {
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для назначения обучения');
    }
    const body = await parseBody(req);
    const user = db.users.find((entry) => entry.id === body.userId);
    const course = db.courses.find((entry) => entry.id === body.courseId);
    if (!user || !course) {
      return sendError(res, 400, 'Сотрудник или курс не найден');
    }
    if (!canAccessUserData(currentUser, user)) {
      return sendError(res, 403, 'Можно назначать обучение только сотрудникам своего отдела');
    }
    const exists = db.enrollments.find((entry) => entry.userId === user.id && entry.courseId === course.id);
    if (exists) {
      return sendError(res, 409, 'Сотрудник уже записан на этот курс');
    }
    const enrollment = {
      id: id('enroll'),
      userId: user.id,
      courseId: course.id,
      status: 'assigned',
      progress: 0,
      score: null,
      assignedBy: currentUser.id,
      assignedAt: nowIso(),
      dueDate: body.dueDate || new Date(Date.now() + 1000 * 60 * 60 * 24 * 21).toISOString().slice(0, 10)
    };
    db.enrollments.push(enrollment);
    appendAudit(db, currentUser, 'assign_course', {
      targetUserId: user.id,
      targetCourseId: course.id,
      message: `Назначен курс: ${course.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { enrollment, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'PATCH' && pathname.startsWith('/api/enrollments/')) {
    const enrollmentId = pathname.split('/').pop();
    const enrollment = db.enrollments.find((entry) => entry.id === enrollmentId);
    if (!enrollment) {
      return sendError(res, 404, 'Назначение не найдено');
    }
    const enrollmentUser = db.users.find((entry) => entry.id === enrollment.userId);
    if (!canAccessUserData(currentUser, enrollmentUser)) {
      return sendError(res, 403, 'Нет доступа к обучению этого сотрудника');
    }
    if (!canUpdateTraining(currentUser, enrollmentUser)) {
      return sendError(res, 403, 'Недостаточно прав для изменения обучения');
    }
    const body = await parseBody(req);
    const progress = Math.max(0, Math.min(100, Number(body.progress ?? enrollment.progress)));
    enrollment.progress = progress;
    enrollment.status = progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : 'assigned';
    if (progress >= 100 && enrollment.score === null) {
      enrollment.score = Number(body.score || 88);
    }
    enrollment.updatedAt = nowIso();

    if (enrollment.status === 'completed') {
      const certificateExists = db.certificates.some((certificate) => certificate.enrollmentId === enrollment.id);
      if (!certificateExists) {
        db.certificates.push({
          id: id('cert'),
          enrollmentId: enrollment.id,
          userId: enrollment.userId,
          courseId: enrollment.courseId,
          issuedAt: nowIso(),
          number: `IJBS-${new Date().getFullYear()}-${String(db.certificates.length + 1).padStart(4, '0')}`
        });
      }
    }

    appendAudit(db, currentUser, 'update_progress', {
      targetUserId: enrollment.userId,
      targetCourseId: enrollment.courseId,
      message: `Прогресс обновлен до ${enrollment.progress}%`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { enrollment, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'POST' && pathname === '/api/attempts') {
    const body = await parseBody(req);
    const quiz = db.quizzes.find((entry) => entry.id === body.quizId);
    const enrollment = db.enrollments.find((entry) => entry.id === body.enrollmentId);
    if (!quiz || !enrollment) {
      return sendError(res, 400, 'Тест или назначение не найдено');
    }
    const enrollmentUser = db.users.find((entry) => entry.id === enrollment.userId);
    if (!canAccessUserData(currentUser, enrollmentUser)) {
      return sendError(res, 403, 'Нет доступа к тестам этого сотрудника');
    }
    if (!canUpdateTraining(currentUser, enrollmentUser)) {
      return sendError(res, 403, 'Недостаточно прав для прохождения теста этого сотрудника');
    }

    const answers = body.answers || {};
    const correct = quiz.questions.reduce((sum, question) => sum + (answers[question.id] === question.answer ? 1 : 0), 0);
    const score = Math.round((correct / Math.max(quiz.questions.length, 1)) * 100);
    const attempt = {
      id: id('attempt'),
      quizId: quiz.id,
      enrollmentId: enrollment.id,
      userId: enrollment.userId,
      score,
      passed: score >= quiz.passScore,
      submittedAt: nowIso()
    };
    db.attempts.push(attempt);
    enrollment.score = score;
    enrollment.progress = attempt.passed ? 100 : Math.max(enrollment.progress, 70);
    enrollment.status = attempt.passed ? 'completed' : 'in_progress';
    enrollment.updatedAt = nowIso();

    if (attempt.passed && !db.certificates.some((certificate) => certificate.enrollmentId === enrollment.id)) {
      db.certificates.push({
        id: id('cert'),
        enrollmentId: enrollment.id,
        userId: enrollment.userId,
        courseId: enrollment.courseId,
        issuedAt: nowIso(),
        number: `IJBS-${new Date().getFullYear()}-${String(db.certificates.length + 1).padStart(4, '0')}`
      });
    }

    appendAudit(db, currentUser, 'submit_quiz', {
      targetUserId: enrollment.userId,
      targetCourseId: enrollment.courseId,
      message: `Тест пройден на ${score}%`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { attempt, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'GET' && pathname.startsWith('/api/attempts/')) {
    const attemptId = pathname.split('/').pop();
    const attempt = db.attempts.find((entry) => entry.id === attemptId);
    if (!attempt) {
      return sendError(res, 404, 'Попытка не найдена');
    }
    const quiz = db.quizzes.find((entry) => entry.id === attempt.quizId);
    if (!quiz) {
      return sendError(res, 404, 'Тест не найден');
    }
    const enrollment = db.enrollments.find((entry) => entry.id === attempt.enrollmentId);
    const attemptUser = db.users.find((entry) => entry.id === attempt.userId);
    if (!canAccessUserData(currentUser, attemptUser)) {
      return sendError(res, 403, 'Нет доступа к этой попытке');
    }
    return sendJson(res, 200, { attempt, quiz });
  }

  if (req.method === 'POST' && pathname === '/api/quizzes') {
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для создания теста');
    }
    const body = await parseBody(req);
    if (!body.title || !body.courseId) {
      return sendError(res, 400, 'Заполните название теста и выберите курс');
    }
    const courseExists = db.courses.find((course) => course.id === body.courseId);
    if (!courseExists) {
      return sendError(res, 400, 'Курс не найден');
    }
    const passScore = Math.max(1, Math.min(100, Number(body.passScore || 80)));
    const quiz = {
      id: id('quiz'),
      courseId: body.courseId,
      title: String(body.title).trim(),
      passScore: passScore,
      questions: [],
      createdAt: nowIso()
    };
    db.quizzes.push(quiz);
    appendAudit(db, currentUser, 'create_quiz', {
      targetCourseId: quiz.courseId,
      message: `Создан тест: ${quiz.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { quiz, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'PATCH' && pathname.startsWith('/api/quizzes/') && !pathname.includes('/questions')) {
    const quizId = pathname.split('/').pop();
    if (!quizId || quizId === 'questions' || quizId === 'create') {
      return sendError(res, 404, 'API endpoint не найден');
    }
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для редактирования теста');
    }
    const quiz = db.quizzes.find((entry) => entry.id === quizId);
    if (!quiz) {
      return sendError(res, 404, 'Тест не найден');
    }
    const body = await parseBody(req);
    if (body.title) {
      quiz.title = String(body.title).trim();
    }
    if (body.passScore !== undefined) {
      quiz.passScore = Number(body.passScore);
    }
    appendAudit(db, currentUser, 'update_quiz', {
      targetCourseId: quiz.courseId,
      message: `Тест отредактирован: ${quiz.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { quiz, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'POST' && pathname.startsWith('/api/quizzes/') && pathname.endsWith('/questions')) {
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для добавления вопросов');
    }
    const parts = pathname.split('/');
    const quizId = parts[3];
    if (!quizId) {
      return sendError(res, 400, 'ID теста не указан');
    }
    const quiz = db.quizzes.find((entry) => entry.id === quizId);
    if (!quiz) {
      return sendError(res, 404, 'Тест не найден');
    }
    const body = await parseBody(req);
    const text = String(body.text || '').trim();
    const options = Array.isArray(body.options) ? body.options.map((opt) => String(opt).trim()).filter(Boolean) : [];
    const answer = String(body.answer || '').trim();
    
    if (!text) {
      return sendError(res, 400, 'Текст вопроса не может быть пустым');
    }
    if (options.length < 2) {
      return sendError(res, 400, 'Необходимо минимум 2 варианта ответа');
    }
    if (!answer) {
      return sendError(res, 400, 'Правильный ответ не указан');
    }
    if (!options.includes(answer)) {
      return sendError(res, 400, 'Правильный ответ должен быть одним из вариантов ответов');
    }
    
    const question = {
      id: id('q'),
      text: text,
      options: options,
      answer: answer,
      createdAt: nowIso()
    };
    quiz.questions.push(question);
    appendAudit(db, currentUser, 'add_question', {
      targetCourseId: quiz.courseId,
      message: `Добавлен вопрос: ${question.text.slice(0, 50)}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { question, quiz, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'DELETE' && pathname.startsWith('/api/quizzes/') && !pathname.includes('/questions')) {
    const quizId = pathname.split('/').pop();
    if (!quizId || quizId === 'questions' || quizId === 'create') {
      return sendError(res, 404, 'API endpoint не найден');
    }
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для удаления теста');
    }
    const quiz = db.quizzes.find((entry) => entry.id === quizId);
    if (!quiz) {
      return sendError(res, 404, 'Тест не найден');
    }
    // Remove attempts associated with this quiz
    db.attempts = db.attempts.filter((attempt) => attempt.quizId !== quizId);
    // Remove the quiz
    db.quizzes = db.quizzes.filter((entry) => entry.id !== quizId);
    appendAudit(db, currentUser, 'delete_quiz', {
      targetCourseId: quiz.courseId,
      message: `Удален тест: ${quiz.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { message: 'Тест удален', dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'DELETE' && pathname.startsWith('/api/quizzes/') && pathname.includes('/questions/')) {
    const parts = pathname.split('/');
    const quizId = parts[3];
    const questionId = parts[5];
    const quiz = db.quizzes.find((entry) => entry.id === quizId);
    if (!quiz) {
      return sendError(res, 404, 'Тест не найден');
    }
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для удаления вопросов');
    }
    const questionIndex = quiz.questions.findIndex((q) => q.id === questionId);
    if (questionIndex === -1) {
      return sendError(res, 404, 'Вопрос не найден');
    }
    const removedQuestion = quiz.questions.splice(questionIndex, 1)[0];
    appendAudit(db, currentUser, 'delete_question', {
      targetCourseId: quiz.courseId,
      message: `Удален вопрос: ${removedQuestion.text.slice(0, 50)}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { quiz, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'PATCH' && pathname.startsWith('/api/courses/') && !pathname.includes('/questions')) {
    const courseId = pathname.split('/').pop();
    const course = db.courses.find((entry) => entry.id === courseId);
    if (!course) {
      return sendError(res, 404, 'Курс не найден');
    }
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для редактирования курса');
    }
    const body = await parseBody(req);
    if (body.title) {
      course.title = String(body.title).trim();
    }
    if (body.description) {
      course.description = String(body.description).trim();
    }
    if (body.categoryId) {
      course.categoryId = body.categoryId;
    }
    if (body.durationHours !== undefined) {
      course.durationHours = Number(body.durationHours);
    }
    if (body.required !== undefined) {
      course.required = Boolean(body.required);
    }
    if (body.format) {
      course.format = body.format;
    }
    if (body.audience) {
      course.audience = String(body.audience).trim();
    }
    if (body.competencies) {
      course.competencies = Array.isArray(body.competencies) ? body.competencies : [];
    }
    if (body.moodleRef) {
      course.moodleRef = body.moodleRef;
    }
    appendAudit(db, currentUser, 'update_course', {
      targetCourseId: course.id,
      message: `Курс отредактирован: ${course.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { course, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'DELETE' && pathname.startsWith('/api/courses/')) {
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для удаления курса');
    }
    const courseId = pathname.split('/').pop();
    const course = db.courses.find((entry) => entry.id === courseId);
    if (!course) {
      return sendError(res, 404, 'Курс не найден');
    }
    // Remove all enrollments for this course
    db.enrollments = db.enrollments.filter((entry) => entry.courseId !== courseId);
    // Remove course
    db.courses = db.courses.filter((entry) => entry.id !== courseId);
    // Remove related lessons and quizzes
    db.lessons = db.lessons.filter((entry) => entry.courseId !== courseId);
    db.quizzes = db.quizzes.filter((entry) => entry.courseId !== courseId);
    appendAudit(db, currentUser, 'delete_course', {
      targetCourseId: courseId,
      message: `Удален курс: ${course.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { message: 'Курс удален', dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'POST' && pathname === '/api/lessons') {
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для создания материала');
    }
    const body = await parseBody(req);
    const lesson = {
      id: id('lesson'),
      courseId: body.courseId,
      title: String(body.title || '').trim(),
      content: String(body.content || '').trim(),
      highlights: Array.isArray(body.highlights) ? body.highlights.map((h) => String(h).trim()).filter(Boolean) : [],
      order: Number(body.order || 1),
      createdAt: nowIso()
    };
    if (!lesson.title || !lesson.courseId || !lesson.content) {
      return sendError(res, 400, 'Заполните название, курс и содержание материала');
    }
    if (!db.courses.some((course) => course.id === lesson.courseId)) {
      return sendError(res, 400, 'Курс не найден');
    }
    db.lessons.push(lesson);
    appendAudit(db, currentUser, 'create_lesson', {
      targetCourseId: lesson.courseId,
      message: `Создан материал: ${lesson.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 201, { lesson, dashboard: getDashboard(db, currentUser.id) });
  }

  if (req.method === 'PATCH' && pathname.startsWith('/api/lessons/')) {
    const lessonId = pathname.split('/').pop();
    const lesson = db.lessons.find((entry) => entry.id === lessonId);
    if (!lesson) {
      return sendError(res, 404, 'Материал не найден');
    }
    if (!requireManager(currentUser)) {
      return sendError(res, 403, 'Недостаточно прав для редактирования материала');
    }
    const body = await parseBody(req);
    if (body.title) {
      lesson.title = String(body.title).trim();
    }
    if (body.content) {
      lesson.content = String(body.content).trim();
    }
    if (body.highlights !== undefined) {
      lesson.highlights = Array.isArray(body.highlights) ? body.highlights.map((h) => String(h).trim()).filter(Boolean) : [];
    }
    if (body.order !== undefined) {
      lesson.order = Number(body.order);
    }
    appendAudit(db, currentUser, 'update_lesson', {
      targetCourseId: lesson.courseId,
      message: `Материал отредактирован: ${lesson.title}`
    });
    await writeJson(dbPath, db);
    return sendJson(res, 200, { lesson, dashboard: getDashboard(db, currentUser.id) });
  }

  return sendError(res, 404, 'API endpoint не найден');
  } catch (error) {
    console.error('API Error:', error);
    return sendError(res, 500, error.message || 'Внутренняя ошибка сервера');
  }
}

async function serveStatic(req, res, pathname, publicDir) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(requested).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(publicDir, safePath);

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const data = await fs.readFile(filePath);
    const type = MIME_TYPES[path.extname(filePath)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(data);
  } catch (error) {
    if (pathname !== '/') {
      const index = await fs.readFile(path.join(publicDir, 'index.html'));
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
      res.end(index);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  }
}

function createServer(options = {}) {
  const dbPath = options.dbPath || DEFAULT_DB_PATH;
  const publicDir = options.publicDir || DEFAULT_PUBLIC_DIR;

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, CORS_HEADERS);
        res.end();
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url.pathname, dbPath);
        return;
      }
      await serveStatic(req, res, url.pathname, publicDir);
    } catch (error) {
      sendError(res, 500, error.message || 'Внутренняя ошибка сервера');
    }
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`Moodle Personnel Training is running at http://localhost:${PORT}`);
  });
}

module.exports = {
  createServer,
  getPublicCatalog,
  getDashboard,
  getSummary
};
