import axios from 'axios'
import { Message, MessageBox } from 'element-ui'
import { getToken, clearAuth } from './auth'
import router from '@/router'
import pkg from '../../package.json'

// ─── 创建 axios 实例 ──────────────────────────────────────────
const service = axios.create({
  baseURL: process.env.VUE_APP_BASE_API,
  timeout: Number(process.env.VUE_APP_REQUEST_TIMEOUT) || 500000,
  headers: {
    'Content-Type': 'application/json;charset=utf-8'
  }
})

let deviceInfoPromise = null

function getFallbackDeviceInfo() {
  const userAgent = navigator.userAgent || ''
  const isMac = /Macintosh|Mac OS X/i.test(userAgent)
  const isWindows = /Windows/i.test(userAgent)

  return {
    deviceId: localStorage.getItem('deviceId') || '',
    deviceModel: navigator.platform || '',
    systemVersion: userAgent,
    osName: navigator.platform || '',
    deviceType: isMac ? 'mac' : isWindows ? 'windows' : 'web'
  }
}

async function getDeviceInfo() {
  if (!deviceInfoPromise) {
    deviceInfoPromise = (async () => {
      if (window.electronAPI?.getDeviceInfo) {
        return window.electronAPI.getDeviceInfo()
      }
      return getFallbackDeviceInfo()
    })().catch(error => {
      console.warn('[Device Info Error]', error)
      return getFallbackDeviceInfo()
    })
  }

  return deviceInfoPromise
}

function normalizeHeaderValue(value) {
  return encodeURIComponent(String(value))
}

function setDeviceHeaders(headers, deviceInfo) {
  if (!headers || !deviceInfo) return
  ;['deviceId', 'deviceModel', 'systemVersion', 'osName', 'deviceType'].forEach(key => {
    if (deviceInfo[key]) {
      headers[key] = normalizeHeaderValue(deviceInfo[key])
    }
  })
}

// ─── 请求拦截器 ───────────────────────────────────────────────
service.interceptors.request.use(
  async config => {
    config.headers.appVersion = pkg.version

    const deviceInfo = await getDeviceInfo()
    setDeviceHeaders(config.headers, deviceInfo)

    // 携带 Token
    const token = getToken()
    if (token && !config.skipAuthorization) {
      config.headers['Authorization'] = `Bearer ${token}`
    }

    // FormData 的 boundary 必须由浏览器生成，不要手动覆盖 multipart Content-Type。
    if (config.data instanceof FormData) {
      if (typeof config.headers.setContentType === 'function') {
        config.headers.setContentType(false)
      } else {
        delete config.headers['Content-Type']
        delete config.headers['content-type']
      }
    }

    return config
  },
  error => {
    console.error('[Request Error]', error)
    return Promise.reject(error)
  }
)

