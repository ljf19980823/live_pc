<template>
  <div class="live-classroom-frame">
    <iframe
      v-if="currentSrc"
      ref="frame"
      :src="currentSrc"
      class="live-classroom-frame__iframe"
      frameborder="0"
      allowfullscreen
      allow="camera;microphone;autoplay;display-capture;unload;"
      allowusermedia
      @load="handleFrameLoad"
    />

    <div v-if="status === 'loading' || status === 'error'" class="live-classroom-frame__mask">
      <div v-if="status === 'loading' && microphonePrecheck" class="live-classroom-frame__precheck">
        <span class="live-classroom-frame__precheck-label">进入课堂前</span>
        <h2>麦克风检测</h2>
        <p>正在准备麦克风检测，课堂资源同步加载中…</p>
        <div class="live-classroom-frame__precheck-placeholder"><span class="live-classroom-frame__spinner" /></div>
        <el-button @click="$emit('exit')">返回课程</el-button>
      </div>
      <template v-else-if="status === 'loading'">
        <span class="live-classroom-frame__spinner" />
        <h2>{{ loadingTitle }}</h2>
        <p>{{ loadingDescription }}</p>
        <span v-if="!online" class="live-classroom-frame__offline">
          当前网络已断开，正在等待网络恢复
        </span>
      </template>

      <template v-else>
        <i class="el-icon-warning-outline live-classroom-frame__warning" />
        <h2>直播课堂暂时未加载成功</h2>
        <p>{{ errorMessage =='InBlackList' ?'您已被老师移除教室':errorMessage}}</p>
        <div class="live-classroom-frame__actions">
          <el-button icon="el-icon-back" @click="$emit('exit')">
            返回
          </el-button>
          <el-button
            type="primary"
            icon="el-icon-refresh"
            :disabled="!online"
            @click="retry"
          >
            重新加载
          </el-button>
        </div>
        <span v-if="!online" class="live-classroom-frame__offline">
          当前网络未连接，请恢复网络后重试
        </span>
      </template>
    </div>
  </div>
</template>

<script>
import { getUserInfo } from '@/utils/auth'

const ResourceLoadTimeout = 30 * 1000
const ClassroomReadyTimeout = 90 * 1000

