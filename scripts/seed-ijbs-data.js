const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data', 'db.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

db.departments = [
  { id: 'dep_hr', name: 'Отдел персонала и обучения' },
  { id: 'dep_production', name: 'Производство БПЛА' },
  { id: 'dep_design', name: 'Конструкторское бюро' },
  { id: 'dep_it', name: 'Отдел информационных систем' },
  { id: 'dep_finance', name: 'Финансовый отдел' },
  { id: 'dep_quality', name: 'Отдел технического контроля' },
  { id: 'dep_logistics', name: 'Склад и логистика' }
];

db.categories = [
  { id: 'cat_onboarding', name: 'Вводное обучение ИжБС' },
  { id: 'cat_safety', name: 'Промышленная безопасность' },
  { id: 'cat_sales', name: 'Производство и сборка БПЛА' },
  { id: 'cat_it', name: 'Информационные системы' },
  { id: 'cat_finance', name: 'Финансы и закупки' },
  { id: 'cat_quality', name: 'Контроль качества' },
  { id: 'cat_design', name: 'Конструкторская подготовка' },
  { id: 'cat_logistics', name: 'Склад и логистика' },
  { id: 'cat_management', name: 'Управление производством' }
];

db.users = [
  {
    id: 'user_admin',
    name: 'Анна Морозова',
    email: 'admin@company.local',
    password: 'admin123',
    role: 'admin',
    position: 'Администратор LMS ИжБС',
    departmentId: 'dep_hr'
  },
  {
    id: 'user_hr',
    name: 'Мария Сергеева',
    email: 'hr@company.local',
    password: 'hr123',
    role: 'hr',
    position: 'Специалист по обучению персонала',
    departmentId: 'dep_hr'
  },
  {
    id: 'user_manager',
    name: 'Игорь Павлов',
    email: 'manager@company.local',
    password: 'manager123',
    role: 'manager',
    position: 'Начальник производства БПЛА',
    departmentId: 'dep_production'
  },
  {
    id: 'user_alex',
    name: 'Алексей Иванов',
    email: 'alex@company.local',
    password: 'alex123',
    role: 'employee',
    position: 'Оператор сборки БПЛА',
    departmentId: 'dep_production'
  },
  {
    id: 'user_olga',
    name: 'Ольга Кузнецова',
    email: 'olga@company.local',
    password: 'olga123',
    role: 'employee',
    position: 'Инженер ОТК',
    departmentId: 'dep_quality'
  },
  {
    id: 'user_denis',
    name: 'Денис Смирнов',
    email: 'denis@company.local',
    password: 'denis123',
    role: 'employee',
    position: 'Системный аналитик',
    departmentId: 'dep_it'
  }
];