// ─── 响应拦截器 ───────────────────────────────────────────────
service.interceptors.response.use(
  response => {
    // 文件流直接透传完整 response，不走业务码校验
    if (response.config?.responseType === 'blob') {
      return response
    }

    if (response.config?.rawResponse) {
      return response.data
    }

    const res = response.data

    // 根据业务状态码处理（按实际后端约定修改 code 字段名和成功值）
    const successCodes = [200, 0, '200', '0', 'success']
    if (successCodes.includes(res.code)) {
      return res
    }

    const businessMsgMap = {
      4011: '账号已在其他设备登录，当前登录已失效',
      4012: '当前账号正在直播中，无法顶号',
      4013: '当前账号正在直播中，无法顶号'
    }

    if ([4011, '4011'].includes(res.code)) {
      if (!response.config?.skipAuthRedirect) handleAccountInvalidated(businessMsgMap[4011])
      const error = new Error(res.message || res.msg || businessMsgMap[4011])
      error.code = res.code
      return Promise.reject(error)
    }

    if ([4012, 4013, '4012', '4013'].includes(res.code)) {
      if (!response.config?.skipErrorMessage) {
        Message({
          message: businessMsgMap[res.code] || businessMsgMap[Number(res.code)],
          type: 'error',
          duration: 3000
        })
      }
      return Promise.reject(new Error(res.message || res.msg || businessMsgMap[res.code] || businessMsgMap[Number(res.code)]))
    }

    // Token 失效 / 未授权
    if ([401, 403, '401', '403', 'UNAUTHORIZED'].includes(res.code)) {
      if (!response.config?.skipAuthRedirect) handleUnauthorized()
      const error = new Error(res.message || '登录已过期，请重新登录')
      error.code = res.code
      return Promise.reject(error)
    }

    // 其他业务错误
    if (!response.config?.skipErrorMessage) {
      Message({
        message: res.message || res.msg || '请求失败',
        type: 'error',
        duration: 3000
      })
    }
    return Promise.reject(Object.assign(new Error(res.message || res.msg || 'Error'), { code: res.code }))
  },
  error => {
    if (axios.isCancel(error)) {
      console.warn('[Request Cancelled]', error.message)
      return Promise.reject(error)
    }

    const status = error.response?.status
    const msgMap = {
      400: '请求参数错误',
      401: '未授权，请重新登录',
      403: '拒绝访问',
      404: '请求地址不存在',
      408: '请求超时',
      500: '服务器内部错误',
      502: '网关错误',
      503: '服务不可用',
      4011: '账号已在其他设备登录，当前登录已失效',
      4012: '当前账号正在直播中，无法顶号',
      4013: '当前账号正在直播中，无法顶号'

    }

    const message = msgMap[status] || error.message || '网络异常，请检查网络连接'

    if (status === 401) {
      if (!error.config?.skipAuthRedirect) handleUnauthorized()
    } else if (status === 4011) {
      if (!error.config?.skipAuthRedirect) handleAccountInvalidated(message)
    } else if (!error.config?.skipErrorMessage) {
      Message({ message, type: 'error', duration: 3000 })
    }

    return Promise.reject(error)
  }
)

// ─── 处理登录过期 ─────────────────────────────────────────────
let isShowUnauthorizedDialog = false
function handleUnauthorized() {
  if (isShowUnauthorizedDialog) return
  isShowUnauthorizedDialog = true
  MessageBox.confirm('登录已过期，请重新登录', '提示', {
    confirmButtonText: '重新登录',
    cancelButtonText: '取消',
    type: 'warning',
    showCancelButton: false,
    closeOnClickModal: false
  }).finally(() => {
    isShowUnauthorizedDialog = false
    clearAuth()
    router.push('/login')
  })
}
let isAccountDialog = false
function handleAccountInvalidated(message) {

  if (isAccountDialog || isShowUnauthorizedDialog) return
  isAccountDialog = true
  isShowUnauthorizedDialog = true
  MessageBox.confirm(message, '提示', {
    confirmButtonText: '重新登录',
    cancelButtonText: '取消',
    type: 'warning',
    showCancelButton: false,
    closeOnClickModal: false
  }).finally(() => {
    isAccountDialog = false
    setTimeout(() => {
      isShowUnauthorizedDialog = false
    }, 3000)
    clearAuth()
    router.push('/login')
  })
}

// ─── 取消请求工具 ─────────────────────────────────────────────
const pendingRequests = new Map()

function generateRequestKey(config) {
  const { method, url, params, data } = config
  return [method, url, JSON.stringify(params), JSON.stringify(data)].join('&')
}

export function addPendingRequest(config) {
  const key = generateRequestKey(config)
  if (!pendingRequests.has(key)) {
    config.cancelToken = new axios.CancelToken(cancel => {
      pendingRequests.set(key, cancel)
    })
  }
}

export function removePendingRequest(config) {
  const key = generateRequestKey(config)
  if (pendingRequests.has(key)) {
    const cancel = pendingRequests.get(key)
    cancel(key)
    pendingRequests.delete(key)
  }
}

