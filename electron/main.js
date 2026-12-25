const { app, BrowserWindow, shell, ipcMain, Menu, session, systemPreferences, desktopCapturer, clipboard, nativeImage, dialog } = require('electron')
const { exec } = require('child_process')
const path = require('path')
const https = require('https')
const http = require('http')
const fs = require('fs')
const os = require('os')
const crypto = require('crypto')
const { fileURLToPath } = require('url')
const { registerScreenPermissionHandlers } = require('./screen-permissions')
const { prepareMacInstallation } = require('./mac-installation')
const {
  appendCrashLog,
  getCrashDumpsDirectory,
  isLocalCrashReporterStarted,
  markRunStateExited,
  registerLiveResourceDiagnostics,
  registerMainProcessDiagnostics,
  startLocalCrashReporter,
  startRunStateDiagnostics,
} = require('./crash-logger')
const isDev = process.env.NODE_ENV === 'development'

// ─── V8 / Chromium 性能标志（必须在 app.whenReady 之前调用）─────────────────
// --expose-gc：暴露 global.gc()，允许代码主动触发垃圾回收
// --max-semi-space-size=64：限制 V8 新生代大小，降低内存碎片
app.commandLine.appendSwitch('js-flags', '--expose-gc --max-semi-space-size=64')
// 渲染进程退到后台时允许降低优先级，节省内存和 CPU
app.commandLine.appendSwitch('disable-renderer-backgrounding')
// 开启精确内存占用信息（便于调试 performance.memory）
app.commandLine.appendSwitch('enable-precise-memory-info')

// ─── 版本检查接口地址（请修改为实际的版本检查 API）────────────────────────────
// 接口需返回 JSON，格式示例：
// {
//   "version": "2.0.0",
//   "win_download_url": "https://example.com/setup-2.0.0.exe",
//   "mac_download_url": "https://example.com/app-2.0.0.dmg",
//   "updateContent": "更快、更稳定的2.0客户端"
// }
// const VERSION_CHECK_URL = 'http://47.92.30.163:8085/edu/sso/latestVersion'
// const VERSION_CHECK_URL = 'https://live.fjlsjy123.com/portal/api/edu/sso/latestVersion'
const VERSION_CHECK_URL = 'https://live.fjlsjy123.com/portal/api/edu/sso/latestVersion'

let mainWindow
let exitConfirmWindow = null
let isQuitting = false
const linkPreviewWindows = new Set()
let linkPreviewSessionConfigured = false
let screenGuardInterval = null
// 连续检测到威胁的次数，需达到阈值才显示警告（防止瞬时误报）
let consecutiveDetections = 0
const DETECTION_THRESHOLD = 2
// 常态每 3 秒检测；已拦截时加快到 500ms，关闭录屏后可尽快恢复观看
const SCREEN_GUARD_INTERVAL_NORMAL = 3000
const SCREEN_GUARD_INTERVAL_ALERT = 500
let screenGuardChecking = false
let screenGuardAlerting = false
let screenGuardEnabled = false
let allowScreenshots = false
let allowTeacherScreenShare = false
let teacherScreenSharing = false

startLocalCrashReporter()
registerMainProcessDiagnostics()

// ─── 需要检测的录屏软件进程名（精确匹配白名单） ───────────────────────────
// 注意：gamebar.exe / gamebarpresencewriter.exe 是 Windows 系统后台常驻进程，
// 不代表用户正在录屏，故不纳入检测名单，避免误报。
const RECORDER_PROCESSES_WIN = [
  'obs64.exe', 'obs32.exe', 'obs.exe',        // OBS Studio
  'bdcam.exe',                                  // Bandicam 班迪录屏
  'fraps.exe',                                  // Fraps
  'camrecorder.exe', 'camtasia.exe',           // Camtasia
  'snagit32.exe', 'snagit64.exe',              // SnagIt
  'sharex.exe',                                 // ShareX
  'xsplit.broadcaster.exe',                    // XSplit
  // 'gamebar.exe', 'gamebarpresencewriter.exe',  // Windows 游戏录制
  'loom.exe',                                   // Loom
  'flashbackrecorder.exe',                     // FlashBack
  'debut.exe',                                  // Debut Video Capture
  'icecreamscreenrecorder.exe',                // IceCream
  'screenpresso.exe',                           // Screenpresso
  'captura.exe',                                // Captura
  'ezvid.exe',                                  // Ezvid
  'screencastify.exe',
  'wondersharefreevideoeditor.exe',
  'action.exe',                                 // Action! 录屏
  'd3dgear.exe',                                // D3DGear
  'mirilisaction.exe',                          // Mirillis Action
  'apowerrec.exe',                              // ApowerREC
  'gifcam.exe',                                 // GifCam
  'hypersnap.exe',                              // HyperSnap
  'recordmydesktop.exe',
  'tinytake.exe',                               // TinyTake
  'screenrec.exe',                              // ScreenRec
  'movavi screen recorder.exe',                 // Movavi
  'movaviscreen.exe',
  'drscreen.exe',                               // Dr.Screen
  'screentoaster.exe',
  'screencast-o-matic.exe',
  'flashback express recorder.exe',
  'veed.exe',
  'clipchamp.exe',                              // Clipchamp（Win11内置）
]

// macOS 进程二进制名（ps 命令输出，可能被截断至15字符）
const RECORDER_PROCESSES_MAC = [
  'obs',                    // OBS Studio
  'screenium',              // Screenium
  'kap',                    // Kap
  'screenpresso',           // Screenpresso
  'screenflick',            // ScreenFlick
  'reflector',              // Reflector 4
  'loopback',               // Loopback
  'recordit',               // RecordIt
  'screen studio',          // Screen Studio（热门 Mac 录屏）
  'loom',                   // Loom
  'mmhmm',                  // mmHmm 虚拟摄像头/录制
  'camo',                   // Camo
  'camtasia',               // Camtasia
  'screencastify',          // Screencastify
  'apowerrec',              // ApowerREC
  'icecreamscreenrecorder', // IceCream Screen Recorder
  'movavi screen rec',      // Movavi（截断后前15字符）
  'gyroflow toolbox',       // Gyroflow Toolbox
  'rottenwood',             // Rottenwood
  // ── 系统级录屏指标（最可靠）──────────────────────────────────────────
  // 任何 App 通过 ScreenCaptureKit 或旧版 API 录屏时，系统会启动此进程
  'screencaptured',         // ★ macOS 录屏守护进程，录屏必然出现
  'screensharingd',         // 屏幕共享守护进程（AirPlay/远程桌面共享）
]

