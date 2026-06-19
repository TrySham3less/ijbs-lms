const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

async function withServer(run) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'courseblue-'));
  const dbPath = path.join(tempDir, 'db.json');
  await fs.copyFile(path.join(__dirname, '..', 'data', 'db.json'), dbPath);

  const server = createServer({
    dbPath,
    publicDir: path.join(__dirname, '..', 'public')
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await run({ baseUrl, dbPath });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function request(baseUrl, route, options = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.userId ? { 'X-User-Id': options.userId } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  return { response, payload };
}

test('health endpoint and main page are available', async () => {
  await withServer(async ({ baseUrl }) => {
    const health = await request(baseUrl, '/api/health');
    assert.equal(health.response.status, 200);
    assert.equal(health.payload.ok, true);

    const page = await fetch(`${baseUrl}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /ИжБС LMS/);
  });
});

test('public catalog is available without login', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/public');

    assert.equal(response.status, 200);
    assert.ok(payload.courses.length >= 15);
    assert.ok(payload.categories.length >= 8);
    assert.equal(payload.users, undefined);
  });
});

test('api supports browser preflight requests', async () => {
  await withServer(async ({ baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'file://',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type'
      }
    });

    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');
  });
});

test('admin can log in and receives dashboard data', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/login', {
      method: 'POST',
      body: {
        email: 'admin@company.local',
        password: 'admin123'
      }
    });

    assert.equal(response.status, 200);
    assert.equal(payload.user.id, 'user_admin');
    assert.equal(payload.dashboard.me.role, 'admin');
    assert.ok(payload.dashboard.summary.courses >= 4);
    assert.ok(payload.dashboard.auditLog.length >= 1);
  });
});

test('wrong credentials are rejected', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/login', {
      method: 'POST',
      body: {
        email: 'admin@company.local',
        password: 'wrong'
      }
    });

    assert.equal(response.status, 401);
    assert.ok(payload.error);
  });
});

test('new employee can register and receives required courses', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/register', {
      method: 'POST',
      body: {
        name: 'Тестовый Сотрудник',
        email: 'new.employee@company.local',
        password: '1234',
        position: 'Стажер',
        departmentId: 'dep_it'
      }
    });

    assert.equal(response.status, 201);
    assert.equal(payload.user.role, 'employee');
    assert.ok(payload.dashboard.enrollments.length >= 1);
    assert.ok(payload.dashboard.enrollments.every((item) => item.userId === payload.user.id));
  });
});

test('registration with leader position assigns manager role and reports access', async () => {
  await withServer(async ({ baseUrl }) => {
    const cases = [
      { email: 'new.leader@company.local', position: 'Руководитель' },
      { email: 'new.chief@company.local', position: 'Начальник' }
    ];

    for (const entry of cases) {
      const { response, payload } = await request(baseUrl, '/api/register', {
        method: 'POST',
        body: {
          name: 'Тестовый Руководитель',
          email: entry.email,
          password: '1234',
          position: entry.position,
          departmentId: 'dep_it'
        }
      });

      assert.equal(response.status, 201);
      assert.equal(payload.user.role, 'manager');
      assert.ok(Array.isArray(payload.dashboard.allEnrollments));
      assert.ok(Array.isArray(payload.dashboard.auditLog));
    }
  });
});

test('employee dashboard shows only personal enrollments', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/dashboard', {
      userId: 'user_alex'
    });

    assert.equal(response.status, 200);
    assert.ok(payload.enrollments.length > 0);
    assert.ok(payload.enrollments.every((item) => item.userId === 'user_alex'));
  });
});

test('manager dashboard is limited to manager department', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/dashboard', {
      userId: 'user_manager'
    });

    assert.equal(response.status, 200);
    assert.ok(payload.users.length > 0);
    assert.ok(payload.users.every((user) => user.departmentId === 'dep_production'));
    assert.ok(payload.allEnrollments.every((item) => item.user.departmentId === 'dep_production'));
  });
});

test('manager enrollment export is limited to manager department', async () => {
  await withServer(async ({ baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/export/enrollments`, {
      headers: { 'X-User-Id': 'user_manager' }
    });
    const csv = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/csv/);
    assert.match(csv, /Производство БПЛА/);
    assert.doesNotMatch(csv, /Отдел информационных систем/);
  });
});

test('user can update profile photo', async () => {
  await withServer(async ({ baseUrl }) => {
    const photoData = 'data:image/png;base64,iVBORw0KGgo=';
    const { response, payload } = await request(baseUrl, '/api/profile/photo', {
      method: 'PATCH',
      userId: 'user_alex',
      body: { photoData }
    });

    assert.equal(response.status, 200);
    assert.equal(payload.user.photoData, photoData);
    assert.equal(payload.dashboard.me.photoData, photoData);
  });
});

test('certificate export returns scoped csv', async () => {
  await withServer(async ({ baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/export/certificates`, {
      headers: { 'X-User-Id': 'user_admin' }
    });
    const csv = await response.text();

    assert.equal(response.status, 200);
    assert.match(csv, /Номер/);
    assert.match(csv, /Курс/);
  });
});

test('admin dashboard includes all departments', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/dashboard', {
      userId: 'user_admin'
    });

    const departments = new Set(payload.users.map((user) => user.departmentId));

    assert.equal(response.status, 200);
    assert.ok(departments.has('dep_production'));
    assert.ok(departments.has('dep_it'));
    assert.ok(departments.has('dep_quality'));
  });
});

test('hr dashboard includes all departments but cannot administer courses', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/dashboard', {
      userId: 'user_hr'
    });

    const departments = new Set(payload.users.map((user) => user.departmentId));

    assert.equal(response.status, 200);
    assert.ok(departments.has('dep_production'));
    assert.ok(departments.has('dep_it'));
    assert.ok(departments.has('dep_quality'));

    const forbidden = await request(baseUrl, '/api/courses', {
      method: 'POST',
      userId: 'user_hr',
      body: {
        title: 'HR draft',
        categoryId: 'cat_safety',
        format: 'mixed',
        durationHours: 1,
        required: false,
        audience: 'All',
        description: 'Draft course',
        competencies: []
      }
    });

    assert.equal(forbidden.response.status, 403);
  });
});

test('employee cannot export reports', async () => {
  await withServer(async ({ baseUrl }) => {
    const response = await fetch(`${baseUrl}/api/export/enrollments`, {
      headers: { 'X-User-Id': 'user_alex' }
    });

    assert.equal(response.status, 403);
  });
});

test('manager cannot update another department enrollment', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response } = await request(baseUrl, '/api/enrollments/enroll_004', {
      method: 'PATCH',
      userId: 'user_manager',
      body: { progress: 100 }
    });

    assert.equal(response.status, 403);
  });
});

test('only admin can create a course', async () => {
  await withServer(async ({ baseUrl }) => {
    const courseBody = {
      title: 'Работа с клиентскими обращениями',
      categoryId: 'cat_sales',
      format: 'moodle-course',
      durationHours: 2,
      required: false,
      audience: 'Отдел продаж',
      description: 'Курс по обработке обращений и контролю качества.',
      competencies: ['CRM', 'Сервис']
    };

    const created = await request(baseUrl, '/api/courses', {
      method: 'POST',
      userId: 'user_admin',
      body: courseBody
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.course.title, courseBody.title);

    const managerForbidden = await request(baseUrl, '/api/courses', {
      method: 'POST',
      userId: 'user_manager',
      body: courseBody
    });
    assert.equal(managerForbidden.response.status, 403);

    const forbidden = await request(baseUrl, '/api/courses', {
      method: 'POST',
      userId: 'user_alex',
      body: courseBody
    });
    assert.equal(forbidden.response.status, 403);
  });
});

test('completed enrollment creates certificate', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/enrollments/enroll_002', {
      method: 'PATCH',
      userId: 'user_alex',
      body: { progress: 100, score: 91 }
    });

    assert.equal(response.status, 200);
    assert.equal(payload.enrollment.status, 'completed');
    assert.ok(payload.dashboard.certificates.some((item) => item.enrollmentId === 'enroll_002'));
  });
});

test('quiz attempt calculates score and completes course when passed', async () => {
  await withServer(async ({ baseUrl }) => {
    const { response, payload } = await request(baseUrl, '/api/attempts', {
      method: 'POST',
      userId: 'user_alex',
      body: {
        quizId: 'quiz_safety',
        enrollmentId: 'enroll_002',
        answers: {
          q1: 'Сообщить руководителю и ограничить доступ',
          q2: 'По регламенту организации',
          q3: 'В системе обучения и журнале инструктажей',
          q4: 'Да, для всех операций с электроникой',
          q5: '15–25 °C'
        }
      }
    });

    assert.equal(response.status, 201);
    assert.equal(payload.attempt.score, 100);
    assert.equal(payload.attempt.passed, true);
    assert.equal(payload.dashboard.enrollments.find((item) => item.id === 'enroll_002').status, 'completed');
  });
});