export default {
  name: 'LiveClassroomFrame',
  props: {
    src: {
      type: String,
      required: true
    }
  },
  data() {
    return {
      currentSrc: '',
      status: 'loading',
      documentLoaded: false,
      bootstrapped: false,
      online: navigator.onLine,
      errorMessage: '当前网络可能不稳定，请检查网络后重试。',
      loadTimer: null,
      removeIframeLoadFailedListener: null
    }
  },
  computed: {
    microphonePrecheck() {
      try {
        const params = new URL(this.currentSrc || this.src).searchParams
        return params.get('precheck') === '1' && params.get('role') === '1' && !params.get('afterClassTest')
      } catch (_) {
        return false
      }
    },
    loadingTitle() {
      return this.bootstrapped ? '正在连接课堂服务…' : '正在进入直播课堂…'
    },
    loadingDescription() {
      return this.documentLoaded
        ? '课堂资源正在加载，请稍候'
        : '正在检查网络并加载课堂资源'
    }
  },
  watch: {
    src: {
      immediate: true,
      handler(value) {
        if (!value) return
        this.currentSrc = value
        this.beginLoading(ResourceLoadTimeout)
      }
    }
  },
  mounted() {
    window.addEventListener('message', this.handleMessage)
    window.addEventListener('online', this.handleOnline)
    window.addEventListener('offline', this.handleOffline)
    this.setScreenGuard(true)

    if (window.electronAPI?.onIframeLoadFailed) {
      this.removeIframeLoadFailedListener = window.electronAPI.onIframeLoadFailed(
        data => {
          if (this.status === 'ready') return
          try {
            if (new URL(data?.url).origin !== new URL(this.currentSrc).origin) return
          } catch (_) {
            return
          }
          this.fail(
            data?.description
              ? `课堂页面加载失败：${data.description}`
              : '课堂页面未能加载，请检查网络后重试。'
          )
        }
      )
    }
  },
  beforeDestroy() {
    this.setScreenSharing(false)
    this.setScreenGuard(false)
    this.clearLoadTimer()
    window.removeEventListener('message', this.handleMessage)
    window.removeEventListener('online', this.handleOnline)
    window.removeEventListener('offline', this.handleOffline)
    if (typeof this.removeIframeLoadFailedListener === 'function') {
      this.removeIframeLoadFailedListener()
    }
  },
  methods: {
    setScreenGuard(enabled) {
      if (window.electronAPI?.setScreenGuard) {
        window.electronAPI.setScreenGuard(enabled, {
          allowScreenshots: enabled,
          allowTeacherScreenShare: enabled && getUserInfo()?.role === 'TEACHER'
        })
      }
    },
    setScreenSharing(active) {
      if (window.electronAPI?.setClassroomScreenSharing) {
        // 以桌面端登录身份判断，不能由 iframe 消息自报教师身份。
        window.electronAPI.setClassroomScreenSharing(
          active === true && getUserInfo()?.role === 'TEACHER'
        )
      }
    },
    beginLoading(timeout) {
      this.setScreenSharing(false)
      this.clearLoadTimer()
      this.status = 'loading'
      this.documentLoaded = false
      this.bootstrapped = false
      this.errorMessage = '当前网络可能不稳定，请检查网络后重试。'
      this.loadTimer = window.setTimeout(() => {
        this.fail(
          this.bootstrapped
            ? '课堂服务连接超时，请检查网络后重试。'
            : '课堂资源加载超时，请检查网络后重试。'
        )
      }, timeout)
    },
    clearLoadTimer() {
      if (this.loadTimer) {
        window.clearTimeout(this.loadTimer)
        this.loadTimer = null
      }
    },
    handleFrameLoad() {
      this.documentLoaded = true
    },
    handleMessage(event) {
      const frame = this.$refs.frame
      if (!frame || event.source !== frame.contentWindow) return

      try {
        const expectedOrigin = new URL(this.currentSrc).origin
        if (event.origin !== expectedOrigin) return
      } catch (_) {
        return
      }

      const data = event.data
      if (!data || typeof data !== 'object') return

      if (data.type === 'CLASSROOM_PRECHECK_READY' && this.microphonePrecheck) {
        if (this.status === 'ready') return
        this.clearLoadTimer()
        this.bootstrapped = true
        this.status = 'precheck'
      } else if (data.type === 'CLASSROOM_ENTERING' && this.microphonePrecheck) {
        if (this.status !== 'precheck') return
        this.status = 'loading'
        this.clearLoadTimer()
        this.loadTimer = window.setTimeout(
          () => this.fail('课堂服务连接超时，请检查网络后重试。'),
          ClassroomReadyTimeout
        )
      } else if (data.type === 'CLASSROOM_BOOTSTRAP') {
        this.setScreenSharing(false)
        this.bootstrapped = true
        // The inline precheck can run before the main React application.
        // Waiting for a person to test/authorize is not a connection timeout.
        if (this.status === 'precheck') return
        this.clearLoadTimer()
        this.loadTimer = window.setTimeout(
          () => this.fail('课堂服务连接超时，请检查网络后重试。'),
          ClassroomReadyTimeout
        )
      } else if (data.type === 'CLASSROOM_SCREEN_SHARE') {
        if (typeof data.active !== 'boolean') return
        this.setScreenSharing(data.active)
      } else if (data.type === 'CLASSROOM_EXIT') {
        this.setScreenSharing(false)
        this.$emit('classroom-exit')
      } else if (data.type === 'CLASSROOM_READY') {
        this.clearLoadTimer()
        this.status = 'ready'
        this.$emit('ready', data)
      } else if (
        data.type === 'CLASSROOM_ERROR' ||
        data.type === 'CLASSROOM_FATAL'
      ) {
        this.fail(data.message || '课堂初始化失败，请检查网络后重试。')
        this.$emit('error', data)
      }
    },
    handleOnline() {
      this.online = true
    },
    handleOffline() {
      this.online = false
    },
    fail(message) {
      this.setScreenSharing(false)
      this.clearLoadTimer()
      this.status = 'error'
      this.errorMessage = message
    },
    retry() {
      if (!this.online) return
      try {
        const url = new URL(this.src)
        url.searchParams.set('_retry', Date.now().toString())
        this.currentSrc = url.toString()
      } catch (_) {
        const separator = this.src.includes('?') ? '&' : '?'
        this.currentSrc = `${this.src}${separator}_retry=${Date.now()}`
      }
      this.beginLoading(ResourceLoadTimeout)
    }
  }
}
</script>

<style lang="scss" scoped>
.live-classroom-frame {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 360px;
  overflow: hidden;
  background: #1E1E1E;
}

.live-classroom-frame__iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: #1E1E1E;
}

.live-classroom-frame__mask {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 32px;
  color: #F4F5F7;
  background: #1E1E1E;
  text-align: center;

  h2 {
    margin: 18px 0 0;
    color: #FFF;
    font-size: 22px;
    line-height: 1.4;
  }

  p {
    max-width: 520px;
    margin: 12px 0 26px;
    color: #B8BCC5;
    font-size: 14px;
    line-height: 1.7;
  }
}

.live-classroom-frame__spinner {
  width: 34px;
  height: 34px;
  border: 3px solid rgba(255, 255, 255, 0.18);
  border-top-color: #1677FF;
  border-radius: 50%;
  animation: classroom-frame-spin 0.8s linear infinite;
}

.live-classroom-frame__precheck {
  width: 460px;
  max-width: 100%;
  padding: 30px;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 18px;
  background: #292c33;
  text-align: left;

  h2 { margin-top: 13px; }
  p { margin-bottom: 20px; }
}
.live-classroom-frame__precheck-label { color: #a1b1c9; font-size: 12px; }
.live-classroom-frame__precheck-placeholder {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 140px;
  margin-bottom: 24px;
  border-radius: 12px;
  background: #22252c;
}

.live-classroom-frame__warning {
  color: #FFB020;
  font-size: 44px;
}

.live-classroom-frame__actions {
  display: flex;
  gap: 12px;
}

.live-classroom-frame__offline {
  margin-top: 18px;
  color: #FF7875;
  font-size: 13px;
}

@keyframes classroom-frame-spin {
  to { transform: rotate(360deg); }
}
</style>