// macOS App 名称（通过 osascript 获取，完整无截断）
const RECORDER_APPS_MAC = [
  'obs studio', 'obs',
  // 'quicktime player',       // QuickTime 录屏时 screencaptured 会同时出现
  'screenium',
  'kap',
  'screenpresso',
  'screenflick',
  'reflector 4', 'reflector',
  'loopback',
  'record it!', 'recordit',
  'screen studio',
  'loom',
  'mmhmm',
  'camo',
  'camtasia',
  'screencastify',
  'apowerrec',
  'icecream screen recorder',
  'movavi screen recorder',
  'gyroflow toolbox',
  'rottenwood',
]

// ─── 进程名关键词模糊匹配（用于捕获未知录屏软件） ────────────────────────
// 匹配进程名中包含这些关键词的进程，作为补充检测（可能有少量误报）
const RECORDER_KEYWORDS = [
  'screenrecord', 'screen-record', 'screen_record',
  'screencapture', 'screen-capture', 'screen_capture',
  'screencast', 'screen-cast',
  'capturescreen',
  // 注意：'recorder'/'recording' 过于宽泛，macOS 上误报风险高，已移除
]

// 关键词匹配中需要排除的系统/常见无害进程（防止误报）
const KEYWORD_WHITELIST_WIN = [
  'audiodg.exe', 'svchost.exe', 'system', 'explorer.exe',
  'taskhostw.exe', 'runtimebroker.exe', 'searchapp.exe',
]
const KEYWORD_WHITELIST_MAC = [
  'systemuiserver', 'coreaudiod', 'coremediaio', 'avconferenced',
  'audioses', 'coreservicesd',
]

// 这些工具/系统进程也用于截图，仅凭进程存在无法区分截图和录屏。
// 直播允许截图时排除它们；专用录屏软件和虚拟机仍按原策略检测。
const SCREENSHOT_PROCESSES = new Set([
  'snagit32.exe', 'snagit64.exe', 'sharex.exe', 'screenpresso.exe',
  'hypersnap.exe', 'tinytake.exe', 'screenpresso',
  'screencapture', 'screencaptureui', 'screencaptured',
])

// ─── 需要检测的虚拟机进程名 ───────────────────────────────────────────────
const VM_PROCESSES_WIN = [
  'vmtoolsd.exe', 'vmwaretray.exe', 'vmwareuser.exe', 'vmnat.exe', // VMware
  'vboxservice.exe', 'vboxtray.exe',                                 // VirtualBox
  'prl_tools.exe', 'prl_cc.exe', 'prl_client_app.exe',             // Parallels
  'vmsrvc.exe', 'vmusrvc.exe',                                       // Virtual PC
  'qemu-ga.exe',                                                     // QEMU
]

const VM_PROCESSES_MAC = [
  'vmware-tools-daemon',  // VMware
  'vboxservice',          // VirtualBox
  'prl_tools',            // Parallels
]

// ─── 获取当前运行的所有进程名 ─────────────────────────────────────────────
function getRunningProcesses () {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      exec('tasklist /fo csv /nh', { timeout: 5000 }, (err, stdout) => {
        if (err) { resolve([]); return }
        const processes = stdout.split('\n')
          .map(line => line.split(',')[0].replace(/"/g, '').toLowerCase().trim())
          .filter(Boolean)
        resolve(processes)
      })
    } else if (process.platform === 'darwin') {
      // ps -eo comm 会将进程名截断到 15 字符，改用 args 获取完整路径再取 basename
      exec('ps axo args=', { timeout: 5000 }, (err, stdout) => {
        if (err) { resolve([]); return }
        const processes = stdout.split('\n')
          .map(line => path.basename(line.trim().split(' ')[0]).toLowerCase())
          .filter(Boolean)
        resolve(processes)
      })
    } else {
      resolve([])
    }
  })
}

// ─── macOS：通过 osascript 获取完整 App 名称列表 ─────────────────────────
// ps 命令获取的是二进制名，osascript 获取的是 App 显示名（如 "QuickTime Player"）
// 两者互补，覆盖更多情况
function getMacAppNames () {
  return new Promise((resolve) => {
    if (process.platform !== 'darwin') { resolve([]); return }
    exec(
      'osascript -e \'tell application "System Events" to get name of every process\'',
      { timeout: 8000 },
      (err, stdout) => {
        if (err) { resolve([]); return }
        // 返回格式：App1, App2, App3, ...
        const apps = stdout.split(',')
          .map(name => name.trim().toLowerCase())
          .filter(Boolean)
        resolve(apps)
      }
    )
  })
}

// ─── 按当前拦截状态切换轮询间隔 ──────────────────────────────────────────
function scheduleScreenGuardInterval () {
  if (screenGuardInterval) {
    clearInterval(screenGuardInterval)
    screenGuardInterval = null
  }
  const interval = screenGuardAlerting
    ? SCREEN_GUARD_INTERVAL_ALERT
    : SCREEN_GUARD_INTERVAL_NORMAL
  screenGuardInterval = setInterval(checkScreenGuard, interval)
}

