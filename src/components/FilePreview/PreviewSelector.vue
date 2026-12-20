<template>
  <component
    v-if="visible && previewComponent"
    :is="previewComponent"
    :visible="visible"
    :file="file"
    :refresh-source="refreshSource"
    :allow-download="allowDownload"
    :from-task="fromTask"
    :collect-params="collectParams"
    @close="$emit('close')"
    @collect-change="$emit('collect-change', $event)"
  />
  <div v-else-if="visible" class="file-preview-config-loading">正在获取预览配置…</div>
</template>

<script>
import { getFilePreviewConfig } from '@/api'
import YozoFilePreview from './index.vue'
import OnlyOfficeFilePreview from './onlyOffIceVersion.vue'

export default {
  name: 'FilePreviewSelector',

  props: {
    visible: { type: Boolean, default: false },
    file: { type: Object, default: null },
    refreshSource: { type: Function, default: null },
    allowDownload: { type: String, default: '2' },
    fromTask: { type: Boolean, default: false },
    collectParams: { type: Object, default: () => ({}) },
    configType: { type: String, default: 'document_online_preview_engine' }
  },

  data() {
    return {
      previewComponent: null,
      configRequestId: 0
    }
  },

  watch: {
    visible: {
      immediate: true,
      handler(value) {
        if (value) this.loadPreviewConfig()
        else {
          this.configRequestId += 1
          this.previewComponent = null
        }
      }
    },
    configType() {
      if (this.visible) this.loadPreviewConfig()
    }
  },

  methods: {
    async loadPreviewConfig() {
      const requestId = ++this.configRequestId
      this.previewComponent = null

      try {
        const res = await getFilePreviewConfig(this.configType)
        if (requestId !== this.configRequestId || !this.visible) return

        const config = Array.isArray(res && res.data) ? res.data[0] : res && res.data
        console.log('File preview config response:', config)
        const mode = String(config && config.moduleValue || '').trim().toLowerCase()
        this.previewComponent = mode == 'onlyoffice' ? OnlyOfficeFilePreview : YozoFilePreview
        console.log('File preview config loaded:', mode, this.previewComponent)
      } catch (error) {
        if (requestId === this.configRequestId && this.visible) {
          // Preserve the existing preview path if config lookup is temporarily unavailable.
          this.previewComponent = YozoFilePreview
        }
      }
    }
  }
}
</script>

<style scoped>
.file-preview-config-loading {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  color: #666;
  font-size: 14px;
}
</style>
