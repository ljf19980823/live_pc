const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')
const babelRequire = createRequire(require.resolve('@vue/cli-plugin-babel/package.json'))
const babel = babelRequire('@babel/core')
const compiler = require('vue/compiler-sfc')
const root = path.resolve(__dirname, '..')
const plain = value => JSON.parse(JSON.stringify(value))
const deferred = () => {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function loadModule(filename, mocks = {}, globals = {}) {
  let source = fs.readFileSync(path.join(root, filename), 'utf8')
  if (filename.endsWith('.vue')) source = compiler.parseComponent(source).script.content
  const { code } = babel.transformSync(source, {
    filename, babelrc: false, configFile: false,
    plugins: [babelRequire.resolve('@babel/plugin-transform-modules-commonjs')]
  })
  const module = { exports: {} }
  vm.runInNewContext(code, {
    module, exports: module.exports, setTimeout, clearTimeout,
    console: { log() {}, error() {}, warn() {} },
    require: name => mocks[name] || {},
    ...globals
  }, { filename })
  return module.exports
}

function instanceOf(definition, props = {}, extras = {}) {
  const instance = { ...props, ...extras }
  Object.assign(instance, definition.data.call(instance))
  for (const [name, method] of Object.entries(definition.methods)) instance[name] = method.bind(instance)
  for (const [name, getter] of Object.entries(definition.computed || {})) {
    Object.defineProperty(instance, name, { get: () => getter.call(instance) })
  }
  return instance
}

function harness(api = {}, globals = {}) {
  const events = [], messages = [], calls = []
  const definition = loadModule('src/views/teacher/Online/components/SupplementAfterQuizDialog.vue', {
    '@/api/modules/teacher': {
      getAfterQuizSupplementStudents: async (...args) => {
        calls.push(['get', ...args])
        return api.get ? api.get(...args) : { data: { list: [], total: 0 } }
      },
      supplementAfterQuizStudents: async (...args) => {
        calls.push(['post', ...args])
        return api.post ? api.post(...args) : { data: { addedCount: 2, skippedCount: 1 } }
      },
      getAfterQuizSupplementClasses: async (...args) => {
        calls.push(['getClasses', ...args])
        return api.getClasses ? api.getClasses(...args) : { data: { list: [], total: 0 } }
      },
      supplementAfterQuizClasses: async (...args) => {
        calls.push(['postClasses', ...args])
        return api.postClasses ? api.postClasses(...args) : { data: { addedClassCount: 1, skippedClassCount: 1, addedStudentCount: 47, skippedStudentCount: 38 } }
      }
    }
  }, globals).default
  const instance = instanceOf(definition, { quiz: { examConfigId: 'quiz-1', name: '课后测' }, classOptions: [] }, {
    $emit: (...args) => events.push(args),
    $message: { warning: text => messages.push(text) }
  })
  return { instance, definition, events, messages, calls }
}

const student = (id, fields = {}) => ({ studentId: String(id), issued: false, finishStatus: null, classNames: [], ...fields })

test('API wrappers use the configuration ID, JSON payload and shared request config', async () => {
  const calls = []
  const api = loadModule('src/api/modules/teacher.js', {
    '@/utils/request': {
      get: (...args) => calls.push(['get', ...args]),
      post: (...args) => calls.push(['post', ...args])
    }
  })
  api.getAfterQuizSupplementStudents('config/1', { issued: 'false' }, { skipErrorMessage: true })
  api.supplementAfterQuizStudents('config/1', { studentIds: ['s1'] })
  api.getAfterQuizSupplementClasses('config/1', { keyword: '数学', pageNum: 2, pageSize: 50 }, { skipErrorMessage: true })
  api.supplementAfterQuizClasses('config/1', { classIds: ['c1'] })
  assert.deepEqual(plain(calls), [
    ['get', '/edu/after/quiz/config%2F1/supplement/students', { issued: 'false' }, { skipErrorMessage: true }],
    ['post', '/edu/after/quiz/config%2F1/supplement/students', { studentIds: ['s1'] }, {}],
    ['get', '/edu/after/quiz/config%2F1/supplement/classes', { keyword: '数学', pageNum: 2, pageSize: 50 }, { skipErrorMessage: true }],
    ['post', '/edu/after/quiz/config%2F1/supplement/classes', { classIds: ['c1'] }, {}]
  ])
})

test('default and filtered queries follow the documented pagination contract', async () => {
  const { instance: c, calls } = harness()
  await c.loadStudents()
  assert.deepEqual(plain(calls[0]), ['get', 'quiz-1', { issued: 'false', includeClassNames: true, pageNum: 1, pageSize: 20 }, { skipErrorMessage: true }])
  Object.assign(c, { keyword: ' 张三 ', classId: 'c1', issued: 'all', pageNum: 3 })
  await c.loadStudents()
  assert.deepEqual(plain(calls[1][2]), { keyword: '张三', classId: 'c1', issued: 'all', includeClassNames: true, pageNum: 3, pageSize: 20 })
})

test('page size changes reset to page one, preserve filters/selection and use the selected size in subsequent pages', async () => {
  const { instance: c, calls } = harness()
  Object.assign(c, { keyword: '张三', classId: 'c1', issued: 'all', selectedStudentIds: ['selected'] })
  for (const size of [50, 100, 500, 20]) {
    c.pageNum = 3
    c.changePageSize(size)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(c.pageNum, 1)
    assert.equal(c.pageSize, size)
    assert.deepEqual(plain(calls.at(-1)[2]), { keyword: '张三', classId: 'c1', issued: 'all', includeClassNames: true, pageNum: 1, pageSize: size })
    assert.deepEqual(plain(c.selectedStudentIds), ['selected'])
  }
  c.changePage(2)
  assert.equal(calls.at(-1)[2].pageNum, 2)
  assert.equal(calls.at(-1)[2].pageSize, 20)
  await new Promise(resolve => setImmediate(resolve))
  const count = calls.length
  c.submitting = true
  c.changePageSize(500)
  c.submitting = false
  c.loading = true
  c.changePageSize(50)
  assert.equal(calls.length, count)
  assert.equal(c.pageSize, 20)
})

test('normalization deduplicates IDs and only unissued students can be selected', async () => {
  const { instance: c } = harness({ get: async () => ({ data: { total: 5, list: [
    student(1), student(1), student(2, { issued: true, finishStatus: '0' }),
    student(3, { issued: true, finishStatus: '1' }), student(4, { classNames: null }), null
  ] } }) })
  await c.loadStudents()
  assert.equal(c.students.length, 4)
  assert.deepEqual(plain(c.selectableStudents.map(s => s.studentId)), ['1', '4'])
  assert.deepEqual(plain(c.students[3].classNames), [])
  assert.deepEqual(plain(c.students.map(c.statusLabel)), ['未发放', '已发放', '已交卷', '未发放'])
  c.toggleStudent(c.students[1], true)
  c.toggleStudent(c.students[2], true)
  assert.equal(c.selectedStudentIds.length, 0)
})

test('cross-page selection is deduplicated and page deselection preserves other pages', () => {
  const { instance: c } = harness()
  c.students = [student(1), student(2)]
  c.toggleStudent(c.students[0], true)
  c.toggleStudent(c.students[0], true)
  c.togglePage(true)
  assert.deepEqual(plain(c.selectedStudentIds), ['1', '2'])
  c.students = [student(3), student(4, { issued: true })]
  c.togglePage(true)
  assert.deepEqual(plain(c.selectedStudentIds), ['1', '2', '3'])
  assert.equal(c.allPageSelected, true)
  c.togglePage(false)
  assert.deepEqual(plain(c.selectedStudentIds), ['1', '2'])
  c.clearSelection()
  assert.equal(c.selectedStudentIds.length, 0)
})

test('500-person limit rejects extra individual/bulk selection and restores native checkbox state', () => {
  const { instance: c, messages } = harness()
  c.selectedStudentIds = Array.from({ length: 500 }, (_, i) => String(i))
  c.students = [student(499), student(500)]
  const input = { checked: true, indeterminate: false }
  c.toggleStudent(c.students[1], true, input)
  assert.equal(input.checked, false)
  c.togglePage(true, input)
  assert.equal(c.selectedStudentIds.length, 500)
  assert.equal(input.checked, false)
  assert.equal(input.indeterminate, true)
  assert.equal(messages.length, 2)
  c.toggleStudent(c.students[0], false)
  c.toggleStudent(c.students[1], true)
  assert.equal(c.selectedStudentIds.length, 500)
  assert(c.selectedStudentIds.includes('500'))
})

test('latest query wins even if an older success or failure arrives later', async () => {
  const requests = [deferred(), deferred(), deferred()]
  let i = 0
  const { instance: c } = harness({ get: () => requests[i++].promise })
  const first = c.loadStudents()
  const second = c.loadStudents()
  requests[1].resolve({ data: { list: [student('new')], total: 1 } })
  await second
  requests[0].resolve({ data: { list: [student('old')], total: 10 } })
  await first
  assert.equal(c.students[0].studentId, 'new')
  const third = c.loadStudents()
  c.listRequestId += 1
  requests[2].reject(new Error('old failure'))
  await third
  assert.equal(c.loadError, '')
})

test('typing invalidates requests immediately, resets page and preserves cross-filter selection', async () => {
  const pending = deferred()
  let scheduled
  const { instance: c } = harness({ get: () => pending.promise }, {
    setTimeout: fn => { scheduled = fn; return 1 }, clearTimeout() {}
  })
  c.pageNum = 3
  c.selectedStudentIds = ['selected']
  const request = c.loadStudents()
  c.keyword = 'new'
  c.scheduleSearch()
  pending.resolve({ data: { list: [student('old')], total: 1 } })
  await request
  assert.equal(c.students.length, 0)
  assert.equal(c.loading, true)
  assert.equal(c.pageNum, 1)
  assert.equal(typeof scheduled, 'function')
  assert.deepEqual(plain(c.selectedStudentIds), ['selected'])
})

test('newly issued students are removed from existing selections', async () => {
  const { instance: c } = harness({ get: async () => ({ data: { list: [student(1, { issued: true })], total: 1 } }) })
  c.selectedStudentIds = ['1', 'other-page']
  await c.loadStudents()
  assert.deepEqual(plain(c.selectedStudentIds), ['other-page'])
})

test('list failure is retryable without losing selected students; destruction ignores pending responses', async () => {
  let failed = true
  const { instance: c, definition } = harness({ get: async () => {
    if (failed) throw new Error('offline')
    return { data: { list: [student(1)], total: 1 } }
  } })
  c.selectedStudentIds = ['other-page']
  await c.loadStudents()
  assert(c.loadError)
  assert.equal(c.loading, false)
  failed = false
  await c.loadStudents()
  assert.equal(c.loadError, '')
  assert.deepEqual(plain(c.selectedStudentIds), ['other-page'])
  const request = c.loadStudents()
  definition.beforeDestroy.call(c)
  c.students = []
  await request
  assert.equal(c.students.length, 0)
})

test('empty/loading/error submissions are blocked; pending submission blocks duplicate requests and close', async () => {
  const pending = deferred()
  const { instance: c, calls, events } = harness({ post: () => pending.promise })
  await c.submit()
  c.selectedStudentIds = ['1', '1', '2']
  c.loading = true
  await c.submit()
  c.loading = false
  c.loadError = 'error'
  await c.submit()
  assert.equal(calls.length, 0)
  c.loadError = ''
  const request = c.submit()
  await c.submit()
  c.close()
  c.clearSelection()
  assert.equal(calls.length, 1)
  assert.equal(events.length, 0)
  assert.deepEqual(plain(calls[0]), ['post', 'quiz-1', { studentIds: ['1', '2'] }, { skipErrorMessage: true }])
  pending.resolve({ data: { addedCount: 1, skippedCount: 1 } })
  await request
  assert.deepEqual(plain(events), [['published', { addedCount: 1, skippedCount: 1 }]])
})

test('failed submission retains selection for retry and re-opening starts with an empty selection', async () => {
  let failed = true
  const { instance: c, events } = harness({ post: async () => {
    if (failed) throw new Error('offline')
    return { data: { addedCount: 1, skippedCount: 0 } }
  } })
  c.selectedStudentIds = ['1']
  await c.submit()
  assert(c.submitError.includes('offline'))
  assert.equal(c.submitting, false)
  assert.deepEqual(plain(c.selectedStudentIds), ['1'])
  assert.equal(events.length, 0)
  failed = false
  await c.submit()
  assert.equal(events[0][0], 'published')
  assert.equal(c.submitError, '')
  assert.equal(harness().instance.selectedStudentIds.length, 0)
})

function onlineHarness(user = { userId: 'teacher-1' }, api = {}) {
  const messages = []
  const definition = loadModule('src/views/teacher/Online/index.vue', {
    '@/api/modules/teacher': api,
    '@/utils/auth': { getUserInfo: () => user },
    vuex: { mapGetters: () => ({}) }
  }).default
  const instance = instanceOf(definition, {}, {
    $message: {
      success: text => messages.push(['success', text]),
      warning: text => messages.push(['warning', text])
    }
  })
  instance.isTeacher = true
  return { instance, messages }
}

test('only the publishing teacher can see/open the menu; missing IDs and student roles fail closed', () => {
  const { instance: c } = onlineHarness()
  const quiz = { examConfigId: 'config-1', teacherId: 'teacher-1' }
  assert(c.canSupplementQuiz(quiz))
  assert.equal(c.canSupplementQuiz({ ...quiz, teacherId: 'another' }), false)
  assert.equal(c.canSupplementQuiz({ examConfigId: 'config-1', teacherName: 'same name' }), false)
  assert.equal(c.canSupplementQuiz({ teacherId: 'teacher-1' }), false)
  c.openSupplementQuiz({ ...quiz, teacherId: 'another' })
  assert.equal(c.supplementQuiz, null)
  c.openSupplementQuiz(quiz)
  assert.equal(c.supplementQuiz.examConfigId, 'config-1')
  c.isTeacher = false
  assert.equal(c.canSupplementQuiz(quiz), false)
  assert(onlineHarness({ id: 123 }).instance.canSupplementQuiz({ examConfigId: 'config', teacherId: '123' }))
})

test('successful submission refreshes the current list filters/page; refresh failure preserves data and reports separately', async () => {
  const calls = []
  const { instance: c, messages } = onlineHarness(undefined, {
    getAfterQuizTeacherList: async (...args) => { calls.push(args); throw new Error('offline') }
  })
  const saved = { examConfigId: 'config-1' }
  Object.assign(c, { quizList: [saved], quizTotal: 42, quizTotalPage: 3, quizPageNum: 2, quizSubjectId: 'math', supplementQuiz: saved })
  await c.onSupplementPublished({ addedCount: 2, skippedCount: 1 })
  assert.equal(c.supplementQuiz, null)
  assert.equal(c.quizPageNum, 2)
  assert.equal(c.quizTotal, 42)
  assert.equal(c.quizList[0], saved)
  assert.deepEqual(plain(calls[0]), [{ teacherId: 'teacher-1', pageNum: 2, pageSize: 20, subjectId: 'math' }, { skipErrorMessage: true }])
  assert.equal(messages[0][0], 'success')
  assert(messages[0][1].includes('新增 2 人，跳过 1 人'))
  assert.equal(messages[1][0], 'warning')
  assert(messages[1][1].includes('列表刷新失败'))
})

const classRow = (id, fields = {}) => ({ classId: String(id), className: '数学班' + id, linked: true, studentCount: 40, issuedStudentCount: 38, unissuedStudentCount: 2, ...fields })
const tick = () => new Promise(resolve => setImmediate(resolve))

test('class queries only send class search and pagination parameters, independent of student filters', async () => {
  const { instance: c, calls } = harness()
  await c.loadClasses()
  assert.deepEqual(plain(calls[0]), ['getClasses', 'quiz-1', { pageNum: 1, pageSize: 20 }, { skipErrorMessage: true }])
  Object.assign(c, { classKeyword: ' 数学 ', classPageNum: 3, classPageSize: 100, keyword: '张三', classId: 'old-class', issued: 'all' })
  await c.loadClasses()
  assert.deepEqual(plain(calls[1][2]), { keyword: '数学', pageNum: 3, pageSize: 100 })
})

test('linked, fully-issued and empty classes remain selectable; class selection never counts students', async () => {
  const { instance: c } = harness({ getClasses: async () => ({ data: { total: 3, list: [
    classRow(1, { studentCount: 1200 }), classRow(1),
    classRow(2, { unissuedStudentCount: 0 }), classRow(3, { linked: false, studentCount: 0, unissuedStudentCount: 0 }), null
  ] } }) })
  c.activeMode = 'classes'
  await c.loadClasses()
  assert.equal(c.classes.length, 3)
  assert.equal(c.activeSelectableRows.length, 3)
  c.toggleActivePage(true)
  assert.deepEqual(plain(c.selectedClassIds), ['1', '2', '3'])
  assert(c.allActivePageSelected)
  await c.loadClasses()
  assert.deepEqual(plain(c.selectedClassIds), ['1', '2', '3'], 'linked=true or zero pending must not remove selections')
})

test('mode switches lazily load classes and retain independent filters, pages and selections', async () => {
  const { instance: c, calls } = harness()
  Object.assign(c, { keyword: '张三', pageNum: 3, pageSize: 50, selectedStudentIds: ['s1'], classKeyword: '数学', selectedClassIds: ['c1'] })
  c.switchMode('classes')
  await tick()
  assert.equal(calls[0][0], 'getClasses')
  assert.equal(c.activeKeyword, '数学')
  assert.deepEqual(plain(c.activeSelectedIds), ['c1'])
  c.classPageNum = 2
  c.classPageSize = 100
  c.switchMode('students')
  assert.equal(c.activeKeyword, '张三')
  assert.equal(c.activePageNum, 3)
  assert.equal(c.activePageSize, 50)
  assert.deepEqual(plain(c.activeSelectedIds), ['s1'])
  c.switchMode('classes')
  assert.equal(calls.length, 1, 'loaded class state is retained')
  assert.equal(c.activePageNum, 2)
  assert.equal(c.activePageSize, 100)
  c.clearActiveSelection()
  assert.equal(c.selectedClassIds.length, 0)
  assert.deepEqual(plain(c.selectedStudentIds), ['s1'])
})

test('class page selection, cross-page deselection and the 500-class limit work independently of students', () => {
  const { instance: c, messages } = harness()
  c.activeMode = 'classes'
  c.selectedStudentIds = ['student-on-another-tab']
  c.classes = [classRow('a'), classRow('b')]
  c.toggleActiveRow(c.classes[0], true)
  c.toggleActiveRow(c.classes[0], true)
  c.toggleActivePage(true)
  c.classes = [classRow('c')]
  c.toggleActivePage(true)
  c.toggleActivePage(false)
  assert.deepEqual(plain(c.selectedClassIds), ['a', 'b'])
  c.selectedClassIds = Array.from({ length: 500 }, (_, i) => String(i))
  c.classes = [classRow(499), classRow(500)]
  const input = { checked: true, indeterminate: false }
  c.toggleActiveRow(c.classes[1], true, input)
  assert.equal(input.checked, false)
  c.toggleActivePage(true, input)
  assert.equal(input.checked, false)
  assert.equal(input.indeterminate, true)
  assert.equal(c.selectedClassIds.length, 500)
  assert.equal(messages.length, 2)
  assert(messages.every(text => text.includes('500 个班级')))
  assert.deepEqual(plain(c.selectedStudentIds), ['student-on-another-tab'])
})

test('class pagination supports every page size and retains class search/selection', async () => {
  const { instance: c, calls } = harness()
  Object.assign(c, { activeMode: 'classes', classKeyword: '数学', selectedClassIds: ['c1'] })
  for (const size of [50, 100, 500, 20]) {
    c.classPageNum = 4
    c.changeActivePageSize(size)
    await tick()
    assert.deepEqual(plain(calls.at(-1)[2]), { keyword: '数学', pageNum: 1, pageSize: size })
    assert.equal(c.activePageNum, 1)
    assert.deepEqual(plain(c.selectedClassIds), ['c1'])
  }
  c.changeActivePage(2)
  await tick()
  assert.equal(calls.at(-1)[2].pageNum, 2)
  assert.equal(c.pageNum, 1, 'student page is independent')
})

test('class search invalidates stale results during debounce, and responses cannot replace the student view', async () => {
  const old = deferred(), latest = deferred()
  let count = 0, scheduled
  const { instance: c } = harness({ getClasses: () => count++ ? latest.promise : old.promise }, {
    setTimeout: fn => { scheduled = fn; return 1 }, clearTimeout() {}
  })
  c.activeMode = 'classes'
  c.classPageNum = 3
  c.students = [student('student')]
  c.selectedClassIds = ['saved']
  const oldRequest = c.loadClasses()
  c.onKeywordInput('新班级')
  assert.equal(c.classPageNum, 1)
  old.resolve({ data: { list: [classRow('old')], total: 1 } })
  await oldRequest
  assert.equal(c.classes.length, 0)
  assert.equal(c.classLoading, true)
  assert.equal(typeof scheduled, 'function')
  const newRequest = c.loadClasses()
  c.switchMode('students')
  latest.resolve({ data: { list: [classRow('new')], total: 1 } })
  await newRequest
  assert.equal(c.activeRows[0].studentId, 'student')
  assert.equal(c.classes[0].classId, 'new')
  assert.deepEqual(plain(c.selectedClassIds), ['saved'])
})

test('class query failure preserves selection for retry; destroyed dialogs ignore pending class responses', async () => {
  let fail = true
  const pending = deferred()
  const { instance: c, definition } = harness({ getClasses: async () => {
    if (fail) throw new Error('offline')
    return pending.promise
  } })
  c.activeMode = 'classes'
  c.selectedClassIds = ['saved']
  await c.loadClasses()
  assert(c.classLoadError.includes('加载失败'))
  assert.equal(c.activeLoading, false)
  assert.deepEqual(plain(c.selectedClassIds), ['saved'])
  fail = false
  const request = c.reloadActiveList()
  definition.beforeDestroy.call(c)
  pending.resolve({ data: { list: [classRow('new')], total: 1 } })
  await request
  assert.equal(c.classes.length, 0)
})

test('class submission only posts distinct class IDs, blocks duplicate submits/mode switches and emits the mode', async () => {
  const pending = deferred()
  const { instance: c, calls, events } = harness({ postClasses: () => pending.promise })
  c.activeMode = 'classes'
  c.selectedStudentIds = ['not-posted']
  await c.submit()
  assert.equal(calls.length, 0, 'student selection must not enable class submission')
  c.selectedClassIds = ['c1', 'c2', 'c1']
  const request = c.submit()
  await c.submit()
  c.switchMode('students')
  c.close()
  c.clearActiveSelection()
  assert.equal(c.activeMode, 'classes')
  assert.equal(events.length, 0)
  assert.deepEqual(plain(calls), [['postClasses', 'quiz-1', { classIds: ['c1', 'c2'] }, { skipErrorMessage: true }]])
  pending.resolve({ data: { addedClassCount: 1, skippedClassCount: 1, addedStudentCount: 47, skippedStudentCount: 38 } })
  await request
  assert.deepEqual(plain(events), [['published', { addedClassCount: 1, skippedClassCount: 1, addedStudentCount: 47, skippedStudentCount: 38 }, 'classes']])
})

test('failed class submission retains selection and can be retried without touching student selections', async () => {
  let fail = true
  const { instance: c, events } = harness({ postClasses: async () => {
    if (fail) throw new Error('offline')
    return { data: { addedClassCount: 1, skippedClassCount: 0, addedStudentCount: 0, skippedStudentCount: 0 } }
  } })
  Object.assign(c, { activeMode: 'classes', selectedClassIds: ['empty-class'], selectedStudentIds: ['student'] })
  await c.submit()
  assert(c.submitError.includes('offline'))
  assert.equal(c.submitting, false)
  assert.deepEqual(plain(c.selectedClassIds), ['empty-class'])
  fail = false
  await c.submit()
  assert.equal(events[0][2], 'classes')
  assert.deepEqual(plain(c.selectedStudentIds), ['student'])
  assert.equal(harness().instance.selectedClassIds.length, 0)
})

test('parent shows all four class counts and refreshes even when only class associations were added', async () => {
  for (const counts of [
    { addedClassCount: 1, skippedClassCount: 1, addedStudentCount: 47, skippedStudentCount: 38 },
    { addedClassCount: 1, skippedClassCount: 0, addedStudentCount: 0, skippedStudentCount: 0 },
    { addedClassCount: 0, skippedClassCount: 2, addedStudentCount: 0, skippedStudentCount: 85 }
  ]) {
    let refreshed = 0
    const { instance: c, messages } = onlineHarness(undefined, { getAfterQuizTeacherList: async () => { refreshed++; return { data: { list: [], total: 0 } } } })
    await c.onSupplementPublished(counts, 'classes')
    assert.equal(c.supplementQuiz, null)
    assert.equal(refreshed, 1)
    const message = messages[0][1]
    assert(message.includes(`新增关联 ${counts.addedClassCount} 个班级`))
    assert(message.includes(`新增发放 ${counts.addedStudentCount} 名学生`))
    assert(message.includes(`跳过 ${counts.skippedClassCount} 个已关联或重复班级、${counts.skippedStudentCount} 名已发放学生`))
    assert.equal(message.includes('本次无需新增发放学生'), !counts.addedClassCount && !counts.addedStudentCount)
  }
})