// ─── 执行一次检测并通知渲染进程 ──────────────────────────────────────────
async function checkScreenGuard () {
  if (!mainWindow || mainWindow.isDestroyed()) return
  // 避免慢速 tasklist/osascript 重叠，防止旧结果覆盖「已关闭录屏」的新结果
  if (screenGuardChecking) return
  screenGuardChecking = true

  try {
    const isMac = process.platform === 'darwin'
    const isWin = process.platform === 'win32'

    // 并行获取进程列表，缩短单次检测耗时
    const [processes, macAppNames] = await Promise.all([
      getRunningProcesses(),
      isMac ? getMacAppNames() : Promise.resolve([])
    ])

    const recorderList = isWin ? RECORDER_PROCESSES_WIN : RECORDER_PROCESSES_MAC
    const vmList = isWin ? VM_PROCESSES_WIN : VM_PROCESSES_MAC
    const keywordWhitelist = isWin ? KEYWORD_WHITELIST_WIN : KEYWORD_WHITELIST_MAC

    let detectedRecorder = null
    let detectedVM = null

    // 1. 精确匹配已知录屏进程（二进制名）
    for (const p of recorderList) {
      if (allowScreenshots && SCREENSHOT_PROCESSES.has(p)) continue
      if (processes.includes(p.toLowerCase())) {
        detectedRecorder = p
        break
      }
    }

    // 2. macOS：精确匹配 App 显示名（osascript 获取，无截断）
    if (!detectedRecorder && isMac) {
      for (const app of RECORDER_APPS_MAC) {
        if (allowScreenshots && SCREENSHOT_PROCESSES.has(app)) continue
        if (macAppNames.includes(app.toLowerCase())) {
          detectedRecorder = app
          break
        }
      }
    }

    // 3. 关键词模糊匹配（捕获未知录屏软件），仅在精确匹配未命中时执行
    if (!detectedRecorder) {
      const allProcs = isMac ? [...new Set([...processes, ...macAppNames])] : processes
      for (const proc of allProcs) {
        if (keywordWhitelist.includes(proc)) continue
        if (allowScreenshots && SCREENSHOT_PROCESSES.has(proc)) continue
        const matched = RECORDER_KEYWORDS.find(kw => proc.includes(kw))
        if (matched) {
          detectedRecorder = `[keyword:${matched}] ${proc}`
          break
        }
      }
    }

    for (const p of vmList) {
      if (processes.includes(p.toLowerCase())) {
        detectedVM = p
        break
      }
    }

    const threatFound = !!(detectedRecorder || detectedVM)

    if (threatFound) {
      // 累计连续检测次数，达到阈值才真正报警（防瞬时误报）
      consecutiveDetections = Math.min(consecutiveDetections + 1, DETECTION_THRESHOLD)
    } else {
      // 未检测到威胁：立即重置计数，同时通知渲染层清除遮罩
      consecutiveDetections = 0
    }

    const shouldAlert = consecutiveDetections >= DETECTION_THRESHOLD
    const wasAlerting = screenGuardAlerting
    screenGuardAlerting = shouldAlert

    mainWindow.webContents.send('screen-guard-change', {
      isRecording: shouldAlert ? !!detectedRecorder : false,
      isVM: shouldAlert ? !!detectedVM : false,
      detected: shouldAlert,
      detectedRecorder: shouldAlert ? detectedRecorder : null,
      detectedVM: shouldAlert ? detectedVM : null
    })

    // 进入/退出拦截态时切换轮询频率，退出后尽快恢复观看
    if (wasAlerting !== screenGuardAlerting && screenGuardInterval) {
      scheduleScreenGuardInterval()
    }
  } catch (e) {
    // 检测失败时静默处理，不影响主功能
  } finally {
    screenGuardChecking = false
  }
}

// ─── 课堂/回放防录屏守护 ──────────────────────────────────────────────
// 内容保护同时限制截图和录屏；允许截图的直播和视频播放使用进程检测拦截已知录屏软件。
function updateWindowContentProtection () {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.setContentProtection(screenGuardEnabled && !allowScreenshots && !teacherScreenSharing)
}

function setTeacherScreenSharing (active) {
  teacherScreenSharing = screenGuardEnabled && allowTeacherScreenShare && active === true
  updateWindowContentProtection()
}

function startScreenGuard (options = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return

  // Electron 的窗口内容保护无法单独放开截图，直播和视频播放按参数关闭它。
  // 此时进程检测仍运行，但无法拦截系统工具或截图/录屏一体工具的所有录屏行为。
  screenGuardEnabled = true
  allowScreenshots = options?.allowScreenshots === true
  allowTeacherScreenShare = options?.allowTeacherScreenShare === true
  teacherScreenSharing = false
  updateWindowContentProtection()

  // 重复开启时仍重新施加内容保护，但不创建多个进程轮询定时器。
  if (screenGuardInterval) return

  consecutiveDetections = 0
  screenGuardAlerting = false
  screenGuardChecking = false
  // 立即检测一次，之后按状态切换间隔（常态 3s / 拦截中 500ms）
  checkScreenGuard()
  scheduleScreenGuardInterval()
}

function stopScreenGuard () {
  screenGuardEnabled = false
  allowScreenshots = false
  allowTeacherScreenShare = false
  teacherScreenSharing = false
  if (screenGuardInterval) {
    clearInterval(screenGuardInterval)
    screenGuardInterval = null
  }
  consecutiveDetections = 0
  screenGuardAlerting = false
  screenGuardChecking = false

  if (mainWindow && !mainWindow.isDestroyed()) {
    updateWindowContentProtection()
    mainWindow.webContents.send('screen-guard-change', {
      isRecording: false,
      isVM: false,
      detected: false,
      detectedRecorder: null,
      detectedVM: null
    })
  }
}

// 用户确认退出或安装更新后，结束整个应用，而不只是关闭主窗口。
function quitApplication () {
  if (isQuitting) return
  isQuitting = true
  stopScreenGuard()

  // 沿用确认后的强制关窗行为，避免课堂 iframe 的 beforeunload 再次阻止退出。
  // 同时关闭链接预览等窗口，随后让 Electron 正常结束主进程及辅助进程。
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.destroy()
  }
  app.quit()
}

// ─── 自定义退出确认弹窗 ───────────────────────────────────────────────────
function enableDevToolsShortcuts (win) {
  const { webContents } = win
  webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return

    const key = String(input.key || '').toLowerCase()
    const isF12 = key === 'f12'
    const isInspectShortcut = (input.control || input.meta) && input.shift && key === 'i'
    if (!isF12 && !isInspectShortcut) return

    event.preventDefault()
    if (webContents.isDevToolsOpened()) {
      webContents.closeDevTools()
    } else {
      webContents.openDevTools({ mode: 'detach' })
    }
  })
}

