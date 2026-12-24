<template>
  <component
    v-if="visible && previewComponent"
    :is="previewComponent"
    :key="useAliyunImm ? 'aliyun_imm' : 'legacy'"
    v-bind="useAliyunImm ? { useAliyunImm: true } : {}"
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
import { getToken, getUserInfo } from '@/utils/auth'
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
      previewMode: null,
      configRequestId: 0
    }
  },

  computed: {
    previewComponent() {
      if (this.previewMode === null) return null
      return this.previewMode === 'onlyoffice' ? OnlyOfficeFilePreview : YozoFilePreview
    },
    useAliyunImm() {
      if (this.previewMode !== 'aliyun_imm' || !this.file) return false
      const role = this.$store.getters['user/role'] || getUserInfo()?.role
      const { sourceType, fileId } = this.file
      return role !== 'VISITOR' && Boolean(getToken()) &&
        ['RESOURCE', 'BUSINESS_FILE'].includes(sourceType) && typeof fileId === 'string' && Boolean(fileId.trim())
    }
  },

  watch: {
    visible: {
      immediate: true,
      handler(value) {
        if (value) this.loadPreviewConfig()
        else {
          this.configRequestId += 1
          this.previewMode = null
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
      this.previewMode = null

      try {
        const res = await getFilePreviewConfig(this.configType)
        if (requestId !== this.configRequestId || !this.visible) return

        const config = Array.isArray(res && res.data) ? res.data[0] : res && res.data
        this.previewMode = String(config?.moduleValue || '').trim().toLowerCase()
      } catch (error) {
        if (requestId === this.configRequestId && this.visible) {
          // Preserve the existing preview path if config lookup is temporarily unavailable.
          this.previewMode = 'yozo'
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
