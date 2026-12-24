<template>
  <div class="imm-preview" v-loading="loading" element-loading-text="文件加载中...">
    <div v-show="!previewError" ref="mount" class="imm-preview-mount"></div>
    <div v-if="previewError" class="imm-preview-error" role="alert">
      <span>{{ previewError.message }}</span>
      <el-button v-if="previewError.retry" type="primary" size="small" @click="openPreview">重新打开</el-button>
    </div>
  </div>
</template>

<script>
import { getImmWebOfficeToken, refreshImmWebOfficeToken } from '@/api/filePreview'
import { getToken } from '@/utils/auth'

const SDK_URL = 'https://g.alicdn.com/IMM/office-js/1.1.19/aliyun-web-office-sdk.min.js'
let sdkPromise
let activePreview

function loadSdk() {
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SDK_URL
      const timeout = setTimeout(fail, 20000)

      function fail() {
        clearTimeout(timeout)
        script.remove()
        reject(new Error('WebOffice SDK 加载失败'))
      }

      script.onload = () => {
        if (typeof window.aliyun?.config !== 'function') {
          fail()
          return
        }
        clearTimeout(timeout)
        resolve(window.aliyun)
      }
      script.onerror = fail
      document.head.appendChild(script)
    }).catch(error => {
      sdkPromise = null
      throw error
    })
  }
  return sdkPromise
}

const PREVIEW_ERRORS = {
  401: { message: '登录已过期，请重新登录' },
  403: { message: '当前账号无权预览此文件' },
  404: { message: '文件预览参数无效' },
  46101: { message: '当前环境未启用阿里云文档预览' },
  46102: { message: '文件不存在或无权预览' },
  46103: { message: '该文件暂不支持阿里云在线预览' },
  46104: { message: '预览会话已失效，请重新打开', retry: true },
  46105: { message: '阿里云预览服务暂不可用，请稍后重新打开', retry: true },
  PermissionDenied: { message: '当前账号无权预览此文件' },
  SessionExpired: { message: '预览会话已失效，请重新打开', retry: true }
}

function readToken(data) {
  if (typeof data?.accessToken !== 'string' || !data.accessToken.trim() ||
    !Number.isFinite(data.refreshAfterMs) || data.refreshAfterMs <= 0) {
    throw new Error('WebOffice 凭证无效')
  }
  return { token: data.accessToken, timeout: data.refreshAfterMs }
}

export default {
  name: 'AliyunImmPreview',
  props: { file: { type: Object, required: true } },
  data() {
    return { loading: false, previewError: null }
  },
  computed: {
    portalToken() { return this.$store.getters['user/token'] }
  },
  watch: {
    file: { deep: true, handler: 'openPreview' },
    portalToken: 'closePreview',
    $route: 'closePreview'
  },
  mounted() {
    this.openPreview()
  },
  deactivated() {
    this.closePreview()
  },
  beforeDestroy() {
    this.destroyPreview()
  },
  methods: {
    async openPreview() {
      this.destroyPreview()
      const portalToken = getToken()
      if (!portalToken) {
        this.closePreview()
        return
      }

      // WebOffice SDK 在一个页面中只支持挂载一个实例。
      if (activePreview) activePreview.closePreview()
      activePreview = this
      const session = { portalToken, controller: new AbortController(), instance: null, refreshRequest: null }
      this.previewSession = session
      this.previewError = null
      this.loading = true
      const { sourceType, fileId } = this.file
      const file = { sourceType, fileId }

      try {
        const sdk = await loadSdk()
        if (!this.isCurrent(session)) return
        const { data } = await getImmWebOfficeToken(file, session.controller.signal)
        if (!this.isCurrent(session)) return
        const token = readToken(data)
        if (new URL(data.webofficeUrl).protocol !== 'https:') throw new Error('WebOffice 地址无效')

        const instance = sdk.config({
          mount: this.$refs.mount,
          url: data.webofficeUrl,
          refreshToken: () => this.refreshToken(session, file)
        })
        session.instance = instance
        instance.on('fileOpen', result => {
          if (!this.isCurrent(session)) return
          if (result?.success) this.loading = false
          else this.failPreview(session, result?.reason || result?.result)
        })
        instance.on('error', error => this.failPreview(session, error?.reason))
        instance.setToken(token)
      } catch (error) {
        this.failPreview(session, this.getErrorCode(error))
      }
    },

    refreshToken(session, file) {
      if (!this.isCurrent(session)) return Promise.reject(new Error('预览已关闭'))
      if (!session.refreshRequest) {
        session.refreshRequest = refreshImmWebOfficeToken(file, session.controller.signal).then(({ data }) => {
          if (!this.isCurrent(session)) throw new Error('预览已关闭')
          return readToken(data)
        }).catch(error => {
          this.failPreview(session, this.getErrorCode(error))
          throw new Error('WebOffice 凭证刷新失败')
        }).finally(() => {
          session.refreshRequest = null
        })
      }
      return session.refreshRequest
    },

    isCurrent(session) {
      return this.previewSession === session && getToken() === session.portalToken
    },
    getErrorCode(error) {
      return error.response?.data?.code ?? error.response?.status ?? error.code
    },
    failPreview(session, code) {
      if (!this.isCurrent(session)) return
      this.destroyPreview()
      this.previewError = Object.hasOwn(PREVIEW_ERRORS, code)
        ? PREVIEW_ERRORS[code]
        : { message: '文件预览失败，请重新打开', retry: true }
    },
    destroyPreview() {
      const session = this.previewSession
      this.previewSession = null
      if (activePreview === this) activePreview = null
      this.loading = false
      if (session) {
        session.controller.abort()
        try {
          session.instance?.destroy()
        } catch (_) {
          if (this.$refs.mount) this.$refs.mount.textContent = ''
        }
      }
    },
    closePreview() {
      this.destroyPreview()
      this.$emit('close')
    }
  }
}
</script>

<style scoped>
.imm-preview,
.imm-preview-mount {
  width: 100%;
  height: 100%;
}

.imm-preview-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  height: 100%;
  color: #666;
}
</style>