function showExitConfirmDialog () {
  if (isQuitting || !mainWindow || mainWindow.isDestroyed()) return
  if (exitConfirmWindow && !exitConfirmWindow.isDestroyed()) {
    exitConfirmWindow.focus()
    return
  }

  const ownerWindow = mainWindow
  const bounds = ownerWindow.getBounds()
  const confirmWin = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    parent: ownerWindow,
    modal: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    frame: false,
    show: false,
    transparent: true,
    webPreferences: {
      devTools: !app.isPackaged,
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'confirm-dialog-preload.js')
    }
  })
  exitConfirmWindow = confirmWin
  enableDevToolsShortcuts(confirmWin)

  confirmWin.loadFile(path.join(__dirname, 'confirm-dialog.html'))

  // 主窗口移动或缩放时同步更新弹窗的位置和尺寸
  const syncBounds = () => {
    if (!confirmWin.isDestroyed() && !ownerWindow.isDestroyed()) {
      confirmWin.setBounds(ownerWindow.getBounds())
    }
  }
  ownerWindow.on('move', syncBounds)
  ownerWindow.on('resize', syncBounds)

  confirmWin.once('ready-to-show', () => {
    if (!confirmWin.isDestroyed()) confirmWin.show()
  })

  let cleanedUp = false
  const cleanup = () => {
    if (cleanedUp) return
    cleanedUp = true
    if (!ownerWindow.isDestroyed()) {
      ownerWindow.removeListener('move', syncBounds)
      ownerWindow.removeListener('resize', syncBounds)
    }
    ipcMain.removeListener('exit-dialog-confirm', onConfirm)
    ipcMain.removeListener('exit-dialog-cancel', onCancel)
    if (exitConfirmWindow === confirmWin) exitConfirmWindow = null
    if (!confirmWin.isDestroyed()) confirmWin.destroy()
  }

  const onConfirm = () => {
    appendCrashLog('app-exit', {
      type: 'user-confirm',
      reason: 'window close confirmed',
      exitCode: 0,
      name: app.getVersion(),
    })
    cleanup()
    quitApplication()
  }

  const onCancel = () => {
    cleanup()
  }

  ipcMain.once('exit-dialog-confirm', onConfirm)
  ipcMain.once('exit-dialog-cancel', onCancel)

  confirmWin.once('closed', cleanup)
}

// ─── 创建主窗口 ──────────────────────────────────────────────────────────
function createWindow () {
  const iconPath = process.platform === 'win32'
    ? path.join(__dirname, '../build/icon.ico')
    : path.join(__dirname, '../build/icon.icns')

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 720,
    minWidth: 1320, //1280
    minHeight: 720,
    show: false,
    title: 'Learn InClass',
    icon: iconPath,
    webPreferences: {
      devTools: !app.isPackaged,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      preload: path.join(__dirname, 'preload.js')
    }
  })

  enableDevToolsShortcuts(mainWindow)

  if (isDev) {
    mainWindow.loadURL('http://localhost:8080')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()

    // ─── 周期性内存清理：每 20 分钟执行一次 ──────────────────────────────
    // 1. 清理 HTTP 磁盘缓存，防止长时间运行后缓存文件无限增长
    // 2. 通过 executeJavaScript 触发渲染进程 V8 GC（依赖 --expose-gc 标志）
    const _memCleanTimer = setInterval(() => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        clearInterval(_memCleanTimer)
        return
      }
      mainWindow.webContents.session.clearCache().catch(() => {})
      mainWindow.webContents.executeJavaScript(
        'typeof gc === "function" && gc()'
      ).catch(() => {})
    }, 20 * 60 * 1000)
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })

  mainWindow.on('close', (event) => {
    if (isQuitting) return
    event.preventDefault()
    showExitConfirmDialog()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // ─── 渲染进程崩溃监听 ────────────────────────────────────────────────
  // reason 取值（Electron 文档）：clean-exit / abnormal-exit / killed / crashed /
  //   oom（内存不足）/ launch-failed / integrity-failure。
  // 用于排查长时间运行后偶发崩溃：oom 表示内存泄漏，crashed 表示渲染进程异常，
  // 区分主项目与 iframe 直播子项目责任时直接看此日志。
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    setTeacherScreenSharing(false)
    appendCrashLog('renderer', Object.assign({}, details, {
      name: mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getURL() : '',
      processId: mainWindow && !mainWindow.isDestroyed() ? mainWindow.webContents.getOSProcessId() : '',
      crashDumpsDir: getCrashDumpsDirectory(),
    }))
  })

  // ─── 渲染进程"假死"监听（窗口外壳在但内容卡住）─────────────────────
  // unresponsive 触发时，渲染进程还活着但事件循环被阻塞（死循环、长 GC、IPC 卡死）；
  // 此时 render-process-gone 不会触发。配合 responsive 可估算卡顿时长。
  let unresponsiveAt = 0
  let autoReloadTimer = null
  mainWindow.webContents.on('unresponsive', () => {
    unresponsiveAt = Date.now()
    appendCrashLog('hang', {
      type: 'unresponsive',
      reason: 'hang',
      exitCode: 0,
      name: mainWindow.webContents.getURL(),
      processId: mainWindow.webContents.getOSProcessId(),
    })
    // 自救：卡顿超 15 秒主动 reload，避免用户面对一个永远黑屏/无响应的窗口
    // （iframe 直播页 GPU 崩 / 长时间运行后内容全黑等场景）
    clearTimeout(autoReloadTimer)
    autoReloadTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        appendCrashLog('hang', {
          type: 'auto-reload',
          reason: 'hang>15s',
          exitCode: 0,
          name: mainWindow.webContents.getURL(),
          processId: mainWindow.webContents.getOSProcessId(),
        })
        mainWindow.webContents.reloadIgnoringCache()
      }
    }, 30 * 1000)
  })
  mainWindow.webContents.on('responsive', () => {
    const dur = unresponsiveAt ? Date.now() - unresponsiveAt : -1
    appendCrashLog('hang', {
      type: 'responsive',
      reason: `recovered-after-${dur}ms`,
      exitCode: 0,
      name: mainWindow.webContents.getURL(),
      processId: mainWindow.webContents.getOSProcessId(),
    })
    unresponsiveAt = 0
    clearTimeout(autoReloadTimer)
    autoReloadTimer = null
  })

  // ─── 页面加载失败监听（iframe 直播页加载不出来时会触发）──────────────
  // isMainFrame=false 表示 iframe 失败，最有可能命中你"内容全黑"的场景：
  // iframe 自身渲染进程崩 / 网络断 / 资源 404 时，iframe 区域不会自动恢复。
  mainWindow.webContents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
    appendCrashLog('load-fail', {
      type: isMainFrame ? 'main-frame' : 'iframe',
      reason: `${errorCode}:${errorDescription}`,
      exitCode: 0,
      name: validatedURL,
      currentUrl: mainWindow.webContents.getURL(),
    })
    // -3(ERR_ABORTED) 常见于 iframe 主动刷新或路由切换，不应提示为网络异常。
    if (!isMainFrame && errorCode !== -3 && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('iframe-load-failed', {
        code: errorCode,
        description: errorDescription,
        url: validatedURL,
      })
    }
  })

  // ─── 渲染层 console.error 抓取（捕获 JS 异常 / WebGL context lost 等）──
  // level: 0=debug 1=info 2=warning 3=error。只记录 warning+ 防止刷屏。
  mainWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    if (level >= 2) {
      // 截断超长消息防止日志爆掉
      const msg = String(message).slice(0, 500).replace(/\n/g, ' ')
      appendCrashLog('console', {
        type: level === 3 ? 'error' : 'warn',
        reason: msg,
        exitCode: 0,
        name: `${sourceId}:${line}`,
        currentUrl: mainWindow.webContents.getURL(),
      })
    }
  })

  // ─── preload 异常监听 ────────────────────────────────────────────────
  // preload 失败通常发生在打包路径、asar、权限或语法错误场景，会导致渲染侧能力缺失。
  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    appendCrashLog('preload', {
      type: 'preload-error',
      reason: error,
      exitCode: '',
      name: preloadPath,
      currentUrl: mainWindow.webContents.getURL(),
    })
  })
}