db.courses = [
  {
    id: 'course_welcome',
    title: 'Вводный курс сотрудника ИжБС',
    categoryId: 'cat_onboarding',
    format: 'moodle-course',
    durationHours: 3,
    required: true,
    audience: 'Все новые сотрудники ИжБС',
    description: 'Структура предприятия, режимные требования, производственный цикл БПЛА, маршруты допуска и правила работы в корпоративной LMS.',
    competencies: ['Регламенты ИжБС', 'Производственный контур', 'Корпоративные сервисы'],
    targetDepartments: ['dep_hr', 'dep_production', 'dep_design', 'dep_it', 'dep_finance', 'dep_quality', 'dep_logistics'],
    professions: ['Оператор сборки БПЛА', 'Инженер-конструктор', 'Системный аналитик', 'Экономист', 'Инженер ОТК', 'Логист'],
    moodleRef: 'IJBS-001',
    createdAt: '2026-05-01T08:00:00.000Z'
  },
  {
    id: 'course_safety',
    title: 'Промышленная безопасность при производстве БПЛА',
    categoryId: 'cat_safety',
    format: 'quiz-first',
    durationHours: 4,
    required: true,
    audience: 'Производство, ОТК, склад, конструкторское бюро',
    description: 'Требования охраны труда, ESD-защита, обращение с аккумуляторами, работа с испытательными стендами и действия при инцидентах.',
    competencies: ['Охрана труда', 'ESD-защита', 'Литиевые аккумуляторы', 'Инцидент-менеджмент'],
    targetDepartments: ['dep_production', 'dep_design', 'dep_quality', 'dep_logistics'],
    professions: ['Оператор сборки БПЛА', 'Инженер-конструктор', 'Инженер ОТК', 'Кладовщик-комплектовщик'],
    moodleRef: 'IJBS-102',
    createdAt: '2026-05-02T08:00:00.000Z'
  },
  {
    id: 'course_sales',
    title: 'Технологическая сборка и настройка дронов',
    categoryId: 'cat_sales',
    format: 'scorm',
    durationHours: 6,
    required: false,
    audience: 'Производство БПЛА и ОТК',
    description: 'Маршрут сборки рамы, монтаж электроники, первичная прошивка, калибровка контроллера, оформление производственной карты.',
    competencies: ['Сборка БПЛА', 'Контроллер полета', 'Калибровка', 'Производственная карта'],
    targetDepartments: ['dep_production', 'dep_quality'],
    professions: ['Оператор сборки БПЛА', 'Техник-настройщик БПЛА', 'Инженер ОТК'],
    moodleRef: 'IJBS-210',
    createdAt: '2026-05-03T08:00:00.000Z'
  },
  {
    id: 'course_security',
    title: 'Информационная безопасность ИжБС',
    categoryId: 'cat_it',
    format: 'mixed',
    durationHours: 2,
    required: true,
    audience: 'Все сотрудники с доступом к корпоративным системам',
    description: 'Доступы к PLM/ERP/MES, защита конструкторской документации, фишинг, пароли, персональные данные и правила обмена файлами.',
    competencies: ['PLM/ERP/MES', 'Защита КД', 'Кибергигиена', 'Персональные данные'],
    targetDepartments: ['dep_hr', 'dep_production', 'dep_design', 'dep_it', 'dep_finance', 'dep_quality', 'dep_logistics'],
    professions: ['Системный аналитик', 'Инженер-конструктор', 'Экономист', 'Оператор сборки БПЛА', 'Инженер ОТК'],
    moodleRef: 'IJBS-310',
    createdAt: '2026-05-04T08:00:00.000Z'
  },
  {
    id: 'course_finance_budget',
    title: 'Бюджетирование заказов на комплектующие БПЛА',
    categoryId: 'cat_finance',
    format: 'moodle-course',
    durationHours: 3,
    required: false,
    audience: 'Финансовый отдел, закупки, руководители проектов',
    description: 'Планирование бюджета партий БПЛА, контроль лимитов, заявки на комплектующие, сверка с производственным планом.',
    competencies: ['Бюджетирование', 'Закупки', 'ERP', 'План-факт анализ'],
    targetDepartments: ['dep_finance', 'dep_logistics', 'dep_production'],
    professions: ['Экономист', 'Специалист по закупкам', 'Руководитель производственного участка'],
    moodleRef: 'IJBS-420',
    createdAt: '2026-05-05T08:00:00.000Z'
  },
  {
    id: 'course_quality_acceptance',
    title: 'Приемочный контроль и оформление дефектов БПЛА',
    categoryId: 'cat_quality',
    format: 'mixed',
    durationHours: 5,
    required: false,
    audience: 'ОТК, производство, конструкторское бюро',
    description: 'Контрольные карты, фиксация несоответствий, фотофиксация дефектов, маршрутизация доработок и выпуск заключения ОТК.',
    competencies: ['Контроль качества', 'Дефектология', 'Маршрутизация доработок', 'Отчет ОТК'],
    targetDepartments: ['dep_quality', 'dep_production', 'dep_design'],
    professions: ['Инженер ОТК', 'Оператор сборки БПЛА', 'Инженер-конструктор'],
    moodleRef: 'IJBS-510',
    createdAt: '2026-05-06T08:00:00.000Z'
  },
  {
    id: 'course_design_plm',
    title: 'Работа с PLM и жизненным циклом изделия БПЛА',
    categoryId: 'cat_design',
    format: 'moodle-course',
    durationHours: 5,
    required: false,
    audience: 'Конструкторское бюро, ОТК, производство',
    description: 'Карточка изделия, версии конструкторской документации, маршруты согласования, изменения в спецификациях и связь PLM с производственным планом.',
    competencies: ['PLM', 'КД', 'Спецификации', 'Маршруты согласования'],
    targetDepartments: ['dep_design', 'dep_quality', 'dep_production'],
    professions: ['Инженер-конструктор', 'Инженер ОТК', 'Технолог производства'],
    moodleRef: 'IJBS-610',
    createdAt: '2026-05-07T08:00:00.000Z'
  },
  {
    id: 'course_design_bom',
    title: 'Ведение BOM и нормирование комплектующих',
    categoryId: 'cat_design',
    format: 'mixed',
    durationHours: 4,
    required: false,
    audience: 'КБ, производство, финансы и закупки',
    description: 'Формирование состава изделия, замены компонентов, нормы расхода, контроль дефицита и передача данных в ERP.',
    competencies: ['BOM', 'Нормирование', 'ERP', 'Замены компонентов'],
    targetDepartments: ['dep_design', 'dep_production', 'dep_finance', 'dep_logistics'],
    professions: ['Инженер-конструктор', 'Технолог производства', 'Экономист', 'Специалист по закупкам'],
    moodleRef: 'IJBS-611',
    createdAt: '2026-05-08T08:00:00.000Z'
  },
  {
    id: 'course_production_soldering',
    title: 'Пайка, монтаж и ESD-контроль электронных модулей',
    categoryId: 'cat_sales',
    format: 'scorm',
    durationHours: 6,
    required: false,
    audience: 'Производство БПЛА и ОТК',
    description: 'Рабочее место монтажника, пайка разъемов, контроль качества соединений, ESD-браслеты, маркировка плат и оформление результата операции.',
    competencies: ['Пайка', 'Монтаж электроники', 'ESD', 'Маркировка'],
    targetDepartments: ['dep_production', 'dep_quality'],
    professions: ['Монтажник РЭА', 'Оператор сборки БПЛА', 'Инженер ОТК'],
    moodleRef: 'IJBS-211',
    createdAt: '2026-05-09T08:00:00.000Z'
  },
  {
    id: 'course_production_firmware',
    title: 'Прошивка, калибровка и первичная диагностика автопилота',
    categoryId: 'cat_sales',
    format: 'quiz-first',
    durationHours: 5,
    required: false,
    audience: 'Техники-настройщики, производство, ОТК',
    description: 'Загрузка прошивки, проверка датчиков, калибровка IMU/компаса, базовая диагностика логов и передача изделия на стендовые испытания.',
    competencies: ['Автопилот', 'Калибровка', 'Диагностика логов', 'Стендовые испытания'],
    targetDepartments: ['dep_production', 'dep_quality'],
    professions: ['Техник-настройщик БПЛА', 'Оператор сборки БПЛА', 'Инженер ОТК'],
    moodleRef: 'IJBS-212',
    createdAt: '2026-05-10T08:00:00.000Z'
  },
  {
    id: 'course_testing_stands',
    title: 'Стендовые испытания узлов и финальная проверка БПЛА',
    categoryId: 'cat_quality',
    format: 'mixed',
    durationHours: 6,
    required: false,
    audience: 'ОТК, испытательная зона, производство',
    description: 'Проверка двигателей, ESC, телеметрии, полезной нагрузки, протокол испытаний и критерии допуска изделия к упаковке.',
    competencies: ['Стенды', 'ESC', 'Телеметрия', 'Протокол испытаний'],
    targetDepartments: ['dep_quality', 'dep_production'],
    professions: ['Инженер ОТК', 'Техник-настройщик БПЛА', 'Оператор испытательного стенда'],
    moodleRef: 'IJBS-512',
    createdAt: '2026-05-11T08:00:00.000Z'
  },
  {
    id: 'course_it_mes',
    title: 'Работа в MES: операции, маршруты и производственные статусы',
    categoryId: 'cat_it',
    format: 'moodle-course',
    durationHours: 4,
    required: false,
    audience: 'Производство, ОТК, ИС',
    description: 'Запуск операции, фиксация брака, смена статуса изделия, просмотр маршрутной карты и контроль незавершенного производства.',
    competencies: ['MES', 'Маршрутная карта', 'НЗП', 'Производственные статусы'],
    targetDepartments: ['dep_it', 'dep_production', 'dep_quality'],
    professions: ['Системный аналитик', 'Оператор сборки БПЛА', 'Инженер ОТК', 'Технолог производства'],
    moodleRef: 'IJBS-320',
    createdAt: '2026-05-12T08:00:00.000Z'
  },
  {
    id: 'course_it_support',
    title: 'Заявки в ИС и сопровождение рабочих мест производства',
    categoryId: 'cat_it',
    format: 'mixed',
    durationHours: 3,
    required: false,
    audience: 'Отдел информационных систем',
    description: 'Приоритеты инцидентов, обслуживание рабочих мест, учет оборудования, доступы к MES/ERP/PLM и коммуникация с производственными участками.',
    competencies: ['Service Desk', 'Доступы', 'Рабочие места', 'SLA'],
    targetDepartments: ['dep_it'],
    professions: ['Системный аналитик', 'Специалист технической поддержки', 'Администратор ИС'],
    moodleRef: 'IJBS-321',
    createdAt: '2026-05-13T08:00:00.000Z'
  },
  {
    id: 'course_finance_costing',
    title: 'Расчет себестоимости партии БПЛА',
    categoryId: 'cat_finance',
    format: 'moodle-course',
    durationHours: 4,
    required: false,
    audience: 'Финансовый отдел и руководители производства',
    description: 'Материалы, трудоемкость, накладные расходы, брак, пересчет себестоимости при замене комплектующих и выпуск управленческого отчета.',
    competencies: ['Себестоимость', 'Трудоемкость', 'План-факт', 'Управленческий отчет'],
    targetDepartments: ['dep_finance', 'dep_production'],
    professions: ['Экономист', 'Финансовый аналитик', 'Руководитель производственного участка'],
    moodleRef: 'IJBS-421',
    createdAt: '2026-05-14T08:00:00.000Z'
  },
  {
    id: 'course_logistics_warehouse',
    title: 'Адресное хранение и комплектование производственных заказов',
    categoryId: 'cat_logistics',
    format: 'scorm',
    durationHours: 4,
    required: false,
    audience: 'Склад и логистика, производство',
    description: 'Ячейки хранения, партии компонентов, FIFO/FEFO, комплектовочные листы, передача наборов на линию сборки и возврат остатков.',
    competencies: ['WMS', 'FIFO/FEFO', 'Комплектование', 'Учет партий'],
    targetDepartments: ['dep_logistics', 'dep_production'],
    professions: ['Кладовщик-комплектовщик', 'Логист', 'Оператор сборки БПЛА'],
    moodleRef: 'IJBS-710',
    createdAt: '2026-05-15T08:00:00.000Z'
  },
  {
    id: 'course_logistics_batteries',
    title: 'Хранение, маркировка и транспортировка аккумуляторов',
    categoryId: 'cat_logistics',
    format: 'quiz-first',
    durationHours: 3,
    required: true,
    audience: 'Склад, производство, ОТК',
    description: 'Температурный режим, маркировка, контроль состояния, безопасная транспортировка литиевых аккумуляторов и действия при повреждении упаковки.',
    competencies: ['Аккумуляторы', 'Маркировка', 'Температурный режим', 'Безопасная транспортировка'],
    targetDepartments: ['dep_logistics', 'dep_production', 'dep_quality'],
    professions: ['Кладовщик-комплектовщик', 'Оператор сборки БПЛА', 'Инженер ОТК'],
    moodleRef: 'IJBS-711',
    createdAt: '2026-05-16T08:00:00.000Z'
  },
  {
    id: 'course_management_shift',
    title: 'Управление сменой и контроль выполнения производственного плана',
    categoryId: 'cat_management',
    format: 'mixed',
    durationHours: 5,
    required: false,
    audience: 'Руководители участков и мастера смен',
    description: 'План смены, отклонения, узкие места, контроль НЗП, оперативные совещания, эскалации и ежедневная производственная отчетность.',
    competencies: ['План смены', 'НЗП', 'Отклонения', 'Производственный отчет'],
    targetDepartments: ['dep_production', 'dep_quality', 'dep_logistics'],
    professions: ['Руководитель производственного участка', 'Мастер смены', 'Начальник ОТК', 'Логист'],
    moodleRef: 'IJBS-810',
    createdAt: '2026-05-17T08:00:00.000Z'
  },
  {
    id: 'course_management_risks',
    title: 'Риски качества и разбор производственных инцидентов',
    categoryId: 'cat_management',
    format: 'moodle-course',
    durationHours: 4,
    required: false,
    audience: 'Руководители подразделений, ОТК, КБ',
    description: 'Классификация инцидентов, 5 Why, корректирующие действия, контроль повторяемости дефектов и отчет для руководства ИжБС.',
    competencies: ['5 Why', 'CAPA', 'Риски качества', 'Корректирующие действия'],
    targetDepartments: ['dep_production', 'dep_quality', 'dep_design'],
    professions: ['Руководитель производственного участка', 'Инженер ОТК', 'Инженер-конструктор'],
    moodleRef: 'IJBS-811',
    createdAt: '2026-05-18T08:00:00.000Z'
  }
];

