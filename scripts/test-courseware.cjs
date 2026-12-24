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
const coursewarePath = 'src/components/ClassroomCourseware/index.vue'
const tick = () => new Promise(resolve => setImmediate(resolve))
const plain = value => JSON.parse(JSON.stringify(value))
const deferred = () => {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function loadModule(filename, mocks = {}, globals = {}) {
  let source = fs.readFileSync(path.join(root, filename), 'utf8')
  if (filename.endsWith('.vue')) source = compiler.parseComponent(source).script.content
  const { code } = babel.transformSync(source, {
    filename,
    babelrc: false,
    configFile: false,
    plugins: [babelRequire.resolve('@babel/plugin-transform-modules-commonjs')]
  })
  const module = { exports: {} }
  vm.runInNewContext(code, {
    module, exports: module.exports, FormData, File, Blob, URL, setTimeout,
    console: { log() {}, error() {}, warn() {} },
    require(id) {
      if (Object.hasOwn(mocks, id)) return mocks[id]
      if (id.endsWith('.png')) return id
      if (id.endsWith('.vue')) return {}
      throw new Error('Unexpected import: ' + id)
    },
    ...globals
  }, { filename })
  return module.exports
}

const resource = loadModule('src/utils/resource.js', {
  '@/api/modules/teacher': {},
  '@/api/modules/student': {},
  '@/utils/playbackUrlExpiry': loadModule('src/utils/playbackUrlExpiry.js')
})

function componentInstance(definition, props = {}, extras = {}) {
  const instance = { ...extras }
  for (const [name, config] of Object.entries(definition.props || {})) instance[name] = config.default
  Object.assign(instance, props, definition.data.call(instance))
  for (const [name, method] of Object.entries(definition.methods)) instance[name] = method.bind(instance)
  for (const [name, getter] of Object.entries(definition.computed || {})) {
    Object.defineProperty(instance, name, { get: () => getter.call(instance) })
  }
  return instance
}

function harness({ role = 'TEACHER', props = {}, implementations = {}, globals = {} } = {}) {
  const calls = []
  const messages = []
  const api = {}
  for (const name of ['getSharedResourceList', 'uploadSharedResource', 'updateSharedResource', 'deleteSharedResource', 'updateCourseProgress']) {
    api[name] = async (...args) => {
      calls.push({ name, args })
      if (implementations[name]) return implementations[name](...args)
      return name === 'getSharedResourceList' ? { data: { list: [], total: 0 } } : { data: true }
    }
  }
  const definition = loadModule(coursewarePath, {
    '@/utils/auth': { getUserInfo: () => ({ role }) },
    '@/utils/resource': resource,
    '@/api/modules/resource': api,
    '@/api/modules/teacher': { updateCourseProgress: api.updateCourseProgress }
  }, { fetch() { throw new Error('Unexpected download') }, window: {}, ...globals }).default
  const instance = componentInstance(definition, { historyLessonId: 'history-1', active: true, ...props }, {
    $store: { state: { user: { userInfo: { role } } } },
    $message: Object.fromEntries(['success', 'warning', 'error'].map(name => [name, text => messages.push({ name, text })])),
    $refs: {},
    $nextTick: fn => fn()
  })
  return { instance, definition, calls, messages }
}

function listeningHarness(query, getResponse = async () => ({ data: [] })) {
  const calls = []
  const warnings = []
  const definition = loadModule('src/components/AIListening/index.vue', {
    'element-ui': { Message: value => warnings.push(value) },
    '@/utils/request': {
      get: (...args) => { calls.push(['get', ...args]); return getResponse(...args) },
      post: (...args) => { calls.push(['post', ...args]); return Promise.resolve({ data: [] }) }
    },
    '@/utils/auth': { getUserInfo: () => ({ role: 'TEACHER', userId: 'teacher-1' }) },
    '@/api': { batchLiveStatisticsLog: async payload => calls.push(['log', payload]) },
    '@/utils/classroomVideoPlayback': { refreshClassroomVideos: async () => { calls.push(['video']); return [] } },
    'markdown-it': require('markdown-it'),
    'markdown-it-texmath': require('markdown-it-texmath'),
    'katex': require('katex'),
    'katex/dist/katex.min.css': {}
  }, { setInterval, clearInterval, clearTimeout, window: { removeEventListener() {} } }).default
  const instance = componentInstance(definition, {}, { $route: { query }, $nextTick: fn => fn(), $refs: {} })
  return { instance, definition, calls, warnings }
}

function vueMethod(filename, name) {
  const parser = babelRequire('@babel/parser')
  const generate = babelRequire('@babel/generator').default
  const { script } = compiler.parseComponent(fs.readFileSync(path.join(root, filename), 'utf8'))
  const ast = parser.parse(script.content, { sourceType: 'module' })
  const component = ast.program.body.find(node => node.type === 'ExportDefaultDeclaration').declaration
  const methods = component.properties.find(node => node.key.name === 'methods')
  const method = methods.value.properties.find(node => node.key.name === name)
  return vm.runInNewContext('({' + generate(method).code + '}).' + name, {
    getUserInfo: () => ({ userId: 'teacher-1' }), console: { log() {} }
  })
}

test('pending classroom entrances use the live record ID without requiring a task or entering live', () => {
  for (const filename of ['src/views/teacher/Online/index.vue', 'src/views/Student/Online/index.vue']) {
    const routes = []
    vueMethod(filename, 'openCourseware').call({ $router: { push: route => routes.push(route) } }, {
      id: 'pending-live', liveLessonId: 'lesson-must-not-be-used', historyLessonId: 'history-must-not-be-used', name: '待启课堂'
    })
    assert.deepEqual(plain(routes), [{ name: 'AIListening', query: { mode: 'courseware', liveId: 'pending-live', meetingTitle: '待启课堂' } }])
  }
})

test('teacher uploads to a pending live record and students read the same resources', async () => {
  const resources = []
  const props = { historyLessonId: '', liveId: 'pending-live' }
  const { instance: teacher, calls } = harness({ props, implementations: {
    uploadSharedResource: data => {
      assert.equal(data.get('liveId'), 'pending-live')
      assert.equal(data.has('historyLessonId'), false)
      assert.equal(data.has('liveLessonId'), false)
      resources.push({ id: 'uploaded', name: data.get('file').name })
    },
    getSharedResourceList: () => ({ data: { list: resources, total: resources.length } })
  } })
  await teacher.uploadFile(new File(['content'], '预习课件.pdf'))
  await tick()
  assert.equal(teacher.resources[0].name, '预习课件.pdf')
  assert.deepEqual(plain(calls[1].args[0]), { liveId: 'pending-live', pageNum: 1, pageSize: 20 })
  const { instance: student, calls: studentCalls } = harness({ role: 'STUDENT', props, implementations: {
    getSharedResourceList: () => ({ data: { list: resources, total: resources.length } })
  } })
  await student.fetchResources()
  assert.equal(student.resources[0].id, 'uploaded')
  assert.equal(student.canManage(student.resources[0]), false)
  assert.deepEqual(plain(studentCalls[0].args[0]), { liveId: 'pending-live', pageNum: 1, pageSize: 20 })
})

test('courseware-only mode skips all replay, AI initialization, and replay statistics even with stale query fields', async () => {
  const { instance, definition, calls } = listeningHarness({
    mode: 'courseware', liveId: 'pending-live', videoId: 'video', meetingId: 'task', liveLessonId: 'lesson',
    teacherId: 'teacher', playbackContext: JSON.stringify({ type: 'historyList' })
  })
  definition.mounted.call(instance)
  await Promise.all([
    instance.loadPlaybackFiles(), instance.loadData(), instance.fetchTranscript(), instance.fetchSummary(),
    instance.fetchQaSessions(), instance.fetchQaSessionDetail('session'), instance.fetchQaSuggestions(''), instance.sendChat('问题')
  ])
  instance.startReplayLogSession()
  definition.beforeDestroy.call(instance)
  assert.deepEqual(calls, [])
  assert.equal(instance.logSessionActive, false)
})

test('ordinary playback still initializes transcript, summary, sessions, and ENTER/LEAVE statistics', async () => {
  const { instance, definition, calls } = listeningHarness({
    meetingId: 'task', liveLessonId: 'lesson', historyLessonId: 'history', teacherId: 'teacher'
  })
  definition.mounted.call(instance)
  await tick()
  assert.deepEqual(calls.filter(call => call[0] === 'get').map(call => call[1]), [
    '/dingTalk/flashMinutes/task/textInfos', '/dingTalk/notes/html/path', '/qa/sessions'
  ])
  definition.beforeDestroy.call(instance)
  assert.deepEqual(calls.filter(call => call[0] === 'log').map(call => call[1].logs[0].eventType), ['ENTER', 'LEAVE'])
  assert.equal(calls.find(call => call[0] === 'log')[1].logs[0].historyLessonId, 'history')
})

test('leaving playback discards late AI results without pagination or suggestion/detail follow-up requests', async () => {
  const pending = []
  const { instance, definition, calls, warnings } = listeningHarness({
    meetingId: 'task', liveLessonId: 'lesson', teacherId: 'teacher'
  }, () => {
    const request = deferred()
    pending.push(request)
    return request.promise
  })
  definition.mounted.call(instance)
  definition.beforeDestroy.call(instance)
  pending[0].resolve({ data: { paragraphList: [], hasNext: true, nextToken: 'next' } })
  pending[1].resolve({ code: 200, data: 'https://files.test/summary.html' })
  pending[2].resolve({ data: [{ session_id: 'session' }] })
  await tick()
  assert.equal(calls.filter(call => call[0] === 'get').length, 3)
  assert.equal(calls.filter(call => call[0] === 'post').length, 0)
  assert.equal(instance.summaryHtmlUrl, '')
  assert.equal(instance.qaSessionList.length, 0)
  assert.equal(warnings.length, 0)
  await instance.flushTypingQueue()
})

test('resource IDs are exclusive, history takes precedence, and liveLessonId is never used', () => {
  assert.deepEqual(plain(resource.getResourceAssociation({ historyLessonId: ' h ', liveId: 'l' })), { historyLessonId: 'h' })
  assert.deepEqual(plain(resource.getResourceAssociation({ liveId: 123 })), { liveId: '123' })
  assert.equal(resource.getResourceAssociation({ liveLessonId: 'lesson-only' }), null)
  assert.equal(resource.getResourceAssociation({ liveId: ['ambiguous'] }), null)
})

test('shared icons preserve legacy precedence and support names and signed file URLs', () => {
  const icon = item => path.basename(resource.getResourceTypeIcon(item))
  assert.equal(icon({ title: 'old.pdf', resourceUrl: 'new.docx' }), 'PDF.png')
  assert.equal(icon({ title: 'unknown.foo', fileList: [{ fileName: '课件.DOCX' }] }), 'Doc.png')
  assert.equal(icon({ name: '课件.PPTX' }), 'PPT.png')
  assert.equal(icon({ fileUrl: 'https://files.test/%E8%AF%BE%E4%BB%B6.PDF?token=x#page=2' }), 'PDF.png')
  assert.equal(icon(null), 'other.png')
  assert.equal(icon({ resourceUrl: 'file.zip' }), 'Zip.png')
  assert.equal(resource.getFileExtension('https://files.test/file?token=a.pdf'), '')
})

test('progress accepts numeric values and clamps malformed or out-of-range values', () => {
  for (const [input, expected] of [[0, 0], [35.6, 36], ['88.2', 88], [100, 100], [123, 100], [-5, 0], [undefined, 0], ['NaN', 0]]) {
    assert.equal(resource.normalizeResourceProgress(input), expected)
  }
})

test('API adapters retain multipart data and use the four documented paths/methods', async () => {
  const calls = []
  const request = Object.fromEntries(['get', 'post', 'upload'].map(method => [method, (...args) => { calls.push({ method, args }); return Promise.resolve({}) }]))
  const api = loadModule('src/api/modules/resource.js', { '@/utils/request': request })
  const data = new FormData()
  data.append('name', '课件')
  await api.getSharedResourceList({ liveId: 'live-1', pageNum: 1, pageSize: 20 })
  await api.uploadSharedResource(data, () => {})
  await api.updateSharedResource(data)
  await api.deleteSharedResource({ historyLessonId: 'history-1', resourceId: 'r1' })
  assert.deepEqual(calls.map(call => [call.method, call.args[0]]), [
    ['get', '/edu/resource/list'], ['upload', '/edu/resource/upload'], ['post', '/edu/resource/update'], ['post', '/edu/resource/delete']
  ])
  assert.equal(calls[1].args[1], data)
  assert.equal(calls[2].args[1], data)
})

test('list reads paginated data and sends exactly one classroom ID', async () => {
  const { instance: page, calls } = harness({ props: { liveId: 'live-1' }, implementations: {
    getSharedResourceList: () => ({ data: { list: [{ id: 'r1', progressPercent: 67 }], total: 21 } })
  } })
  await page.fetchResources(2)
  assert.deepEqual(plain(calls[0].args[0]), { historyLessonId: 'history-1', pageNum: 2, pageSize: 20 })
  assert.equal(page.resources[0].progressPercent, 67)
  assert.equal(page.total, 21)
  assert.equal(page.loading, false)
})

test('student and visitor roles cannot invoke upload, rename, delete, or download directly', async () => {
  for (const role of ['STUDENT', 'VISITOR']) {
    const { instance: page, calls } = harness({ role })
    const item = { id: 'r1', name: '课件.pdf', fileUrl: 'https://files.test/file.pdf' }
    const file = new File(['content'], '课件.pdf')
    page.handleCommand('rename', item)
    page.openRename(item)
    page.renameTarget = item
    page.renameValue = '强制改名'
    page.deleteTarget = item
    await Promise.all([page.uploadFile(file), page.confirmRename(), page.confirmDelete(), page.downloadResource(item)])
    assert.equal(calls.length, 0)
    assert.equal(page.renameVisible, false)
    assert.equal(page.deleteVisible, false)
    assert.equal(page.isStudent, role === 'STUDENT')
  }
})

test('missing classroom information does not issue requests or enable management', async () => {
  const { instance: page, calls } = harness({ props: { historyLessonId: '', liveId: '' } })
  await page.fetchResources()
  await page.uploadFile(new File(['content'], '课件.pdf'))
  assert.equal(page.canManage(), false)
  assert.equal(calls.length, 0)
})

test('newest list request wins within a classroom and across classroom changes', async () => {
  const pending = []
  const { instance: page, definition } = harness({ implementations: {
    getSharedResourceList: () => { const request = deferred(); pending.push(request); return request.promise }
  } })
  const first = page.fetchResources(1)
  const second = page.fetchResources(2)
  pending[1].resolve({ data: { list: [{ id: 'page-2' }], total: 21 } })
  await second
  pending[0].resolve({ data: { list: [{ id: 'stale-page-1' }], total: 40 } })
  await first
  assert.equal(page.resources[0].id, 'page-2')
  const oldClass = page.fetchResources(1)
  page.historyLessonId = 'history-2'
  definition.watch.contextKey.call(page)
  assert.equal(page.resources.length, 0)
  pending[3].resolve({ data: { list: [{ id: 'new-class' }], total: 1 } })
  await tick()
  pending[2].resolve({ data: { list: [{ id: 'old-class' }], total: 1 } })
  await oldClass
  assert.equal(page.resources[0].id, 'new-class')
  assert.equal(page.loading, false)
})

test('list failures support retry and entering the tab refreshes the first page', async () => {
  let fail = true
  const { instance: page, definition, calls } = harness({ implementations: {
    getSharedResourceList: () => { if (fail) throw new Error('offline'); return { data: { list: [], total: 0 } } }
  } })
  await page.fetchResources()
  assert.equal(page.loadError, true)
  assert.equal(page.loading, false)
  fail = false
  definition.watch.active.handler.call(page, true)
  await tick()
  assert.equal(page.loadError, false)
  assert.equal(calls.at(-1).args[0].pageNum, 1)
})

test('multi-file uploads keep failed files for retry and use file + association only', async () => {
  const pending = []
  const { instance: page, calls } = harness({ implementations: {
    uploadSharedResource: (data, onProgress) => { const request = deferred(); pending.push(request); onProgress(45); return request.promise }
  } })
  const first = page.uploadFile(new File(['one'], '第一份.pdf'))
  const second = page.uploadFile(new File(['two'], '第二份.docx'))
  assert.equal(page.uploading, true)
  assert.equal(page.uploadQueue[0].percent, 45)
  assert.deepEqual([...calls[0].args[0].keys()], ['file', 'historyLessonId'])
  assert.equal(page.beforeUpload({ size: 600 * 1024 * 1024 + 1 }), false)
  pending[0].resolve({ data: { id: 'r1' } })
  await first
  pending[1].reject(new Error('failed'))
  await second
  await tick()
  assert.equal(page.uploading, false)
  assert.equal(page.uploadQueue.length, 1)
  const failed = page.uploadQueue[0]
  assert.equal(failed.file.name, '第二份.docx')
  assert.equal(failed.status, 'error')
  assert.equal(calls.at(-1).args[0].pageNum, 1)
  const retry = page.uploadFile(failed.file, failed)
  await page.uploadFile(failed.file, failed)
  assert.equal(pending.length, 3)
  pending[2].resolve({ data: { id: 'r2' } })
  await retry
  assert.equal(page.uploadQueue.length, 0)
})

test('rename trims the title, preserves an existing extension, blocks duplicate saves, and retains failed edits', async () => {
  const request = deferred()
  const { instance: page, calls } = harness({ implementations: { updateSharedResource: () => request.promise } })
  page.openRename({ id: 'r1', name: '原名.PDF', fileUrl: 'https://files.test/file.pdf?signature=1' })
  page.renameValue = '   新课件   '
  const save = page.confirmRename()
  await page.confirmRename()
  const update = calls.find(call => call.name === 'updateSharedResource').args[0]
  assert.deepEqual([...update.entries()], [['resourceId', 'r1'], ['name', '新课件.PDF'], ['historyLessonId', 'history-1']])
  assert.equal(calls.length, 1)
  request.reject(new Error('failed'))
  await save
  assert.equal(page.renameVisible, true)
  assert.equal(page.renameValue, '   新课件   ')
  assert.equal(page.renaming, false)
  page.openRename({ id: 'r2', name: '接口默认无后缀名称', fileUrl: 'https://files.test/file.pdf' })
  assert.equal(page.renameSuffix, '')
  page.renameValue = '   '
  await page.confirmRename()
  assert.equal(calls.length, 1)
})

test('successful rename refreshes the current page without sending unrelated fields', async () => {
  const { instance: page, calls } = harness()
  page.pageNum = 2
  page.openRename({ id: 'r1', name: '原名', resourceUrl: 'file.docx' })
  page.renameValue = '新名'
  await page.confirmRename()
  assert.equal(page.renameVisible, false)
  assert.deepEqual([...calls[0].args[0].entries()], [['resourceId', 'r1'], ['name', '新名'], ['historyLessonId', 'history-1']])
  assert.equal(calls[1].args[0].pageNum, 2)
})

test('delete uses JSON and goes back one page when removing the final item', async () => {
  const request = deferred()
  const { instance: page, calls } = harness({ implementations: { deleteSharedResource: () => request.promise } })
  page.resources = [{ id: 'r21' }]
  page.pageNum = 2
  page.handleCommand('delete', page.resources[0])
  const remove = page.confirmDelete()
  await page.confirmDelete()
  assert.equal(calls.length, 1)
  assert.deepEqual(plain(calls[0].args[0]), { historyLessonId: 'history-1', resourceId: 'r21' })
  request.resolve({ data: true })
  await remove
  assert.equal(page.deleteVisible, false)
  assert.equal(calls[1].args[0].pageNum, 1)
})

test('delete false results keep the confirmation open and do not remove the item', async () => {
  const { instance: page, calls } = harness({ implementations: { deleteSharedResource: () => ({ data: false }) } })
  page.resources = [{ id: 'r1' }]
  page.handleCommand('delete', page.resources[0])
  await page.confirmDelete()
  assert.equal(page.deleteVisible, true)
  assert.equal(page.resources.length, 1)
  assert.equal(page.deleting, false)
  assert.equal(calls.length, 1)
})

test('late upload and rename completions cannot update a different classroom', async () => {
  const upload = deferred(), rename = deferred()
  const { instance: page, definition, calls, messages } = harness({ props: { active: false }, implementations: {
    uploadSharedResource: () => upload.promise,
    updateSharedResource: () => rename.promise
  } })
  const uploading = page.uploadFile(new File(['content'], '原课堂.pdf'))
  page.openRename({ id: 'r1', name: '原课件' })
  page.renameValue = '新名称'
  const renaming = page.confirmRename()
  page.historyLessonId = 'history-2'
  definition.watch.contextKey.call(page)
  upload.resolve({ data: { id: 'old-resource' } })
  rename.resolve({ data: {} })
  await Promise.all([uploading, renaming])
  assert.equal(page.uploadQueue.length, 0)
  assert.equal(page.resources.length, 0)
  assert.equal(messages.length, 0)
  assert.equal(calls.length, 2)
})

test('preview uses fileUrl and routes documents, images, videos, audio, and unsupported files', async () => {
  const { instance: page } = harness({ role: 'STUDENT' })
  for (const [type, extension, expected] of [['1', 'pdf', 'document'], ['2', 'mp4', 'video'], ['3', 'mp3', 'audio'], ['4', 'png', 'image'], ['5', 'zip', 'document']]) {
    const fileUrl = `https://files.test/课件.${extension}?token=1`
    await page.openResource({ id: 'r1', type, name: '课件', fileUrl, resourceUrl: 'wrong-url' })
    assert.equal(page.previewKind, expected)
    assert.equal(page.previewFile.path, fileUrl)
    assert.equal(page.previewFile.extension, extension)
    assert.equal(page.previewFile.name, '课件.' + extension)
    assert.equal(page.previewFile.sourceType, 'RESOURCE')
    assert.equal(page.previewFile.fileId, 'r1')
    page.closePreview()
    assert.equal(page.previewFile, null)
  }
})

test('student non-video previews report completion with independent resource IDs and mapped lesson types', async () => {
  for (const [type, mappedType, extension] of [['1', '7', 'pdf'], ['3', '6', 'mp3'], ['4', '5', 'png'], ['5', '7', 'zip'], ['6', '8', 'html']]) {
    const { instance: page, calls } = harness({ role: 'STUDENT', globals: {
      window: { electronAPI: { openInAppUrl: async () => true } }
    } })
    const item = { id: 'resource-' + type, type, name: '课件', fileUrl: 'https://files.test/file.' + extension, progressPercent: 0 }
    page.resources = [item]
    await page.openResource(item)
    const reports = calls.filter(call => call.name === 'updateCourseProgress')
    assert.equal(reports.length, 1)
    assert.deepEqual(plain(reports[0].args[0]), { lessonId: item.id, type: mappedType, percent: '100' })
    assert.equal(calls[1].name, 'getSharedResourceList')
    assert.deepEqual(plain(calls[1].args[0]), { historyLessonId: 'history-1', pageNum: 1, pageSize: 20 })
  }
})

test('preview opens without waiting for progress persistence and a stale list cannot undo confirmed progress', async () => {
  const request = deferred()
  const item = { id: 'r1', type: '1', name: '课件', fileUrl: 'https://files.test/file.pdf', progressPercent: 20 }
  const { instance: page } = harness({ role: 'STUDENT', implementations: {
    updateCourseProgress: () => request.promise,
    getSharedResourceList: () => ({ data: { list: [item], total: 1 } })
  } })
  page.resources = [item]
  const opening = page.openResource(item)
  await tick()
  assert.equal(page.previewKind, 'document')
  assert.equal(page.resources[0].progressPercent, 20)
  request.resolve({ data: true })
  await opening
  assert.equal(page.resources[0].progressPercent, 100)
})

test('PDF progress success with an empty data payload refreshes the list and marks completion', async () => {
  for (const response of [{ code: 200, message: '更新成功', data: null }, { code: 200, message: '更新成功' }]) {
    const request = deferred()
    const item = { id: 'pdf-1', type: '1', name: '普通PDF.pdf', fileUrl: 'https://files.test/file.pdf', progressPercent: 0 }
    const { instance: page, calls, messages } = harness({ role: 'STUDENT', implementations: {
      updateCourseProgress: () => request.promise,
      getSharedResourceList: () => ({ data: { list: [{ ...item, name: '刷新后的PDF.pdf' }], total: 21 } })
    } })
    page.resources = [item]
    page.pageNum = 2
    const opening = page.openResource(item)
    await tick()
    assert.equal(page.previewKind, 'document')
    request.resolve(response)
    await opening
    assert.deepEqual(calls.map(call => call.name), ['updateCourseProgress', 'getSharedResourceList'])
    assert.deepEqual(plain(calls[0].args[0]), { lessonId: 'pdf-1', type: '7', percent: '100' })
    assert.equal(calls[1].args[0].pageNum, 2)
    assert.equal(page.resources[0].name, '刷新后的PDF.pdf')
    assert.equal(page.resources[0].progressPercent, 100)
    assert.equal(messages.length, 0)
    page.closePreview()
    await page.openResource(page.resources[0])
    assert.equal(calls.length, 2)
  }
})

test('videos report only on close, keep fractional saved progress, and never lower it', async () => {
  const item = { id: 'video-1', type: '2', name: '视频', fileUrl: 'https://files.test/file.mp4', progressPercent: 70.75 }
  const { instance: page, calls } = harness({ role: 'STUDENT', implementations: {
    getSharedResourceList: () => ({ data: { list: [item], total: 1 } })
  } })
  page.resources = [item]
  await page.openResource(item)
  assert.equal(calls.length, 0)
  await page.closeVideoPreview(70.6, 10)
  assert.equal(calls.length, 0)
  await page.openResource(item)
  await page.closeVideoPreview(80.555, 20)
  assert.deepEqual(plain(calls[0].args[0]), { lessonId: 'video-1', type: '4', percent: '80.56' })
  assert.equal(page.resources[0].progressPercent, 80.56)
  assert.equal(page.previewFile, null)
  await page.closeVideoPreview(90)
  assert.equal(calls.filter(call => call.name === 'updateCourseProgress').length, 1)
})

test('unplayed videos do not report and video percentages stay in the documented range', async () => {
  const item = { id: 'video', type: '2', fileUrl: 'https://files.test/file.mp4', progressPercent: 0 }
  const { instance: page, calls } = harness({ role: 'STUDENT' })
  for (const percent of [undefined, -5, NaN, Infinity]) {
    await page.openResource(item)
    await page.closeVideoPreview(percent)
  }
  assert.equal(calls.length, 0)
  await page.openResource(item)
  await page.closeVideoPreview(120)
  assert.equal(calls[0].args[0].percent, '100')
})

test('teachers and visitors can preview every type without sending progress requests', async () => {
  for (const role of ['TEACHER', 'VISITOR']) {
    const { instance: page, calls } = harness({ role, globals: { window: { open() {} } } })
    for (const type of ['1', '2', '3', '4', '5', '6']) {
      await page.openResource({ id: 'r' + type, type, fileUrl: 'https://files.test/file', progressPercent: 0 })
      await page.closeVideoPreview(60)
    }
    assert.equal(calls.length, 0)
  }
})

test('missing IDs/addresses, unknown resource types, and completed resources do not report progress', async () => {
  const { instance: page, calls } = harness({ role: 'STUDENT' })
  for (const item of [
    { type: '1', fileUrl: 'https://files.test/file.pdf' },
    { id: 'r1', type: '1' },
    { id: 'r2', type: 'unknown', fileUrl: 'https://files.test/file.pdf' },
    { id: 'r3', type: '1', fileUrl: 'https://files.test/file.pdf', progressPercent: 100 }
  ]) await page.openResource(item)
  assert.equal(calls.length, 0)
})

test('links report only after valid opening; rejected, failed, and obsolete opens do not report', async () => {
  const item = { id: 'link-1', type: '6', fileUrl: 'https://files.test/link', progressPercent: 0 }
  for (const openInAppUrl of [async () => false, async () => { throw new Error('failed') }]) {
    const { instance: page, calls } = harness({ role: 'STUDENT', globals: { window: { electronAPI: { openInAppUrl } } } })
    await page.openResource(item)
    await page.openResource({ ...item, fileUrl: 'javascript:invalid' })
    assert.equal(calls.length, 0)
  }
  const opening = deferred()
  const { instance: page, definition, calls } = harness({ role: 'STUDENT', props: { active: false }, globals: {
    window: { electronAPI: { openInAppUrl: () => opening.promise } }
  } })
  const viewing = page.openResource(item)
  await tick()
  page.historyLessonId = 'history-2'
  definition.watch.contextKey.call(page)
  opening.resolve(true)
  await viewing
  assert.equal(calls.length, 0)
})

test('duplicate previews share a serial queue and persist a completed resource only once', async () => {
  const request = deferred()
  const item = { id: 'r1', type: '1', fileUrl: 'https://files.test/file.pdf', progressPercent: 0 }
  const { instance: page, calls } = harness({ role: 'STUDENT', implementations: { updateCourseProgress: () => request.promise } })
  const first = page.openResource(item)
  const second = page.openResource(item)
  await tick()
  assert.equal(calls.length, 1)
  request.resolve({ data: true })
  await Promise.all([first, second])
  assert.equal(calls.filter(call => call.name === 'updateCourseProgress').length, 1)
})

test('increasing video updates serialize and a queued lower progress cannot overwrite them', async () => {
  const pending = []
  const item = { id: 'r1', type: '2', fileUrl: 'https://files.test/file.mp4', progressPercent: 0 }
  const { instance: page, calls } = harness({ role: 'STUDENT', implementations: {
    updateCourseProgress: () => { const request = deferred(); pending.push(request); return request.promise }
  } })
  const first = page.reportResourceProgress(item, 30)
  const second = page.reportResourceProgress(item, 50)
  const third = page.reportResourceProgress(item, 40)
  await tick()
  assert.equal(pending.length, 1)
  pending[0].resolve({ data: true })
  await first
  await tick()
  assert.equal(pending.length, 2)
  pending[1].resolve({ data: true })
  await Promise.all([second, third])
  assert.deepEqual(calls.filter(call => call.name === 'updateCourseProgress').map(call => call.args[0].percent), ['30', '50'])
})

test('failed progress saves leave preview usable and can be retried on the next view', async () => {
  for (const failure of [false, new Error('offline')]) {
    let fail = true
    const item = { id: 'r1', type: '1', fileUrl: 'https://files.test/file.pdf', progressPercent: 20 }
    const { instance: page, calls } = harness({ role: 'STUDENT', implementations: {
      updateCourseProgress: () => {
        if (fail && failure instanceof Error) throw failure
        return { data: fail ? failure : true }
      },
      getSharedResourceList: () => ({ data: { list: [item], total: 1 } })
    } })
    page.resources = [item]
    await page.openResource(item)
    assert.equal(page.previewKind, 'document')
    assert.equal(page.resources[0].progressPercent, 20)
    assert.equal(calls.length, 1)
    fail = false
    await page.openResource(item)
    assert.equal(page.resources[0].progressPercent, 100)
    assert.equal(calls.filter(call => call.name === 'updateCourseProgress').length, 2)
  }
})

test('successful progress saves refresh the current page and keep pagination intact', async () => {
  const item = { id: 'r21', type: '4', fileUrl: 'https://files.test/file.png', progressPercent: 0 }
  const { instance: page, calls } = harness({ role: 'STUDENT', implementations: {
    getSharedResourceList: () => ({ data: { list: [item], total: 21 } })
  } })
  page.pageNum = 2
  page.resources = [item]
  await page.openResource(item)
  assert.equal(calls[1].args[0].pageNum, 2)
  assert.equal(page.pageNum, 2)
  assert.equal(page.resources[0].progressPercent, 100)
})

test('classroom changes discard pending preview state and queued old progress requests', async () => {
  const request = deferred()
  const old = { id: 'old', type: '1', fileUrl: 'https://files.test/old.pdf', progressPercent: 0 }
  const current = { id: 'new', type: '1', fileUrl: 'https://files.test/new.pdf', progressPercent: 5 }
  const { instance: page, definition, calls } = harness({ role: 'STUDENT', implementations: {
    updateCourseProgress: () => request.promise,
    getSharedResourceList: () => ({ data: { list: [current], total: 1 } })
  } })
  const first = page.openResource(old)
  const second = page.openResource(old)
  await tick()
  page.historyLessonId = 'history-2'
  definition.watch.contextKey.call(page)
  await tick()
  request.resolve({ data: true })
  await Promise.all([first, second])
  assert.equal(page.resources[0].id, 'new')
  assert.equal(page.resources[0].progressPercent, 5)
  assert.equal(calls.filter(call => call.name === 'getSharedResourceList').length, 1)
  assert.equal(calls.filter(call => call.name === 'updateCourseProgress').length, 1)
  await page.openResource({ id: 'video', type: '2', fileUrl: 'https://files.test/file.mp4' })
  page.historyLessonId = 'history-3'
  definition.watch.contextKey.call(page)
  await page.closeVideoPreview(80)
  assert.equal(calls.filter(call => call.name === 'updateCourseProgress').length, 1)
})

test('progress requests for a shared resource remain serialized across classroom changes', async () => {
  const pending = []
  const item = { id: 'shared', type: '2', fileUrl: 'https://files.test/file.mp4', progressPercent: 0 }
  const { instance: page, definition, calls } = harness({ role: 'STUDENT', props: { active: false }, implementations: {
    updateCourseProgress: () => { const request = deferred(); pending.push(request); return request.promise }
  } })
  const first = page.reportResourceProgress(item, 30)
  await tick()
  page.historyLessonId = 'history-2'
  definition.watch.contextKey.call(page)
  const second = page.reportResourceProgress(item, 60)
  await tick()
  assert.equal(pending.length, 1)
  pending[0].resolve({ data: true })
  await first
  await tick()
  assert.equal(pending.length, 2)
  pending[1].resolve({ data: true })
  await second
  assert.deepEqual(calls.filter(call => call.name === 'updateCourseProgress').map(call => call.args[0].percent), ['30', '60'])
})

test('role changes and component destruction cancel queued reporting and subsequent list updates', async () => {
  for (const stop of ['role', 'destroy']) {
    const request = deferred()
    const item = { id: 'r1', type: '1', fileUrl: 'https://files.test/file.pdf', progressPercent: 0 }
    const { instance: page, definition, calls } = harness({ role: 'STUDENT', implementations: {
      updateCourseProgress: () => request.promise
    } })
    page.resources = [item]
    const first = page.openResource(item)
    const second = page.openResource(item)
    await tick()
    if (stop === 'role') page.$store.state.user.userInfo.role = 'TEACHER'
    else definition.beforeDestroy.call(page)
    request.resolve({ data: true })
    await Promise.all([first, second])
    assert.equal(calls.length, 1)
    assert.equal(page.resources[0].progressPercent, 0)
  }
})

test('teacher downloads preserve the suffix, block duplicates, and fall back for cross-origin storage', async () => {
  const request = deferred()
  const saved = []
  let crossOriginFailure = false
  const { instance: page } = harness({ globals: {
    fetch: () => crossOriginFailure ? Promise.reject(new TypeError('CORS')) : request.promise,
    URL: { createObjectURL: () => 'blob:download', revokeObjectURL() {} },
    setTimeout: fn => fn(),
    document: {
      createElement: () => ({ click() { saved.push({ href: this.href, name: this.download, target: this.target }) }, remove() {} }),
      body: { appendChild() {} }
    }
  } })
  const item = { id: 'r1', name: '课件无后缀', fileUrl: 'https://files.test/file.pdf?token=1' }
  const downloading = page.downloadResource(item)
  await tick()
  await page.downloadResource(item)
  assert.equal(page.downloadingIds.length, 1)
  request.resolve({ ok: true, blob: () => new Blob(['file']) })
  await downloading
  assert.deepEqual(saved, [{ href: 'blob:download', name: '课件无后缀.pdf', target: undefined }])
  crossOriginFailure = true
  await page.downloadResource(item)
  assert.deepEqual(saved[1], { href: item.fileUrl, name: '课件无后缀.pdf', target: '_blank' })
  assert.equal(page.downloadingIds.length, 0)
})

test('playback entrances distinguish history record IDs from livebroadcast IDs', () => {
  for (const filename of ['src/views/teacher/Online/index.vue', 'src/views/Student/Online/index.vue', 'src/views/teacher/LiveClass/index.vue']) {
    const fn = vueMethod(filename, 'openVideoPlayer')
    const routes = []
    const page = { $router: { push: route => routes.push(route) }, getPlaybackRefreshContext: () => ({ type: 'historyList' }) }
    fn.call(page, { id: 'history-record', taskUuid: 'task', liveLessonId: 'lesson' }, true)
    assert.equal(routes[0].query.historyLessonId, 'history-record')
    assert.equal(routes[0].query.liveId, '')
    fn.call(page, { id: 'live-record', taskUuid: 'task', liveLessonId: 'lesson' })
    assert.equal(routes[1].query.liveId, 'live-record')
    assert.equal(routes[1].query.historyLessonId, '')
  }
})

test('IMM is selected only for a signed-in user and a file with a business ID', async () => {
  const yozo = {}
  const onlyOffice = {}
  let moduleValue = ' Aliyun_IMM '
  let token = 'portal-token'
  const { default: definition } = loadModule('src/components/FilePreview/PreviewSelector.vue', {
    '@/api': { getFilePreviewConfig: async () => ({ data: [{ moduleValue }] }) },
    '@/utils/auth': { getToken: () => token, getUserInfo: () => null },
    './index.vue': yozo,
    './onlyOffIceVersion.vue': onlyOffice
  })
  const getters = { 'user/role': 'STUDENT' }
  const file = { sourceType: 'RESOURCE', fileId: '900719925474099311' }
  const page = componentInstance(definition, { visible: true, file }, { $store: { getters } })
  await page.loadPreviewConfig()
  assert.equal(page.useAliyunImm, true)
  page.file = { name: '通知.pdf', path: 'https://files.test/notice.pdf' }
  assert.equal(page.useAliyunImm, false)
  assert.equal(page.previewComponent, yozo)
  page.file = file
  getters['user/role'] = 'VISITOR'
  assert.equal(page.useAliyunImm, false)
  getters['user/role'] = 'TEACHER'
  token = ''
  assert.equal(page.useAliyunImm, false)
  token = 'portal-token'
  moduleValue = 'onlyoffice'
  await page.loadPreviewConfig()
  assert.equal(page.useAliyunImm, false)
  assert.equal(page.previewComponent, onlyOffice)
})

function immHarness(post) {
  const api = loadModule('src/api/filePreview.js', { axios: {}, '@/utils/request': { post } })
  const instances = []
  let scriptLoads = 0
  const { default: definition } = loadModule('src/components/FilePreview/AliyunImmPreview.vue', {
    '@/api/filePreview': api,
    '@/utils/auth': { getToken: () => 'portal-token' }
  }, {
    AbortController,
    clearTimeout,
    document: {
      createElement: () => ({}),
      head: { appendChild(script) { scriptLoads++; script.onload() } }
    },
    window: { aliyun: { config(options) {
      const instance = {
        options,
        events: {},
        on(name, handler) { this.events[name] = handler },
        setToken(token) { this.token = token },
        destroy() { this.destroyed = true }
      }
      instances.push(instance)
      return instance
    } } }
  })
  const file = { sourceType: 'BUSINESS_FILE', fileId: '900719925474099312', path: 'https://files.test/original.pdf' }
  const page = componentInstance(definition, { file }, {
    $store: { getters: { 'user/token': 'portal-token' } }, $refs: { mount: {} }, $emit() {}
  })
  return { page, instances, scriptLoads: () => scriptLoads }
}

const immCredentials = {
  data: { webofficeUrl: 'https://office.example.test/preview', accessToken: 'office-token', refreshAfterMs: 123456 }
}

test('IMM preserves string IDs, coalesces renewal, and can reopen after an expired session', async () => {
  const calls = []
  let renewal = deferred()
  const { page, instances, scriptLoads } = immHarness((url, body, config) => {
    calls.push({ url, body, config })
    return url.endsWith('/refreshToken') ? renewal.promise : Promise.resolve(immCredentials)
  })
  await page.openPreview()
  const [instance] = instances
  assert.deepEqual(plain(instance.token), { token: 'office-token', timeout: 123456 })
  instance.events.fileOpen({ success: true })
  assert.equal(page.loading, false)
  const refresh = instance.options.refreshToken()
  assert.equal(instance.options.refreshToken(), refresh)
  renewal.resolve({ data: { accessToken: 'renewed-token', refreshAfterMs: 321000 } })
  assert.deepEqual(plain(await refresh), { token: 'renewed-token', timeout: 321000 })
  assert.equal(instances.length, 1)
  renewal = deferred()
  const expired = instance.options.refreshToken()
  renewal.reject(Object.assign(new Error('Session expired'), { code: 46104 }))
  await assert.rejects(expired)
  assert.equal(page.previewError.retry, true)
  assert.equal(instance.destroyed, true)
  await assert.rejects(instance.options.refreshToken())
  await page.openPreview()
  assert.equal(scriptLoads(), 1)
  assert.equal(instances.length, 2)
  assert.deepEqual(calls.map(({ url }) => url), [
    '/imm/weboffice/token', '/imm/weboffice/refreshToken', '/imm/weboffice/refreshToken', '/imm/weboffice/token'
  ])
  for (const { body } of calls) {
    assert.deepEqual(plain(body), { sourceType: 'BUSINESS_FILE', fileId: '900719925474099312' })
  }
  page.closePreview()
})

test('IMM ignores credentials from a closed preview and keeps access denials in the selected engine', async () => {
  const first = deferred()
  const calls = []
  const { page, instances } = immHarness((url, body, config) => {
    calls.push(config)
    return calls.length === 1 ? first.promise : Promise.reject({ code: '46102' })
  })
  const pending = page.openPreview()
  await tick()
  page.closePreview()
  assert.equal(calls[0].signal.aborted, true)
  page.file = { sourceType: 'RESOURCE', fileId: '456' }
  await page.openPreview()
  first.resolve(immCredentials)
  await pending
  assert.equal(instances.length, 0)
  assert.deepEqual(plain(page.previewError), { message: '文件不存在或无权预览' })
})

test('courseware and host templates compile with the existing Vue compiler', () => {
  for (const filename of [coursewarePath, 'src/components/AIListening/index.vue', 'src/components/FilePreview/index.vue',
    'src/components/FilePreview/PreviewSelector.vue', 'src/components/FilePreview/AliyunImmPreview.vue',
    'src/layouts/DefaultLayout.vue', 'src/views/teacher/Online/index.vue', 'src/views/Student/Online/index.vue']) {
    const { template } = compiler.parseComponent(fs.readFileSync(path.join(root, filename), 'utf8'))
    const compiled = compiler.compileTemplate({ source: template.content, filename })
    assert.deepEqual(compiled.errors, [], filename)
  }
})