// ─── 应用内链接预览 ────────────────────────────────────────────────────────
// 链接资源使用独立、隔离的 Electron 会话打开，避免 iframe 的嵌入限制。
// 部分目标网页会读取跨域响应中的 x-trace-id；服务端未暴露该响应头时，
// Chromium 会报 “Refused to get unsafe header”。这里只为链接预览会话补充暴露声明。
function configureLinkPreviewSession () {
  const previewSession = session.fromPartition('persist:link-preview')
  if (linkPreviewSessionConfigured) return previewSession

  previewSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = details.responseHeaders || {}
    const exposeHeaderKey = Object.keys(responseHeaders).find(
      key => key.toLowerCase() === 'access-control-expose-headers'
    )
    const currentValues = exposeHeaderKey ? responseHeaders[exposeHeaderKey] || [] : []
    const exposedHeaders = currentValues.join(', ')
    const exposedHeaderNames = exposedHeaders
      .toLowerCase()
      .split(',')
      .map(value => value.trim())

    if (!exposedHeaderNames.includes('x-trace-id')) {
      responseHeaders[exposeHeaderKey || 'Access-Control-Expose-Headers'] = [
        exposedHeaders ? `${exposedHeaders}, x-trace-id` : 'x-trace-id'
      ]
    }

    callback({ responseHeaders })
  })

  linkPreviewSessionConfigured = true
  return previewSession
}

function openLinkPreviewWindow (rawUrl) {
  let targetUrl
  try {
    targetUrl = new URL(rawUrl)
  } catch (_) {
    return false
  }

  if (!['http:', 'https:'].includes(targetUrl.protocol)) return false

  const iconPath = process.platform === 'win32'
    ? path.join(__dirname, '../build/icon.ico')
    : path.join(__dirname, '../build/icon.icns')
  const previewSession = configureLinkPreviewSession()
  const linkWindow = new BrowserWindow({
    parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: '链接内容',
    icon: iconPath,
    webPreferences: {
      devTools: !app.isPackaged,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      session: previewSession
    }
  })

  enableDevToolsShortcuts(linkWindow)
  linkPreviewWindows.add(linkWindow)
  linkWindow.once('ready-to-show', () => linkWindow.show())
  linkWindow.on('closed', () => linkPreviewWindows.delete(linkWindow))
  linkWindow.webContents.setWindowOpenHandler(({ url }) => {
    openLinkPreviewWindow(url)
    return { action: 'deny' }
  })
  linkWindow.loadURL(targetUrl.toString()).catch(() => {
    if (!linkWindow.isDestroyed()) linkWindow.show()
  })
  return true
}

// ─── 版本更新：工具函数 ───────────────────────────────────────────────────────
/**
 * 带进度回调的文件下载，自动跟随 301/302 重定向
 * @param {string} url 下载地址
 * @param {string} destPath 本地保存路径
 * @param {function} onProgress 进度回调(0-100)
 * @returns {Promise<string>} 保存路径
 */
function downloadFileWithProgress (url, destPath, onProgress) {
  return new Promise((resolve, reject) => {
    /** 解析最终 href，并处理相对路径 / 协议相对 // / 大小写 HTTPS: */
    const toAbsoluteHref = (reqUrl, baseHref) => {
      const s = String(reqUrl).trim()
      const base = baseHref || 'https://_/'
      try {
        return new URL(s, base).href
      } catch {
        throw new Error(`无效的下载地址: ${s}`)
      }
    }

    const moduleForHref = (href) => {
      const proto = new URL(href).protocol
      if (proto === 'https:') return https
      if (proto === 'http:') return http
      throw new Error(`不支持的协议: ${proto}`)
    }

    const doRequest = (reqUrl, baseHref) => {
      let href
      try {
        href = toAbsoluteHref(reqUrl, baseHref)
      } catch (e) {
        reject(e)
        return
      }

      const mod = moduleForHref(href)
      mod.get(href, (response) => {
        const code = response.statusCode
        // 跟随重定向（含相对 Location）
        if (code === 301 || code === 302 || code === 303 || code === 307 || code === 308) {
          const loc = response.headers.location
          if (!loc) {
            reject(new Error('重定向响应缺少 Location'))
            return
          }
          doRequest(loc, href)
          return
        }
        if (response.statusCode !== 200) {
          reject(new Error(`下载失败，状态码: ${response.statusCode}`))
          return
        }

        const totalLength = parseInt(response.headers['content-length'] || '0', 10)
        let downloaded = 0
        const file = fs.createWriteStream(destPath)

        response.on('data', (chunk) => {
          downloaded += chunk.length
          file.write(chunk)
          if (totalLength > 0) {
            onProgress(Math.min(99, Math.round((downloaded / totalLength) * 100)))
          }
        })

        response.on('end', () => {
          file.close(() => {
            onProgress(100)
            resolve(destPath)
          })
        })

        response.on('error', (err) => {
          file.close()
          fs.unlink(destPath, () => {})
          reject(err)
        })
      }).on('error', reject)
    }

    doRequest(url)
  })
}

// ─── macOS 媒体权限：状态查询 & 主动申请 ─────────────────────────────────────
ipcMain.handle('get-media-access-status', (_, mediaType) => {
  if (process.platform !== 'darwin') return 'granted'
  return systemPreferences.getMediaAccessStatus(mediaType)
})

ipcMain.handle('ask-for-media-access', async (_, mediaType) => {
  if (process.platform !== 'darwin') return true
  try {
    return await systemPreferences.askForMediaAccess(mediaType)
  } catch {
    return false
  }
})