db.lessons = [
  {
    id: 'lesson_safety_1',
    courseId: 'course_safety',
    order: 1,
    title: 'Основы охраны труда на производстве',
    content: 'Охрана труда — это система сохранения жизни и здоровья работников в процессе трудовой деятельности. На предприятии ИжБС действуют строгие требования безопасности для всех сотрудников.\n\nКлючевые моменты:\n• Каждый несчастный случай может быть предотвращен\n• Безопасность — ответственность каждого\n• Знание правил — залог вашего здоровья\n• Нарушение требований может привести к травмам или смертельному исходу',
    highlights: [
      'Личная ответственность за безопасность',
      'Немедленное сообщение об опасности',
      'Правильное использование СИЗ',
      'Знание маршрутов эвакуации'
    ]
  },
  {
    id: 'lesson_safety_2',
    courseId: 'course_safety',
    order: 2,
    title: 'ESD-защита и работа с электроникой',
    content: 'Электростатический разряд (ESD) может повредить чувствительные электронные компоненты. На производстве БПЛА используются микросхемы стоимостью в тысячи рублей.\n\nПравила ESD-защиты:\n• Носите ESD-браслет при работе с платами\n• Используйте антистатические коврики на рабочем месте\n• Прикасайтесь к заземляющей поверхности перед началом работы\n• Избегайте искусственных материалов, вызывающих статику\n• Всегда работайте в токопроводящей обуви',
    highlights: [
      'ESD-браслет обязателен',
      'Заземление рабочего места',
      'Правильное хранение компонентов',
      'Проверка исправности оборудования'
    ]
  },
  {
    id: 'lesson_safety_3',
    courseId: 'course_safety',
    order: 3,
    title: 'Обращение с литиевыми аккумуляторами',
    content: 'Литиевые аккумуляторы — источник энергии дронов, но требуют особого обращения. Неправильное хранение или транспортировка может привести к пожару.\n\nТребования хранения:\n• Температура 15–25°C\n• Влажность 40–70%\n• Вдали от легковоспламеняющихся материалов\n• В специальных контейнерах\n• Не допускается глубокий разряд (< 3V)\n\nПри повреждении упаковки:\n• Немедленно сообщить руководителю\n• Изолировать батарею\n• Не пытаться использовать\n• Поместить в безопасную зону',
    highlights: [
      'Соблюдение температурного режима',
      'Правильная маркировка',
      'Контроль состояния перед использованием',
      'Действия при обнаружении повреждений'
    ]
  },
  {
    id: 'lesson_security_1',
    courseId: 'course_security',
    order: 1,
    title: 'Введение в информационную безопасность ИжБС',
    content: 'Информационная безопасность — защита конфиденциальной информации предприятия от несанкционированного доступа, раскрытия или изменения.\n\nТипы защищаемой информации:\n• Конструкторская документация БПЛА\n• Технологические процессы производства\n• Контрактная информация\n• Персональные данные сотрудников\n• Коммерческие тайны\n\nОсновной принцип:\nЛюбая информация, полученная вами на работе, считается конфиденциальной до специального разрешения.',
    highlights: [
      'Классификация информации',
      'Уровни доступа',
      'Персональная ответственность',
      'Последствия утечек'
    ]
  },
  {
    id: 'lesson_security_2',
    courseId: 'course_security',
    order: 2,
    title: 'Пароли и аутентификация',
    content: 'Надежная аутентификация — первый уровень защиты информации. Слабые пароли — главная причина несанкционированного доступа.\n\nТребования к паролю:\n• Минимум 12 символов\n• Заглавные и строчные буквы\n• Цифры и специальные символы (!@#$%)\n• Уникален для каждого сервиса\n• Никогда не совпадает с логином\n\nНИКОГДА не:\n• Используйте дату рождения\n• Пишите пароль на стикере\n• Делитесь паролем с коллегами\n• Используйте один пароль везде\n• Выбираете простые последовательности (123456)',
    highlights: [
      'Критерии надежного пароля',
      'Двухфакторная аутентификация',
      'Смена пароля каждые 90 дней',
      'Восстановление доступа'
    ]
  },
  {
    id: 'lesson_sales_1',
    courseId: 'course_sales',
    order: 1,
    title: 'Маршрут сборки БПЛА: общий обзор',
    content: 'Сборка БПЛА состоит из нескольких этапов, каждый из которых критичен для качества готового изделия.\n\nОсновные этапы:\n1. Подготовка компонентов (проверка, калибровка)\n2. Сборка рамы (монтаж стоек и элементов)\n3. Установка электроники (ESC, ПРД, датчики)\n4. Монтаж двигателей и винтов\n5. Первичная прошивка\n6. Калибровка датчиков\n7. Стендовые испытания\n8. Финальная проверка ОТК\n\nВажно: Каждый этап должен быть задокументирован в маршрутной карте.',
    highlights: [
      'Порядок сборки',
      'Точки контроля качества',
      'Документирование процесса',
      'Время выполнения каждого этапа'
    ]
  },
  {
    id: 'lesson_sales_2',
    courseId: 'course_sales',
    order: 2,
    title: 'Работа с контроллером полета',
    content: 'Контроллер полета — «мозг» дрона. Правильная конфигурация определяет стабильность и управляемость БПЛА.\n\nОсновные компоненты:\n• Процессор (STM32 или аналогичный)\n• Акселерометр (IMU)\n• Гироскоп\n• Барометр\n• Компас (магнитометр)\n\nПроцесс калибровки:\n• Подключение через USB\n• Загрузка прошивки\n• Калибровка IMU на ровной поверхности\n• Калибровка компаса (8-образные движения)\n• Проверка параметров в логах',
    highlights: [
      'Архитектура контроллера',
      'Порядок калибровки',
      'Диагностика неполадок',
      'Обновление прошивки'
    ]
  }
];

db.auditLog = [
  {
    id: 'audit_seed_001',
    actorId: 'system',
    actorName: 'Система',
    actorRole: 'system',
    action: 'seed',
    targetUserId: null,
    targetCourseId: null,
    message: 'Подготовлена демонстрационная база ИжБС LMS',
    createdAt: '2026-05-20T08:00:00.000Z'
  }
];

fs.writeFileSync(dbPath, `${JSON.stringify(db, null, 2)}\n`, 'utf8');
console.log('ИжБС demo data updated');