export function clearPendingRequests() {
  pendingRequests.forEach(cancel => cancel())
  pendingRequests.clear()
}

// ─── 封装常用请求方法 ─────────────────────────────────────────

/**
 * GET 请求
 * @param {string} url
 * @param {object} params - 查询参数
 * @param {object} config - 额外 axios 配置
 */
export function get(url, params = {}, config = {}) {
  return service.get(url, { params, ...config })
}

/**
 * POST 请求
 * @param {string} url
 * @param {object} data - 请求体
 * @param {object} config - 额外 axios 配置
 */
export function post(url, data = {}, config = {}) {
  return service.post(url, data, config)
}

/**
 * PUT 请求
 * @param {string} url
 * @param {object} data
 * @param {object} config
 */
export function put(url, data = {}, config = {}) {
  return service.put(url, data, config)
}

/**
 * PATCH 请求
 * @param {string} url
 * @param {object} data
 * @param {object} config
 */
export function patch(url, data = {}, config = {}) {
  return service.patch(url, data, config)
}

/**
 * DELETE 请求
 * @param {string} url
 * @param {object} params
 * @param {object} config
 */
export function del(url, params = {}, config = {}) {
  return service.delete(url, { params, ...config })
}

/**
 * 文件上传
 * @param {string} url
 * @param {FormData} formData
 * @param {Function} onProgress - 上传进度回调 (percent: number) => void
 */
export function upload(url, formData, onProgress) {
  return service.post(url, formData, {
    onUploadProgress: e => {
      if (onProgress && e.total) {
        onProgress(Math.round((e.loaded * 100) / e.total))
      }
    }
  })
}

/**
 * 从 Content-Disposition 解析文件名
 * 优先 RFC 5987 的 filename*=UTF-8''...，避免 Mac 上中文乱码
 */
function parseContentDispositionFilename(disposition) {
  if (!disposition) return ''

  // filename*=UTF-8''%E4%B8%AD%E6%96%87.xlsx
  const starMatch = disposition.match(/filename\*\s*=\s*([^;]+)/i)
  if (starMatch && starMatch[1]) {
    let value = starMatch[1].trim().replace(/^["']|["']$/g, '')
    // charset'lang'encoded-value
    const rfc5987 = value.match(/^(?:UTF-8|utf-8)''(.+)$/)
    if (rfc5987) {
      try {
        return decodeURIComponent(rfc5987[1])
      } catch (_) {}
    }
    try {
      return decodeURIComponent(value)
    } catch (_) {}
  }

  // filename="xxx.xlsx" 或 filename=xxx.xlsx
  const plainMatch = disposition.match(/filename\s*=\s*((["']).*?\2|[^;\n]*)/i)
  if (plainMatch && plainMatch[1]) {
    let value = plainMatch[1].replace(/^["']|["']$/g, '').trim()
    try {
      value = decodeURIComponent(value)
    } catch (_) {}
    // 部分服务端把 UTF-8 字节按 Latin-1 写入 filename，Mac 上会乱码
    if (/[\u00C0-\u00FF]/.test(value)) {
      try {
        const bytes = Uint8Array.from(value, ch => ch.charCodeAt(0))
        const decoded = new TextDecoder('utf-8').decode(bytes)
        if (decoded && !decoded.includes('\uFFFD')) {
          value = decoded
        }
      } catch (_) {}
    }
    return value
  }

  return ''
}

/**
 * 文件下载
 * @param {string} url
 * @param {object} params
 * @param {string} filename - 下载文件名
 */
export async function download(url, params = {}, filename = 'download') {
  const response = await service.get(url, {
    params,
    responseType: 'blob'
  })
  // 拦截器透传了完整 response，data 是 Blob
  const blob = new Blob([response.data])

  const disposition = response.headers?.['content-disposition'] || ''
  const finalFilename = parseContentDispositionFilename(disposition) || filename

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = finalFilename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(objectUrl)
}

export default service