async function createImageFromSource (source) {
  if (!source || typeof source !== 'string') {
    throw new Error('图片地址为空')
  }

  if (source.startsWith('data:image/')) {
    return nativeImage.createFromDataURL(source)
  }

  if (/^https?:\/\//i.test(source)) {
    const response = await fetch(source)
    if (!response.ok) {
      throw new Error(`图片下载失败：${response.status}`)
    }
    const arrayBuffer = await response.arrayBuffer()
    return nativeImage.createFromBuffer(Buffer.from(arrayBuffer))
  }

  const filePath = source.startsWith('file://') ? fileURLToPath(source) : source
  return nativeImage.createFromBuffer(fs.readFileSync(filePath))
}

ipcMain.handle('copy-image-to-clipboard', async (_, source) => {
  try {
    const image = await createImageFromSource(source)
    if (image.isEmpty()) {
      return { success: false, message: '图片读取失败' }
    }
    clipboard.writeImage(image)
    return { success: true }
  } catch (err) {
    return { success: false, message: err.message || '复制失败' }
  }
})

function execCommand (command, timeout = 5000) {
  return new Promise((resolve) => {
    exec(command, { timeout }, (err, stdout) => {
      if (err) { resolve(''); return }
      resolve(String(stdout || '').trim())
    })
  })
}

function getPlatformName () {
  if (process.platform === 'win32') return 'Windows'
  if (process.platform === 'darwin') return 'macOS'
  return os.type() || process.platform
}

function getDeviceId () {
  const deviceFile = path.join(app.getPath('userData'), 'device-id')
  try {
    if (fs.existsSync(deviceFile)) {
      const savedId = fs.readFileSync(deviceFile, 'utf8').trim()
      if (savedId) return savedId
    }
  } catch (err) {}

  const deviceId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex')
  try {
    fs.writeFileSync(deviceFile, deviceId, 'utf8')
  } catch (err) {}
  return deviceId
}

async function getDeviceModel () {
  if (process.platform === 'win32') {
    const output = await execCommand('wmic csproduct get name')
    const model = output.split(/\r?\n/).map(line => line.trim()).filter(Boolean).find(line => line.toLowerCase() !== 'name')
    return model || os.cpus()?.[0]?.model?.trim() || 'Windows PC'
  }

  if (process.platform === 'darwin') {
    const output = await execCommand('sysctl -n hw.model')
    return output || os.cpus()?.[0]?.model?.trim() || 'Mac'
  }

  return os.cpus()?.[0]?.model?.trim() || os.type() || 'Desktop'
}

// ─── 获取请求头设备信息 ───────────────────────────────────────────────────────
ipcMain.handle('get-device-info', async () => {
  const osName = os.hostname()
  const systemVersion = app.getVersion()
  const deviceType = process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'windows' : process.platform
  const deviceModel = await getDeviceModel()

  return {
    deviceId: getDeviceId(),
    deviceModel,
    systemVersion,
    osName,
    deviceType,
    os: getPlatformName()
  }
})

// ─── 获取系统信息 ─────────────────────────────────────────────────────────────
ipcMain.handle('get-system-info', () => {
  const platform = os.platform()
  const release = os.release()

  let osName
  if (platform === 'win32') {
    const buildNum = parseInt((release.split('.')[2] || '0'), 10)
    const winVersion = buildNum >= 22000 ? 'Windows 11' : 'Windows 10'
    osName = `${winVersion} (${release})`
  } else if (platform === 'darwin') {
    const majorKernel = parseInt(release.split('.')[0], 10)
    const macVersionMap = {
      20: 'macOS 11 Big Sur',
      21: 'macOS 12 Monterey',
      22: 'macOS 13 Ventura',
      23: 'macOS 14 Sonoma',
      24: 'macOS 15 Sequoia',
    }
    const macName = macVersionMap[majorKernel] || `macOS (Darwin ${release})`
    osName = `${macName} (${release})`
  } else {
    osName = `${os.type()} ${release}`
  }

  const cpus = os.cpus()
  const cpuModel = cpus.length > 0 ? cpus[0].model.trim() : '未知'
  const totalMemGB = Math.round(os.totalmem() / (1024 ** 3))

  return { os: osName, cpu: cpuModel, memory: `${totalMemGB} GB` }
})

// ─── 获取当前应用版本 ─────────────────────────────────────────────────────────
ipcMain.handle('get-app-version', () => app.getVersion())

// ─── 检查是否有新版本 ─────────────────────────────────────────────────────────
ipcMain.handle('check-for-update', async () => {
  try {
    const currentVersion = app.getVersion()
    // Node.js 18+ 内置 fetch；若运行环境不支持请改用 https.get
    const res = await fetch(VERSION_CHECK_URL, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return { hasUpdate: false }

    const json = await res.json()
    const data = json.data ?? json
    const latestVersion = data.systemVersion
    const winUrl = data.windowsUrl
    const macUrl = data.macUrl

    if (!latestVersion || latestVersion === currentVersion) {
      return { hasUpdate: false }
    }

    const downloadUrl = process.platform === 'win32' ? winUrl : macUrl
    const isForceUpdate = data.isForceUpdate ?? 0
    return {
      hasUpdate: true,
      version: latestVersion,
      downloadUrl,
      updateContent: data.updateContent || '',
      isForceUpdate
    }
  } catch (e) {
    return { hasUpdate: false, error: e.message }
  }
})

// ─── 下载更新包（带进度推送）─────────────────────────────────────────────────
ipcMain.on('download-update', async (event, downloadUrl) => {
  const ext = process.platform === 'win32' ? '.exe' : '.dmg'
  const tempPath = path.join(os.tmpdir(), `lisheng-update${ext}`)

  // 若旧缓存文件存在先删除
  if (fs.existsSync(tempPath)) {
    try { fs.unlinkSync(tempPath) } catch (_) {}
  }

  try {
    await downloadFileWithProgress(downloadUrl, tempPath, (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('update-download-progress', progress)
      }
    })
    if (!event.sender.isDestroyed()) {
      event.sender.send('update-download-complete', tempPath)
    }
  } catch (err) {
    if (!event.sender.isDestroyed()) {
      event.sender.send('update-download-error', err.message)
    }
  }
})

// ─── 打开安装包并退出应用 ─────────────────────────────────────────────────────
ipcMain.on('install-update', async (event, filePath) => {
  // 安装包交给系统打开后，复用已确认的退出流程，关闭所有窗口及应用进程。
  await shell.openPath(filePath)
  quitApplication()
})

// ─── 检测重新安装并清除旧会话数据（Windows + macOS 通用）────────────────────
// 原理：将可执行文件的"创建时间 (birthtimeMs)"作为安装指纹保存到 userData。
//   - 首次安装：无指纹文件 → 记录指纹，不清除数据
//   - 重新安装：系统为新文件分配新的创建时间 → 指纹不匹配 → 清除会话数据
//   - 版本升级（覆盖安装）：文件 birthtime 不变 → 指纹匹配 → 不清除数据
// Windows: NSIS 解压时文件获得新 birthtime；macOS: DMG 拖拽安装后文件为新拷贝
async function clearDataOnReinstall () {
  try {
    const userDataPath = app.getPath('userData')
    const markerFile = path.join(userDataPath, '.install-fingerprint')
    const exePath = app.getPath('exe')

    const exeStat = fs.statSync(exePath)
    const fingerprint = exeStat.birthtimeMs.toString()

    let storedFingerprint = ''
    try {
      storedFingerprint = fs.readFileSync(markerFile, 'utf8').trim()
    } catch (_) {}

    if (storedFingerprint && storedFingerprint !== fingerprint) {
      // 指纹不同 → 检测到重新安装，清除 Chromium 会话数据
      // 注意：排除 localstorage，避免清除用户"记住密码"等本地偏好设置
      await session.defaultSession.clearStorageData({
        storages: ['appcache', 'cookies', 'filesystem', 'indexdb', 'shadercache', 'websql', 'serviceworkers', 'cachestorage']
      })
    }

    // 写入/更新安装指纹
    fs.mkdirSync(userDataPath, { recursive: true })
    fs.writeFileSync(markerFile, fingerprint)
  } catch (_) {
    // 静默处理，不影响主流程
  }
}

app.whenReady().then(async () => {
  if (!await prepareMacInstallation({ app, dialog })) {
    quitApplication()
    return
  }
  Menu.setApplicationMenu(null)
  await clearDataOnReinstall()
  startRunStateDiagnostics()

  // ─── 启动标记 + GPU 状态写入 crash.log ──────────────────────────────
  // 每次启动都打一行，帮你从日志反推应用最近运行了几次、上次启动到这次之间是否有崩溃；
  // 同时记录 GPU 信息（vendor/driver），排查"内容全黑"时区分软件渲染 vs 硬件加速失败。
  appendCrashLog('startup', {
    type: 'startup',
    reason: `electron=${process.versions.electron} chrome=${process.versions.chrome} platform=${process.platform}`,
    exitCode: 0,
    name: app.getVersion(),
  })
  appendCrashLog('startup', {
    type: 'crash-reporter',
    reason: isLocalCrashReporterStarted() ? 'started' : 'start-failed',
    exitCode: 0,
    name: getCrashDumpsDirectory(),
  })
  app.getGPUInfo('basic').then(info => {
    const gpu = (info?.auxAttributes && info.auxAttributes.glRenderer) ||
      (info?.gpuDevice && info.gpuDevice[0] && JSON.stringify(info.gpuDevice[0])) || 'unknown'
    appendCrashLog('startup', {
      type: 'gpu',
      reason: String(gpu).slice(0, 300),
      exitCode: 0,
      name: '',
    })
  }).catch(() => {})

  // ─── macOS 摄像头 / 麦克风 / 屏幕等权限处理 ─────────────────────────────
  // Electron 默认拒绝所有渲染进程的权限请求，需手动放行媒体权限。
  // 此处理器在 macOS 上触发系统级权限弹窗（用户首次使用时需手动授权）。
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const ALLOWED = [
      'media',          // getUserMedia（摄像头 + 麦克风）
      'camera',
      'microphone',
      'display-capture', // 屏幕共享
      'mediaKeySystem',
      'geolocation',
      'notifications',
      'fullscreen',
      'openExternal',
      'clipboard-read',
      'clipboard-sanitized-write',
    ]
    callback(ALLOWED.includes(permission))
  })

  // 检查渲染进程是否已拥有某项权限（供 navigator.permissions.query 使用）
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const ALLOWED = ['media', 'camera', 'microphone', 'display-capture', 'mediaKeySystem', 'fullscreen']
    return ALLOWED.includes(permission)
  })

  // ─── 屏幕共享：拦截 getDisplayMedia() 请求 ──────────────────────────────
  // Electron 17+ 必须通过此处理器才能在渲染进程（含 iframe）中使用屏幕共享。
  //
  // macOS 策略（useSystemPicker: true）：
  //   在 macOS 12.3+ 上启用系统原生屏幕选取器（与 Chrome/Safari 体验一致）。
  //   开启后 Electron 完全将 getDisplayMedia() 交给 macOS 系统处理，
  //   handler 本身不会被调用（官方文档行为），彻底避免手动构造流导致的
  //   ERROR_DEVICE_UNKNOWNERROR (10000) 兼容性问题。
  //   旧版 macOS 或 Windows/Linux 忽略该选项，仍走 handler 逻辑。
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    // ── 非 macOS 或 macOS < 12.3 的兜底逻辑 ─────────────────────────
    // macOS 12.3+ 已由系统原生 picker 处理，此 handler 不会被执行。
    // 以下逻辑仅在 Windows / Linux / 旧版 macOS 时生效。

    if (process.platform === 'darwin') {
      // 旧版 macOS 仍需手动检查权限
      const screenStatus = systemPreferences.getMediaAccessStatus('screen')
      if (screenStatus !== 'granted') {
        if (screenStatus === 'not-determined') {
          // 触发 macOS 将应用注册到屏幕录制列表（忽略结果，仅为副作用）
          await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }).catch(() => {})
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('screen-permission-denied', { status: screenStatus })
        }
        callback({})
        return
      }
    }

    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1, height: 1 },
      })
      if (!sources || sources.length === 0) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('screen-capture-failed', { reason: 'no-sources' })
        }
        callback({})
        return
      }
      const streams = { video: sources[0] }
      if (process.platform === 'win32') {
        streams.audio = 'loopback'
      }
      callback(streams)
    } catch (err) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('screen-capture-failed', { reason: err.message || 'unknown' })
      }
      callback({})
    }
  }, { useSystemPicker: process.platform === 'darwin' })

  // ─── macOS 系统级媒体权限申请 ────────────────────────────────────────────
  // systemPreferences.askForMediaAccess 触发 macOS "相机/麦克风" 系统弹窗。
  // 必须在主进程调用，renderer 无法直接触发系统级授权对话框。
  if (process.platform === 'darwin') {
    // 预先请求，避免用户进入直播间时才弹出打断体验
    Promise.all([
      systemPreferences.askForMediaAccess('camera'),
      systemPreferences.askForMediaAccess('microphone'),
    ]).catch(() => {})
  }

  // ─── 直播页缓存策略 ────────────────────────────────────────────────────
  // HTML 每次校验更新；带内容 hash 或显式版本号的 JS/CSS/字体/图片长期缓存。
  // Electron 与 Chrome 缓存隔离，iframe 首次冷启动尤其依赖这里减少重复下载。
  registerLiveResourceDiagnostics()
  session.defaultSession.webRequest.onHeadersReceived(
    // { urls: ['https://live.fjlsjy123.com/*', 'http://live.fjlsjy123.com/*'] },
    { urls: ['https://live.fjlsjy123.com/*', 'http://test.live.fjlsjy123.com/*'] },
    (details, callback) => {
      const headers = Object.assign({}, details.responseHeaders)
      Object.keys(headers).forEach(key => {
        const lowerKey = key.toLowerCase()
        if (
          lowerKey === 'cache-control' ||
          lowerKey === 'pragma' ||
          lowerKey === 'expires'
        ) {
          delete headers[key]
        }
      })

      let pathname = ''
      try {
        pathname = new URL(details.url).pathname
      } catch (_) {}

      const isDocument =
        details.resourceType === 'mainFrame' ||
        details.resourceType === 'subFrame'
      const isScriptOrStyle =
        details.resourceType === 'script' ||
        details.resourceType === 'stylesheet'
      const isStaticAsset = ['script', 'stylesheet', 'font', 'image']
        .includes(details.resourceType)
      const hasContentHash =
        /[.-][a-f0-9]{8,}(?:\.async|\.chunk)?\.(?:js|css|woff2?|ttf|png|jpe?g|gif|svg|webp|ico)$/i
          .test(pathname)
      const hasExplicitVersion =
        /(?:_v|-)(?:\d+\.){2}\d+(?:\.min)?\.js$/i.test(pathname)

      if (isDocument) {
        headers['cache-control'] = ['no-cache, must-revalidate']
      } else if (isStaticAsset && (hasContentHash || hasExplicitVersion)) {
        headers['cache-control'] = ['public, max-age=31536000, immutable']
      } else if (isScriptOrStyle) {
        headers['cache-control'] = ['no-cache, must-revalidate']
      }
      callback({ responseHeaders: headers })
    }
  )

  // 提前建立直播站点和 SDK CDN 的连接，减少用户点击进入课堂后的 DNS/TCP/TLS 等待。
  // preconnect 只做连接预热，不请求业务数据，失败时静默降级为正常加载。
  if (typeof session.defaultSession.preconnect === 'function') {
    // ;['https://live.fjlsjy123.com', 'https://g.alicdn.com'].forEach(url => {
    ;['https://live.fjlsjy123.com', 'https://g.alicdn.com'].forEach(url => {
      try {
        session.defaultSession.preconnect({ url, numSockets: 6 })
      } catch (_) {}
    })
  }

  createWindow()

  app.on('activate', () => {
    if (!isQuitting && BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (!isQuitting && process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', (event) => {
  appendCrashLog('app-exit', {
    type: 'before-quit',
    reason: 'app is quitting',
    exitCode: 0,
    name: app.getVersion(),
  })
  // Dock、Cmd+Q 和系统发起的退出也只确认一次；确认后不再拦截。
  if (!isQuitting && mainWindow && !mainWindow.isDestroyed()) {
    event.preventDefault()
    showExitConfirmDialog()
  }
})

app.on('will-quit', () => {
  appendCrashLog('app-exit', {
    type: 'will-quit',
    reason: 'app will quit',
    exitCode: 0,
    name: app.getVersion(),
  })
  markRunStateExited('will-quit')
})

// ─── 全局子进程崩溃监听 ──────────────────────────────────────────────────
// child-process-gone 覆盖 GPU、Utility、Pepper-Plugin、Zygote 等所有非主进程崩溃；
// 与 webContents.on('render-process-gone') 互补：渲染进程的 OOM 大多走 render-process-gone，
// GPU/屏幕共享/视频解码相关的句柄泄漏导致的崩溃则在这里捕获（type=GPU 是关键信号）。
app.on('child-process-gone', (_event, details) => {
  appendCrashLog(details.type || 'child', Object.assign({}, details, {
    crashDumpsDir: getCrashDumpsDirectory(),
  }))
})

// 监听来自渲染进程的最小化请求
ipcMain.on('window-minimize', (event) => {
  // 获取发送该消息的窗口并最小化
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isMinimized()) {
    win.minimize();
  }
});

// 课堂/回放防录屏：窗口内容保护 + 录屏/虚拟机进程告警；离开受保护页面后关闭
ipcMain.on('set-screen-guard', (event, enabled, options) => {
  if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) return
  if (enabled) {
    startScreenGuard(options)
  } else {
    stopScreenGuard()
  }
})

// 仅教师课堂允许在共享期间暂停窗口内容保护，进程检测仍继续运行。
ipcMain.on('set-classroom-screen-sharing', (event, active) => {
  if (!mainWindow || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents) return
  setTeacherScreenSharing(active)
})

// ─── macOS 录屏权限查询与系统设置引导 ──────────────────────────────────
registerScreenPermissionHandlers({ ipcMain, systemPreferences, desktopCapturer, shell })

// ─── 打开崩溃日志所在目录（方便用户回传 crash.log） ──────────────────────
ipcMain.handle('open-crash-log-folder', () => {
  try {
    const logFile = path.join(app.getPath('userData'), 'crash.log')
    if (fs.existsSync(logFile)) {
      shell.showItemInFolder(logFile)
    } else {
      shell.openPath(app.getPath('userData'))
    }
    return true
  } catch (_) {
    return false
  }
})

// ─── 用系统默认浏览器打开外部链接 ────────────────────────────────────────
ipcMain.handle('open-external-url', (_, url) => {
  if (!url || !url.startsWith('http')) return false
  shell.openExternal(url)
  return true
})

// ─── 在应用内独立窗口打开网页链接 ──────────────────────────────────────────
ipcMain.handle('open-in-app-url', (_, url) => openLinkPreviewWindow(url))
