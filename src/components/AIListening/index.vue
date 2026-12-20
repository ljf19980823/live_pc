<template>
  <div class="al-container">
      <!-- ===== 顶部标题栏 ===== -->
      <div class="al-topbar">
        <div class="al-topbar-left">
          <button class="al-back-btn" @click="handleClose" title="返回">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
          <span class="al-breadcrumb-parent">{{ isCoursewareOnly ? '课堂课件' : '课堂笔记' }}</span>
          <span class="al-breadcrumb-sep">/</span>
          <span class="al-breadcrumb-current">{{ meetingTitle || '未命名笔记' }}</span>
        </div>
        <!-- <div class="al-topbar-right">
          <button class="al-tb-btn al-tb-btn--outline">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
              <circle cx="12" cy="8" r="4"/>
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
            </svg>
            AI问答
          </button>
          <button class="al-tb-btn">编辑</button>
          <button class="al-tb-btn">翻译</button>
          <button class="al-tb-btn al-tb-btn--primary" @click="handleShare">分享</button>
          <button class="al-tb-btn al-tb-btn--icon" title="更多操作">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
            </svg>
          </button>
        </div> -->
      </div>

      <div v-if="isCoursewareOnly" class="al-courseware-only">
        <div class="al-courseware-panel">
          <ClassroomCourseware :active="true" :live-id="$route.query.liveId || ''" />
        </div>
      </div>

      <!-- ===== 主体（左右分栏） ===== -->
      <div v-else class="al-body">
      <!-- ===== 左侧：视频 + 内容 ===== -->
      <div class="al-left">
        <!-- 视频播放器 -->
        <div class="al-player-wrap">
          <ListenVideoPlayer
            v-if="videoUrl || teacherVideoUrl"
            ref="videoPlayer"
            :inline="true"
            :main-source="videoUrl"
            :teacher-source="teacherVideoUrl"
            :live-id="$route.query.liveId || ''"
            :playback-files="playbackFiles"
            :refresh-context="playbackContext"
            :title="meetingTitle"
            :subtitles="transcriptList"
            :subtitle-text="activeSubtitleText"
            :show-subtitle-control="true"
            @timeupdate="onVideoTimeUpdate"
            @play="handleReplayPlayHeartbeat"
            @pause="handleReplayPauseHeartbeat"
            @ended="stopReplayHeartbeat"
          />
          <div v-else class="al-no-video">
            <span>暂无视频</span>
          </div>
        </div>

        <!-- 标签页 -->
        <div class="al-tabs-bar">
          <div
            class="al-tab"
            :class="{ active: activeTab === 'transcript' }"
            @click="activeTab = 'transcript'"
          >转写</div>
          <div
            class="al-tab"
            :class="{ active: activeTab === 'summary' }"
            @click="activeTab = 'summary'"
          >AI纪要</div>
          <div
            class="al-tab"
            :class="{ active: activeTab === 'courseware' }"
            @click="activeTab = 'courseware'"
          >课件</div>
        </div>

        <!-- 内容区 -->
        <div class="al-content-area" ref="transcriptArea" @scroll="onTranscriptScroll">
          <ClassroomCourseware
            v-show="activeTab === 'courseware'"
            :active="activeTab === 'courseware'"
            :history-lesson-id="historyLessonId"
            :live-id="$route.query.liveId || ''"
          />
          <!-- 图文纪要按钮 -->
          <!-- <div class="al-pictxt-row">
            <button class="al-pictxt-btn" @click="handlePicTxt">
              图文纪要
              <span class="al-new-badge">NEW</span>
            </button>
          </div> -->

          <!-- ===== 转写内容 ===== -->
          <div v-if="activeTab === 'transcript'" class="al-transcript-list">
            <div class="al-transcript-actions" v-if="transcriptList.length > 0">
              <button class="al-transcript-expand-btn" @click="transcriptFullscreen = true" title="放大查看转写">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="15 3 21 3 21 9"/>
                  <polyline points="9 21 3 21 3 15"/>
                  <line x1="21" y1="3" x2="14" y2="10"/>
                  <line x1="3" y1="21" x2="10" y2="14"/>
                </svg>
                放大查看
              </button>
            </div>
            <div v-if="transcriptLoading" class="al-loading-placeholder">
              <div class="al-skeleton" v-for="i in 3" :key="i"></div>
            </div>
            <div
              v-else
              v-for="(item, index) in transcriptList"
              :key="item.paragraphId || index"
              class="al-tran-entry"
              :class="{ 'al-tran-entry--active': activeParagraphIndex === index }"
              :ref="'tran_' + index"
              @click="seekToTranscript(item)"
            >
              <div class="al-tran-meta">
                <img v-if="item.avatarUrl" :src="item.avatarUrl" class="al-speaker-avatar" />
                <span v-else class="al-speaker-badge" :class="'speaker-color-' + item.speakerColorIndex">
                  {{ item.speakerName.slice(-1) }}
                </span>
                <span class="al-speaker-name">{{ item.speakerName }}</span>
                <span class="al-tran-sep">·</span>
                <span class="al-tran-ts">{{ item.displayTime }}</span>
              </div>
              <p class="al-tran-text">{{ item.text }}</p>
            </div>
          </div>

          <transition name="al-fs-fade">
            <div v-if="transcriptFullscreen" class="al-summary-fs-mask" @click.self="transcriptFullscreen = false">
              <div class="al-transcript-fs-box">
                <button class="al-summary-fs-close" @click="transcriptFullscreen = false" title="关闭">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
                <div class="al-transcript-fs-header">
                  <div class="al-transcript-fs-title">转写内容</div>
                  <div class="al-transcript-fs-subtitle">展示更大范围的转写段落，便于快速浏览。</div>
                </div>
                <div class="al-transcript-fs-list">
                  <div
                    v-for="(item, index) in transcriptList"
                    :key="'fs-' + (item.paragraphId || index)"
                    class="al-tran-entry al-tran-entry--fs"
                    :class="{ 'al-tran-entry--active': activeParagraphIndex === index }"
                  >
                    <div class="al-tran-meta">
                      <img v-if="item.avatarUrl" :src="item.avatarUrl" class="al-speaker-avatar" />
                      <span v-else class="al-speaker-badge" :class="'speaker-color-' + item.speakerColorIndex">
                        {{ item.speakerName.slice(-1) }}
                      </span>
                      <span class="al-speaker-name">{{ item.speakerName }}</span>
                      <span class="al-tran-sep">·</span>
                      <span class="al-tran-ts">{{ item.displayTime }}</span>
                    </div>
                    <p class="al-tran-text">{{ item.text }}</p>
                  </div>
                </div>
              </div>
            </div>
          </transition>

          <!-- ===== AI纪要内容 ===== -->
          <div v-if="activeTab === 'summary'" class="al-summary-area">
            <div v-if="summaryLoading" class="al-loading-placeholder">
              <div class="al-skeleton" v-for="i in 4" :key="i" style="margin-bottom:10px;"></div>
            </div>
            <div v-else-if="summaryHtmlUrl" class="al-summary-iframe-wrap">
              <div class="al-summary-actions">
                <button class="al-summary-download-btn" @click="handleDownloadSummary">下载纪要</button>
                <button class="al-summary-fullscreen-btn" @click="openSummaryFullscreen" title="全屏查看">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/>
                    <line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>
                  </svg>
                  放大查看
                </button>
              </div>
              <iframe
                :src="summaryHtmlUrl"
                class="al-summary-iframe"
                frameborder="0"
                allowfullscreen
              ></iframe>
            </div>
             <div v-else class="al-summary-empty">
              <span>暂无AI纪要</span>
            </div>
            <!-- 全屏遮罩（支持缩放，纪要正文由 iframe 自身滚动） -->
            <transition name="al-fs-fade">
              <div v-if="summaryFullscreen" class="al-summary-fs-mask" @click.self="closeSummaryFullscreen">
                <div class="al-summary-fs-box">
                  <div class="al-summary-fs-toolbar">
                    <div class="al-summary-fs-zoom-btns">
                      <button type="button" class="al-summary-fs-zoom-btn" title="缩小" @click="setSummaryFsZoom(summaryFsZoom - 0.25)">−</button>
                      <button type="button" class="al-summary-fs-zoom-label" title="重置缩放" @click="setSummaryFsZoom(1)">
                        {{ summaryFsZoomPercent }}%
                      </button>
                      <button type="button" class="al-summary-fs-zoom-btn" title="放大" @click="setSummaryFsZoom(summaryFsZoom + 0.25)">+</button>
                    </div>
                    <button class="al-summary-fs-close" @click="closeSummaryFullscreen" title="关闭">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                      </svg>
                    </button>
                  </div>
                  <div
                    ref="summaryFsViewport"
                    class="al-summary-fs-viewport"
                  >
                    <div
                      class="al-summary-fs-scaler"
                      :style="summaryFsScalerStyle"
                    >
                      <!-- 保留 iframe 的原生滚动，跨域纪要也能查看完整正文。 -->
                      <iframe
                        ref="summaryFsIframe"
                        :src="summaryHtmlUrl"
                        class="al-summary-fs-iframe"
                        :style="summaryFsIframeStyle"
                        frameborder="0"
                        allowfullscreen
                        @load="onSummaryFsIframeLoad"
                      ></iframe>
                    </div>
                  </div>
                </div>
              </div>
            </transition>
           
          </div>
        </div>
      </div>

      <!-- ===== 右侧：AI问答 ===== -->
      <div class="al-right">
        <!-- Header -->
        <div class="al-chat-hd">
          <span class="al-chat-title">AI问答</span>
          <div class="al-chat-hd-btns">
            <!-- 新建对话入口暂时隐藏
            <button
              v-if="currentStatus=='Success' && currentStatus2=='Success'"
              type="button"
              class="al-hd-btn"
              title="新建对话"
              aria-label="新建对话"
              :disabled="aiLoading || qaSessionCreating"
              @click="newChatSession()"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20 11.5a8.5 8.5 0 1 0-4.4 7.45L21 20l-1.05-5.4A8.5 8.5 0 0 0 20 11.5Z"/>
                <path d="M11.5 7.5v8M7.5 11.5h8"/>
              </svg>
            </button>
            -->
            <!-- 菜单按钮 -->
            <button v-if="currentStatus=='Success' && currentStatus2=='Success'" class="al-hd-btn" title="会话列表" @click="toggleQaSessionList">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                <line x1="3" y1="6" x2="21" y2="6"/>
                <line x1="3" y1="12" x2="21" y2="12"/>
                <line x1="3" y1="18" x2="21" y2="18"/>
              </svg>
            </button>
            <!-- 关闭按钮 -->
            <button class="al-hd-btn al-hd-close-btn" @click="handleClose" title="关闭">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>

        <!-- Chat Body -->
        <div class="al-chat-body" ref="chatBodyEl" v-if="currentStatus=='Success' && currentStatus2=='Success'">
          <transition name="al-session-slide">
            <div v-if="showQaSessionList" class="al-session-panel">
              <div class="al-session-panel-hd">
                <span>全部会话</span>
                <button class="al-session-refresh" title="刷新" @click="fetchQaSessions">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="23 4 23 10 17 10"/>
                    <polyline points="1 20 1 14 7 14"/>
                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10"/>
                    <path d="M20.49 15a9 9 0 0 1-14.85 3.36L1 14"/>
                  </svg>
                </button>
              </div>
              <div v-if="qaSessionLoading" class="al-session-empty">加载中...</div>
              <div v-else-if="qaSessionList.length === 0" class="al-session-empty">暂无会话</div>
              <div v-else class="al-session-list">
                <div
                  v-for="session in qaSessionList"
                  :key="session.session_id"
                  class="al-session-item"
                  :class="{ active: currentQaSessionId === session.session_id }"
                  @click="selectQaSession(session)"
                >
                  <div class="al-session-main">
                    <div class="al-session-title">{{ session.title || '未命名会话' }}</div>
                    <div class="al-session-meta">
                      <span>{{ formatQaSessionTime(session.updated_at || session.created_at) }}</span>
                      <span>{{ session.message_count || 0 }}条消息</span>
                    </div>
                  </div>
                  <button
                    class="al-session-delete"
                    title="删除会话"
                    :disabled="deletingQaSessionId === session.session_id"
                    @click.stop="deleteQaSession(session)"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                      <path d="M10 11v6"/>
                      <path d="M14 11v6"/>
                      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </transition>
          <!-- ===== 欢迎态（无对话） ===== -->
          <div v-if="chatMessages.length === 0 && !aiLoading" class="al-welcome-area">
            <div class="al-welcome-greeting">
              <span class="al-welcome-emoji">👋</span>
              <span class="al-welcome-text">Hi，我可以帮你干什么？</span>
            </div>
            <p class="al-scope-hint"><span class="al-scope-label">问答范围：</span>{{ meetingTitle || '未命名笔记' }}</p>
            <div class="al-quick-questions">
              <template v-if="quickQuestionsLoading">
                <span class="al-quick-skeleton" v-for="i in 2" :key="'quick-loading-' + i"></span>
              </template>
              <template v-else>
                <button
                  v-for="q in quickQuestions"
                  :key="q"
                  class="al-quick-btn"
                  @click="sendChat(q)"
                >{{ q }}</button>
              </template>
            </div>
          </div>

          <!-- ===== 对话消息列表 ===== -->
          <div v-if="chatMessages.length > 0" class="al-msg-list">
            <div
              v-for="(msg, idx) in chatMessages"
              :key="idx"
              class="al-msg-item"
              :class="'msg-' + msg.role"
            >
              <!-- 用户消息 -->
              <div v-if="msg.role === 'user'" class="al-msg-user-wrap">
                <div class="al-bubble-user al-markdown-body rich-text-content" v-html="renderMarkdown(msg.content)"></div>
              </div>

              <!-- AI消息 -->
              <div v-else class="al-msg-ai-wrap">
                <div v-if="msg.thinking" class="al-thinking-label">已思考{{ msg.thinkSec }}秒</div>
                <div class="al-bubble-ai">
                  <span v-if="msg.streaming" class="al-markdown-body rich-text-content" v-html="renderMarkdown(msg.content)"></span>
                  <span v-else class="al-markdown-body rich-text-content" v-html="renderMarkdown(msg.content)"></span>
                </div>
                <div v-if="!msg.streaming" class="al-msg-ops">
                  <!-- <button class="al-op-btn" @click="shareMsg(msg.content)">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
                      <polyline points="16 6 12 2 8 6"/>
                      <line x1="12" y1="2" x2="12" y2="15"/>
                    </svg>
                    分享
                  </button> -->
                  <!-- <span class="al-op-divider">|</span> -->
                  <button class="al-op-btn" @click="copyMsg(msg.content)">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                      <rect x="9" y="9" width="13" height="13" rx="2"/>
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <!-- AI 加载中 -->
            <div v-if="aiLoading" class="al-ai-loading">
              <div class="al-dot-loader">
                <span></span><span></span><span></span>
              </div>
            </div>

            <!-- 继续提问建议 -->
            <div v-if="followUpList.length > 0 && !aiLoading" class="al-followup-area">
              <div class="al-followup-title">继续提问</div>
              <button
                v-for="q in followUpList"
                :key="q"
                class="al-quick-btn2"
                @click="sendChat(q)"
              >{{ q }}</button>
            </div>
          </div>
        </div>

        <div class="al-chat-body" ref="chatBodyEl"  v-if="currentStatus=='Error' || currentStatus2=='Error'">
           <empty-state description="笔记正在生成中，请耐心等待。" />
        </div>

        <!-- Chat Footer -->
        <div class="al-chat-ft" v-if="currentStatus=='Success' && currentStatus2=='Success'">
          <div class="al-input-box">
            <textarea
              ref="chatInput"
              v-model="inputText"
              class="al-textarea"
              placeholder="有问题尽管问我..."
              aria-label="输入问题"
              rows="1"
              @keydown.enter.exact.prevent="sendChat(inputText)"
              @input="autoResizeTextarea"
            ></textarea>
          </div>
          <div class="al-ft-toolbar">
            <button
              type="button"
              class="al-ft-btn al-ft-attach"
              title="附件"
              aria-label="附件"
            >
              <img src="@/assets/icons/ai-listening/add.svg" width="29" height="29" alt="" />
            </button>
            <span class="al-ft-divider" aria-hidden="true"></span>
            <button
              type="button"
              class="al-ft-btn al-deep-think-btn"
              :class="{ active: deepThinkMode }"
              :aria-pressed="deepThinkMode ? 'true' : 'false'"
              aria-label="深度思考"
              @click="deepThinkMode = !deepThinkMode"
              title="深度思考"
            >
              <img
                :src="deepThinkMode ? require('@/assets/icons/ai-listening/deep-active.png') : require('@/assets/icons/ai-listening/deep.png')"
                width="80"
                height="24"
                alt=""
              />
            </button>
            <div class="al-ft-spacer"></div>
            <button
              type="button"
              class="al-send-btn"
              :class="{ enabled: inputText.trim() && !aiLoading && !qaSessionCreating }"
              :disabled="!inputText.trim() || aiLoading || qaSessionCreating"
              @click="sendChat(inputText)"
              title="发送"
              aria-label="发送"
            >
              <img src="@/assets/icons/ai-listening/send.svg" width="24" height="24" alt="" />
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>
</template>

<script>
import { Message } from 'element-ui'
import ListenVideoPlayer from '@/components/ListenVideoPlayer/index.vue'
import { del, download, get, post } from '@/utils/request'
import { getToken, getUserInfo } from '@/utils/auth'
import { batchLiveStatisticsLog } from '@/api'
import MarkdownIt from 'markdown-it'
import texmath from 'markdown-it-texmath'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import EmptyState from '@/components/EmptyState/index.vue'
import ClassroomCourseware from '@/components/ClassroomCourseware/index.vue'
import { refreshClassroomVideos } from '@/utils/classroomVideoPlayback'
/**
 * AIListening — AI 听记组件
 * 包含：视频播放器、转写/AI纪要/课件标签页、右侧 AI 问答对话面板
 */

const markdownRenderer = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true
}).use(texmath, {
  engine: katex,
  delimiters: 'dollars',
  katexOptions: {
    throwOnError: false
  }
})

const REPLAY_HEARTBEAT_INTERVAL = 30000

function sanitizeFileName(name) {
  return String(name || 'AI纪要')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim() || 'AI纪要'
}

export default {
  name: 'AIListening',
  components: { ListenVideoPlayer,EmptyState, ClassroomCourseware },
  data() {
    return {
      pageDisposed: false,
      // ===== 转写同步状态 =====
      currentTime: 0,
      playbackFiles: [],
      playbackLoadError: false,
      playbackLoadVersion: 0,
      activeParagraphIndex: -1,
      userScrolling: false,

      // ===== 内容标签 =====
      activeTab: 'transcript',

      // ===== 转写数据 =====
      transcriptLoading: false,
      transcriptList: [],

      // ===== AI纪要数据 =====
      summaryLoading: false,
      summaryHtmlUrl: '',
      summaryFullscreen: false,
      summaryFsZoom: 1,

      transcriptFullscreen: false,

      // ===== AI问答 =====
      chatMessages: [],
      inputText: '',
      aiLoading: false,
      qaSessionLoading: false,
      qaSessionCreating: false,
      qaSessionList: [],
      currentQaSessionId: '',
      showQaSessionList: false,
      deletingQaSessionId: '',
      currentStreamController: null,
      typingTimer: null,
      heartbeatTimer: null,
      logSessionActive: false,
      replayPlaybackStatus: '',
      replayHistoryLessonId: '',
      typingQueue: [],
      deepThinkMode: false,
      followUpList: [],
      quickQuestionsLoading: false,

      // 快捷问题（欢迎状态）
      quickQuestions: [
      
      ],
      currentStatus:'Error',
      currentStatus2:'Error',
    }
  },
  computed: {
    isCoursewareOnly() {
      return this.$route.query.mode === 'courseware'
    },
    videoUrl() {
      const mainFile = this.playbackFiles.find(file => String(file.videoType) === '1')
      return (mainFile && mainFile.filePath) || this.$route.query.videoUrl || ''
    },
    teacherVideoUrl() {
      const teacherFile = this.playbackFiles.find(file => String(file.videoType) === '2')
      return (teacherFile && teacherFile.filePath) || this.$route.query.teacherVideoUrl || ''
    },
    playbackContext() {
      try {
        const value = this.$route.query.playbackContext
        return value ? JSON.parse(value) : null
      } catch (e) {
        return null
      }
    },
    meetingId() {
      return this.$route.query.meetingId || ''
    },
    meetingTitle() {
      return this.$route.query.meetingTitle || (this.isCoursewareOnly ? '未命名课堂' : '未命名笔记')
    },
    scopeText() {
      return this.$route.query.scopeText || ''
    },
    liveLessonId() {
      return this.$route.query.liveLessonId || ''
    },
    historyLessonId() {
      return this.$route.query.historyLessonId || ''
    },
    /** 当前播放进度对应的转写文案，直接驱动播放器字幕 */
    activeSubtitleText() {
      if (this.activeParagraphIndex < 0) return ''
      const item = this.transcriptList[this.activeParagraphIndex]
      return (item && item.text) || ''
    },
    teacherId() {
      const userInfo = getUserInfo() || {}
      return this.$route.query.teacherId || userInfo.userId || userInfo.id || ''
    },
    summaryFsZoomPercent() {
      return Math.round(this.summaryFsZoom * 100)
    },
    summaryFsScalerStyle() {
      const z = this.summaryFsZoom
      return {
        width: `${z * 100}%`,
        height: `${z * 100}%`
      }
    },
    summaryFsIframeStyle() {
      const z = this.summaryFsZoom
      return {
        width: `${100 / z}%`,
        height: `${100 / z}%`,
        transform: `scale(${z})`,
        transformOrigin: 'top left'
      }
    }
  },
  mounted() {
    if (this.isCoursewareOnly) return
    this.loadPlaybackFiles()
    this.startReplayLogSession()
    this.loadData()
  },
  methods: {
    async loadPlaybackFiles() {
      const version = ++this.playbackLoadVersion
      if (this.isCoursewareOnly || this.pageDisposed) return
      const context = this.playbackContext
      const mainVideoId = this.$route.query.videoId
      const teacherVideoId = this.$route.query.teacherVideoId
      if (!context || !mainVideoId) return
      try {
        const videoIds = teacherVideoId ? [mainVideoId, teacherVideoId] : [mainVideoId]
        const refreshedFiles = await refreshClassroomVideos(context, videoIds)
        if (version !== this.playbackLoadVersion) return
        const mainFile = refreshedFiles.find(file => String(file.videoId) === String(mainVideoId))
        if (!mainFile) throw new Error('视频已不在当前结果中，请重新进入页面')
        const files = [mainFile]
        if (teacherVideoId) {
          const teacherFile = refreshedFiles.find(file => String(file.videoId) === String(teacherVideoId))
          if (teacherFile) {
            files.push(teacherFile)
          } else {
            console.warn('[Playback refresh failed]', { videoId: teacherVideoId, time: Date.now() })
          }
        }
        this.playbackFiles = files
        this.playbackLoadError = false
      } catch (error) {
        if (version !== this.playbackLoadVersion) return
        this.playbackLoadError = true
        this.$message.error('获取回放地址失败，请重新进入页面')
      }
    },
    // ===== 历史课堂回放埋点 =====
    getReplayRole(role) {
      const roleMap = {
        STUDENT: '1',
        TEACHER: '2',
        VISITOR: '3'
      }
      return roleMap[role] || '3'
    },

    buildReplayLog(eventType, liveState) {
      const userInfo = getUserInfo() || {}
      const historyLessonId = this.replayHistoryLessonId || this.liveLessonId
      const log = {
        role: this.getReplayRole(userInfo.role),
        eventType,
        mediaType: 'REPLAY',
        historyLessonId: String(historyLessonId || ''),
        userId: String(userInfo.userId || userInfo.id || ''),
        userName: userInfo.userName || '',
        realName: userInfo.realName || '',
        institutionId: String(userInfo.institutionId || ''),
        campusId: String(userInfo.campusId || ''),
        ts: Date.now(),
        liveState: liveState !== undefined ? liveState : 0,
        isMic: false
      }
      return log
    },

    async sendReplayLog(eventType, liveState) {
      const log = this.buildReplayLog(eventType, liveState)
      const payload = { logs: [log] }
      console.log('[AIListening ReplayLog]', eventType, payload)
      try {
        await batchLiveStatisticsLog(payload)
      } catch (e) {
        console.error('[AIListening ReplayLog] 上报失败:', e)
      }
    },

    startReplayLogSession() {
      if (this.isCoursewareOnly || this.pageDisposed || this.logSessionActive) return
      this.replayHistoryLessonId = this.historyLessonId || this.liveLessonId
      this.logSessionActive = true
      this.sendReplayLog('ENTER')
    },

    startReplayHeartbeat(liveState) {
      if (!this.logSessionActive) return
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = setInterval(() => {
        this.sendReplayLog('HEARTBEAT', liveState)
      }, REPLAY_HEARTBEAT_INTERVAL)
    },

    handleReplayPlayHeartbeat() {
      if (this.replayPlaybackStatus === 'playing') return
      this.replayPlaybackStatus = 'playing'
      this.sendReplayLog('HEARTBEAT', 2)
      this.startReplayHeartbeat(0)
    },

    handleReplayPauseHeartbeat() {
      if (this.replayPlaybackStatus === 'paused') return
      this.replayPlaybackStatus = 'paused'
      this.sendReplayLog('HEARTBEAT', 0)
      this.startReplayHeartbeat(2)
    },

    stopReplayHeartbeat() {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
      this.replayPlaybackStatus = ''
    },

    stopReplayLogSession() {
      this.stopReplayHeartbeat()
      if (!this.logSessionActive) return
      this.logSessionActive = false
      this.sendReplayLog('LEAVE')
    },

    // ===== 初始化加载 =====
    loadData() {
      if (this.isCoursewareOnly || this.pageDisposed) return
      this.fetchTranscript()
      this.fetchSummary()
      this.fetchQaSessions()
    },

    getQaRequestConfig() {
      return {
        // baseURL: 'https://test.live.fjlsjy123.com/aiQa',
        baseURL: 'https://test.live.fjlsjy123.com/aiQa',
        rawResponse: true,
        headers: {
          'X-User-Id': this.teacherId
        }
      }
    },

    getQaBaseUrl() {
      // return 'https://test.live.fjlsjy123.com/aiQa'
      return 'https://test.live.fjlsjy123.com/aiQa'
    },

    getQaHeaders() {
      const headers = {
        'Content-Type': 'application/json;charset=utf-8',
        'X-User-Id': this.teacherId
      }
      const token = getToken()
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
      return headers
    },

    getResponseData(res) {
      return res && Object.prototype.hasOwnProperty.call(res, 'data') ? res.data : res
    },

    async fetchQaSessions() {
      if (this.isCoursewareOnly || this.pageDisposed) return
      if (!this.liveLessonId || !this.teacherId) {
        console.warn('AI问答会话列表缺少参数', {
          lesson_id: this.liveLessonId,
          teacherId: this.teacherId
        })
        return
      }
      this.qaSessionLoading = true
      try {
        const res = await get('/qa/sessions', {
          lesson_id: this.liveLessonId
        }, this.getQaRequestConfig())
        if (this.pageDisposed) return
        const data = this.getResponseData(res)
        const list = Array.isArray(data) ? data : (data && Array.isArray(data.sessions) ? data.sessions : [])
        this.qaSessionList = list
        if (list.length === 0) {
          this.currentQaSessionId = ''
          console.log('AI问答暂无历史会话')
          return
        }

        const currentSession = list.find(item => {
          const itemSessionId = item.session_id || item.sessionId || item.id || ''
          return itemSessionId === this.currentQaSessionId
        })
        const targetSession = currentSession || list[0] || {}
        const sessionId = targetSession.session_id || targetSession.sessionId || targetSession.id || ''
        const shouldLoadDetail = sessionId && sessionId !== this.currentQaSessionId
        this.currentQaSessionId = sessionId
        if (shouldLoadDetail) {
          await this.fetchQaSessionDetail(sessionId)
        }
      } catch (e) {
        console.error('AI问答会话列表加载失败', e)
      } finally {
        this.qaSessionLoading = false
      }
    },

    async fetchQaSessionDetail(sessionId) {
      if (this.isCoursewareOnly || this.pageDisposed || !sessionId || !this.teacherId) return
      try {
        const res = await get(`/qa/sessions/${sessionId}`, {}, this.getQaRequestConfig())
        if (this.pageDisposed) return
        const data = this.getResponseData(res)
        console.log('AI问答会话详情', data)
        this.chatMessages = this.normalizeQaMessages(data && data.messages)
        this.followUpList = []
        this.$nextTick(() => this.scrollChatToBottom())
      } catch (e) {
        console.error('AI问答会话详情加载失败', e)
      }
    },

    normalizeQaMessages(messages) {
      if (!Array.isArray(messages)) return []
      return messages.map(item => ({
        role: item.role === 'assistant' ? 'assistant' : 'user',
        content: item.content || '',
        sources: item.sources || [],
        timestamp: item.timestamp || '',
        thinking: false,
        thinkSec: 0,
        streaming: false
      }))
    },

    renderMarkdown(content) {
      return markdownRenderer.render(content || '')
    },

    toggleQaSessionList() {
      this.showQaSessionList = !this.showQaSessionList
      if (this.showQaSessionList) {
        this.fetchQaSessions()
      }
    },

    async selectQaSession(session) {
      const sessionId = session && (session.session_id || session.sessionId || session.id)
      if (!sessionId) return
      this.currentQaSessionId = sessionId
      this.showQaSessionList = false
      await this.fetchQaSessionDetail(sessionId)
    },

    async deleteQaSession(session) {
      const sessionId = session && session.session_id
      if (!sessionId || this.deletingQaSessionId) return
      this.deletingQaSessionId = sessionId
      try {
        const deletedIndex = this.qaSessionList.findIndex(item => item.session_id === sessionId)
        await del(`/qa/sessions/${sessionId}`, {}, this.getQaRequestConfig())
        this.qaSessionList = this.qaSessionList.filter(item => item.session_id !== sessionId)
        if (this.currentQaSessionId === sessionId) {
          this.chatMessages = []
          this.followUpList = []
          const nextSession = this.qaSessionList[deletedIndex] || this.qaSessionList[deletedIndex - 1] || null
          const nextSessionId = nextSession && (nextSession.session_id || nextSession.sessionId || nextSession.id)
          this.currentQaSessionId = nextSessionId || ''
          if (nextSessionId) {
            await this.fetchQaSessionDetail(nextSessionId)
          }
        }
        this.$message && this.$message.success('会话已删除')
      } catch (e) {
        console.error('AI问答删除会话失败', e)
      } finally {
        this.deletingQaSessionId = ''
      }
    },

    formatQaSessionTime(value) {
      if (!value) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      const pad = num => String(num).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    },

    async fetchTranscript() {
      if (this.isCoursewareOnly || this.pageDisposed) return
        console.log(this.meetingId,'输出看下')
      if (!this.meetingId) return
      this.transcriptLoading = true
      const speakerColorMap = new Map()
      const allParagraphs = []
      let nextToken = null
      let hasNext = true
      try {
        while (hasNext) {
          const params = { maxResults: 50, direction: 0 }
          if (nextToken) params.nextToken = nextToken
          const res = await get(`/dingTalk/flashMinutes/${this.meetingId}/textInfos`, params, { skipErrorMessage: true })
          if (this.pageDisposed) return
          const data = (res && res.data) || {}
          const list = data.paragraphList || []
          list.forEach(item => {
            const speakerName = (item.speakerDisplay && item.speakerDisplay.nickName) || item.nickName || '发言人'
            // 优先使用子发言人ID → unionId → 显示名，确保不同发言人分到不同颜色
            const speakerKey = item.nickName 
            if (!speakerColorMap.has(speakerKey)) {
              speakerColorMap.set(speakerKey, (speakerColorMap.size % 10) + 1)
            }
            console.log('[转写发言人]', speakerKey, '→ color', speakerColorMap.get(speakerKey), item)
            allParagraphs.push({
              paragraphId: item.paragraphId || '',
              speakerName,
              avatarUrl: (item.speakerDisplay && item.speakerDisplay.avatarUrl) || '',
              unionId: item.unionId || '',
              startTime: item.startTime || 0,
              endTime: item.endTime || 0,
              startSeconds: (item.startTime || 0) / 1000,
              displayTime: this.formatMs(item.startTime || 0),
              text: item.paragraph || '',
              speakerColorIndex: speakerColorMap.get(speakerKey) || 1
            })
          })
          hasNext = !!data.hasNext
          nextToken = data.nextToken || null
           this.currentStatus = 'Success'
        }
        this.transcriptList = allParagraphs
      } catch (e) {
        if (this.pageDisposed) return
        this.currentStatus = 'Error'
       Message({
          message: '笔记正在生成中，请耐心等待。',
          type: 'warning',
          duration: 3000
        })
      } finally {
        this.transcriptLoading = false
      }
    },

    async fetchSummary() {
      if (this.isCoursewareOnly || this.pageDisposed) return
      this.summaryLoading = true
      this.summaryHtmlUrl = ''
      try {
        const params = {}
        if (this.liveLessonId) params.liveLessonId = this.liveLessonId
        if (this.teacherId) params.teacherId = this.teacherId
        const res = await get('/dingTalk/notes/html/path', params, { skipErrorMessage: true })
        if (this.pageDisposed) return
        if (res && res.code === 200 && res.data) {
          this.summaryHtmlUrl = res.data
           this.currentStatus2 = 'Success'
          this.fetchQaSuggestions('', 'quickQuestions')
        }
      } catch (e) {
        if (this.pageDisposed) return
         this.currentStatus2 = 'Error'
          Message({
          message: '笔记正在生成中，请耐心等待。',
          type: 'warning',
          duration: 3000
        })
      } finally {
        this.summaryLoading = false
      }
    },

    async handleDownloadSummary() {
      const title = this.meetingTitle || 'AI纪要'
      try {
        await download('/dingTalk/download/notes/pdf', {
          liveLessonId: this.liveLessonId,
          teacherId: this.teacherId
        }, `${sanitizeFileName(title)}.pdf`)
        // Message.success('纪要PDF已下载')
      } catch (err) {
        Message.error(err.message || 'PDF下载失败')
      }
    },

    openSummaryFullscreen() {
      this.summaryFsZoom = 1
      this.summaryFullscreen = true
      this.$nextTick(() => {
        this.bindSummaryFsZoomEvents()
      })
    },

    closeSummaryFullscreen() {
      this.unbindSummaryFsZoomEvents()
      this.summaryFullscreen = false
      this.summaryFsZoom = 1
    },

    bindSummaryFsZoomEvents() {
      // 监听外层视口的缩放快捷操作；iframe 内保留原生滚动
      window.addEventListener('wheel', this.onSummaryFsWheelCapture, { passive: false, capture: true })
      window.addEventListener('keydown', this.onSummaryFsKeydown)
    },

    unbindSummaryFsZoomEvents() {
      window.removeEventListener('wheel', this.onSummaryFsWheelCapture, { capture: true })
      window.removeEventListener('keydown', this.onSummaryFsKeydown)
    },

    onSummaryFsWheelCapture(e) {
      if (!this.summaryFullscreen) return
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const step = e.deltaY > 0 ? -0.1 : 0.1
      this.setSummaryFsZoom(this.summaryFsZoom + step)
    },

    onSummaryFsKeydown(e) {
      if (!this.summaryFullscreen) return
      if (e.key === 'Escape') {
        this.closeSummaryFullscreen()
        return
      }
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        this.setSummaryFsZoom(this.summaryFsZoom + 0.25)
      } else if (e.key === '-') {
        e.preventDefault()
        this.setSummaryFsZoom(this.summaryFsZoom - 0.25)
      } else if (e.key === '0') {
        e.preventDefault()
        this.setSummaryFsZoom(1)
      }
    },

    setSummaryFsZoom(nextZoom) {
      const viewport = this.$refs.summaryFsViewport
      const prevZoom = this.summaryFsZoom
      const zoom = Math.min(4, Math.max(0.5, Math.round(nextZoom * 100) / 100))
      if (zoom === prevZoom) return

      // 以视口中心为锚点缩放，避免放大后内容跑偏
      let anchorX = 0.5
      let anchorY = 0.5
      if (viewport) {
        const maxScrollLeft = Math.max(viewport.scrollWidth - viewport.clientWidth, 0)
        const maxScrollTop = Math.max(viewport.scrollHeight - viewport.clientHeight, 0)
        anchorX = maxScrollLeft > 0
          ? (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth
          : 0.5
        anchorY = maxScrollTop > 0
          ? (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight
          : 0.5
      }

      this.summaryFsZoom = zoom
      this.$nextTick(() => {
        const el = this.$refs.summaryFsViewport
        if (!el) return
        el.scrollLeft = Math.max(0, el.scrollWidth * anchorX - el.clientWidth / 2)
        el.scrollTop = Math.max(0, el.scrollHeight * anchorY - el.clientHeight / 2)
      })
    },

    onSummaryFsIframeLoad() {
      // 同源时可解除 img 宽度限制，让思维导图按原尺寸放大更清晰
      try {
        const iframe = this.$refs.summaryFsIframe
        const doc = iframe && iframe.contentDocument
        if (!doc || !doc.head) return
        if (doc.getElementById('al-summary-fs-img-zoom')) return
        const style = doc.createElement('style')
        style.id = 'al-summary-fs-img-zoom'
        style.textContent = `
          img {
            max-width: none !important;
            height: auto !important;
            image-rendering: -webkit-optimize-contrast;
          }
        `
        doc.head.appendChild(style)
      } catch (e) {
        // 跨域 iframe 无法注入样式，依赖外层 transform 缩放
      }
    },

    // ===== 视频与转写联动 =====
    onVideoTimeUpdate(time) {
      this.currentTime = time
      const timeMs = time * 1000
      let newActiveIndex = -1
      for (let i = 0; i < this.transcriptList.length; i++) {
        if (this.transcriptList[i].startTime <= timeMs) {
          newActiveIndex = i
        } else {
          break
        }
      }
      if (newActiveIndex !== this.activeParagraphIndex) {
        this.activeParagraphIndex = newActiveIndex
        if (newActiveIndex >= 0 && !this.userScrolling) {
          this.$nextTick(() => this.scrollToActiveParagraph())
        }
      }
    },

    seekToTranscript(item) {
      const player = this.$refs.videoPlayer
      if (player && typeof player.seekTo === 'function') {
        player.seekTo(item.startSeconds)
      }
    },

    scrollToActiveParagraph() {
      const refs = this.$refs['tran_' + this.activeParagraphIndex]
      const el = Array.isArray(refs) ? refs[0] : refs
      const container = this.$refs.transcriptArea
      if (!el || !container) return
      const containerRect = container.getBoundingClientRect()
      const elRect = el.getBoundingClientRect()
      const offset = elRect.top - containerRect.top - containerRect.height / 2 + elRect.height / 2
      container.scrollTop += offset
    },

    onTranscriptScroll() {
      this.userScrolling = true
      clearTimeout(this._scrollTimer)
      this._scrollTimer = setTimeout(() => {
        this.userScrolling = false
      }, 3000)
    },

    formatMs(ms) {
      if (!ms && ms !== 0) return '00:00'
      const totalSec = Math.floor(ms / 1000)
      const h = Math.floor(totalSec / 3600)
      const m = Math.floor((totalSec % 3600) / 60)
      const s = totalSec % 60
      if (h > 0) {
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      }
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    },

    // ===== 图文纪要 =====
    handlePicTxt() {
      this.$message && this.$message.info('图文纪要功能开发中...')
    },

    // ===== AI问答 =====
    async sendChat(text) {
      if (this.isCoursewareOnly || this.pageDisposed || !text || !text.trim() || this.aiLoading || this.qaSessionCreating) return
      const question = text.trim()

      if (!this.liveLessonId || !this.teacherId) {
        this.$message && this.$message.warning('缺少课程或教师信息，暂时无法提问')
        return
      }

      // 清空输入
      this.inputText = ''
      this.followUpList = []

      // 添加用户消息
      this.chatMessages.push({ role: 'user', content: question })

      // 重置 textarea 高度
      this.$nextTick(() => {
        if (this.$refs.chatInput) {
          this.$refs.chatInput.style.height = 'auto'
        }
        this.scrollChatToBottom()
      })

      // 开始加载
      this.aiLoading = true
      let aiMessage = null

      try {
        const sessionId = await this.ensureQaSession(question)
        if (this.pageDisposed) return
        aiMessage = {
          role: 'assistant',
          content: '',
          thinking: false,
          thinkSec: 0,
          streaming: true
        }
        this.chatMessages.push(aiMessage)
        await this.askQaStream(sessionId, question, aiMessage)
        await this.flushTypingQueue()
        aiMessage.streaming = false
        await this.fetchQaSuggestions(aiMessage.content, 'followUpList')
      } catch (e) {
        console.error('AI问答请求失败', e)
        if (aiMessage) {
          aiMessage.content = aiMessage.content || '抱歉，请求失败，请稍后重试。'
          aiMessage.streaming = false
        } else {
          this.chatMessages.push({
            role: 'assistant',
            content: '抱歉，请求失败，请稍后重试。',
            thinking: false,
            thinkSec: 0,
            streaming: false
          })
        }
      } finally {
        await this.flushTypingQueue()
        this.aiLoading = false
        if (aiMessage) {
          aiMessage.streaming = false
        }
        this.currentStreamController = null
        this.$nextTick(() => {
          this.scrollChatToBottom()
        })
      }
    },

    async fetchQaSuggestions(lastAnswer, targetKey = 'followUpList') {
      if (this.isCoursewareOnly || this.pageDisposed) return
      const answer = (lastAnswer || '').trim()
      const isQuickQuestions = targetKey === 'quickQuestions'
      if (isQuickQuestions) this.quickQuestionsLoading = true
      if (!this.liveLessonId || !this.teacherId) {
        if (isQuickQuestions) this.quickQuestionsLoading = false
        return
      }
      try {
        const res = await post('/qa/suggestions', {
          lesson_id: this.liveLessonId,
          last_answer: answer
        }, this.getQaRequestConfig())
        if (this.pageDisposed) return
        const data = this.getResponseData(res)
        const suggestions = Array.isArray(data)
          ? data
          : (data && (data.suggestions || data.questions || data.items))
        this[targetKey] = Array.isArray(suggestions) ? suggestions.map(this.normalizeSuggestionText).filter(Boolean) : []
      } catch (e) {
        console.error('AI问答继续提问建议加载失败', e)
        this[targetKey] = []
      } finally {
        if (isQuickQuestions) this.quickQuestionsLoading = false
      }
    },

    normalizeSuggestionText(item) {
      if (typeof item === 'string') return item
      if (!item || typeof item !== 'object') return ''
      return item.question || item.content || item.text || item.title || ''
    },

    async ensureQaSession(question) {
      if (this.currentQaSessionId) return this.currentQaSessionId

      if (this.qaSessionList.length > 0) {
        const firstSession = this.qaSessionList[0] || {}
        const sessionId = firstSession.session_id || firstSession.sessionId || firstSession.id || ''
        if (sessionId) {
          this.currentQaSessionId = sessionId
          return sessionId
        }
      }

      return this.createQaSession(question)
    },

    async createQaSession(question) {
      const res = await post('/qa/sessions', {
        lesson_id: this.liveLessonId,
        title: question || this.meetingTitle || '新建会话'
      }, this.getQaRequestConfig())
      const data = this.getResponseData(res)
      const sessionId = data && (data.session_id || data.sessionId || data.id)
      if (!sessionId) {
        throw new Error('创建会话接口未返回 session_id')
      }

      this.currentQaSessionId = sessionId
      this.qaSessionList.unshift({
        session_id: sessionId,
        title: question || this.meetingTitle || '新建会话',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        message_count: 0
      })
      return sessionId
    },

    async askQaStream(sessionId, question, aiMessage) {
      const controller = new AbortController()
      this.currentStreamController = controller

      const response = await fetch(`${this.getQaBaseUrl()}/qa/ask/stream`, {
        method: 'POST',
        headers: this.getQaHeaders(),
        body: JSON.stringify({
          lesson_id: this.liveLessonId,
          session_id: sessionId,
          question,
          deep_thinking: this.deepThinkMode
        }),
        signal: controller.signal
      })

      if (!response.ok) {
        throw new Error(`AI问答流式接口异常：${response.status}`)
      }
      if (!response.body || !response.body.getReader) {
        throw new Error('当前环境不支持读取 SSE 流')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        buffer = this.consumeSseBuffer(buffer, aiMessage)
      }

      buffer += decoder.decode()
      if (buffer.trim()) {
        this.consumeSseBuffer(`${buffer}\n\n`, aiMessage)
      }
    },

    consumeSseBuffer(buffer, aiMessage) {
      const events = buffer.split(/\r?\n\r?\n/)
      const rest = events.pop() || ''
      events.forEach(eventText => {
        const dataLines = eventText
          .split(/\r?\n/)
          .filter(line => line.startsWith('data:'))
          .map(line => line.replace(/^data:\s?/, ''))
        if (dataLines.length === 0) return

        const dataText = dataLines.join('\n')
        if (!dataText || dataText === '[DONE]') return

        const content = this.parseSseContent(dataText)
        if (content) {
          this.enqueueTyping(content, aiMessage)
        }
      })
      return rest
    },

    parseSseContent(dataText) {
      try {
        const data = JSON.parse(dataText)
        return data.content || data.answer || data.delta || data.text || data.message || ''
      } catch (e) {
        return dataText
      }
    },

    enqueueTyping(content, aiMessage) {
      if (this.pageDisposed) return
      this.typingQueue.push(...String(content).split(''))
      if (this.typingTimer) return

      this.typingTimer = setInterval(() => {
        const chunk = this.typingQueue.splice(0, 2).join('')
        if (chunk) {
          aiMessage.content += chunk
          this.$nextTick(() => this.scrollChatToBottom())
        }
        if (this.typingQueue.length === 0) {
          clearInterval(this.typingTimer)
          this.typingTimer = null
        }
      }, 24)
    },

    flushTypingQueue() {
      return new Promise(resolve => {
        const flush = () => {
          if (this.pageDisposed || (!this.typingTimer && this.typingQueue.length === 0)) {
            resolve()
            return
          }
          setTimeout(flush, 30)
        }
        flush()
      })
    },

    async newChatSession() {
      if (this.aiLoading || this.qaSessionCreating) return
      if (!this.liveLessonId || !this.teacherId) {
        this.$message && this.$message.warning('缺少课程或教师信息，暂时无法新建会话')
        return
      }
      this.qaSessionCreating = true
      try {
        const sessionId = await this.createQaSession(this.meetingTitle || '新建会话')
        if (sessionId) {
          this.currentQaSessionId = sessionId
          this.chatMessages = []
          this.followUpList = []
          this.inputText = ''
          this.showQaSessionList = false
          this.$nextTick(() => {
            this.autoResizeTextarea()
            if (this.$refs.chatInput) this.$refs.chatInput.focus()
          })
        }
        this.fetchQaSessions()
      } catch (e) {
        console.error('AI问答新建会话失败', e)
      } finally {
        this.qaSessionCreating = false
      }
    },

    shareMsg(content) {
      this.$message && this.$message.success('分享功能开发中')
    },

    copyMsg(content) {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(content).then(() => {
          this.$message && this.$message.success('已复制到剪贴板')
        })
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = content
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
        this.$message && this.$message.success('已复制到剪贴板')
      }
    },

    scrollChatToBottom() {
      const body = this.$refs.chatBodyEl
      if (body) {
        body.scrollTop = body.scrollHeight
      }
    },

    autoResizeTextarea() {
      const el = this.$refs.chatInput
      if (!el) return
      el.style.height = 'auto'
      el.style.height = Math.min(el.scrollHeight, 120) + 'px'
    },

    // ===== 分享 =====
    handleShare() {
      this.$emit('share', { meetingId: this.meetingId, meetingTitle: this.meetingTitle })
    },

    // ===== 返回 =====
    handleClose() {
      this.$router.back()
    }
  },

  beforeDestroy() {
    this.pageDisposed = true
    this.playbackLoadVersion += 1
    this.unbindSummaryFsZoomEvents()
    this.stopReplayLogSession()
    clearTimeout(this._scrollTimer)
    if (this.currentStreamController) {
      this.currentStreamController.abort()
    }
    if (this.typingTimer) {
      clearInterval(this.typingTimer)
    }
    this.typingTimer = null
    this.typingQueue = []
  }
}
</script>

<style lang="scss" scoped>
// ===== 颜色变量 =====
$primary: #3B6FFF;
$primary-light: #EEF3FF;
$text-main: #1A1A2E;
$text-sub: #888;
$text-hint: #999;
$border: #EBEBEB;
$bg-hover: #F5F7FA;
$white: #fff;

// ===== 主容器（全页面） =====
.al-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100vh;
  background: $white;
  overflow: hidden;
}

// ===== 顶部标题栏 =====
.al-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 48px;
  min-height: 48px;
  padding: 0 16px;
  border-bottom: 1px solid $border;
  background: $white;
  flex-shrink: 0;
}

.al-topbar-left {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  min-width: 0;
}

.al-back-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: $text-sub;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s, color 0.15s;

  &:hover {
    background: $bg-hover;
    color: $text-main;
  }
}

.al-breadcrumb-parent {
  color: $text-sub;
  cursor: pointer;
  white-space: nowrap;
  &:hover { color: $primary; }
}

.al-breadcrumb-sep {
  color: $text-hint;
  font-size: 12px;
}

.al-breadcrumb-current {
  color: $text-main;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 320px;
}

.al-topbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.al-tb-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid $border;
  border-radius: 6px;
  background: $white;
  color: $text-main;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s;

  &:hover {
    background: $bg-hover;
    border-color: #d0d0d0;
  }

  &--outline {
    border-color: $primary;
    color: $primary;
    &:hover { background: $primary-light; }
  }

  &--primary {
    background: $primary;
    border-color: $primary;
    color: $white;
    &:hover { background: darken($primary, 8%); }
  }

  &--icon {
    padding: 0 8px;
    color: $text-sub;
    border-color: transparent;
    background: transparent;
    &:hover { background: $bg-hover; border-color: $border; }
  }
}

// ===== 主体左右分栏 =====
.al-body {
  display: flex;
flex: 1;
height: 0;
  overflow: hidden;
}

.al-courseware-only {
  flex: 1;
  min-height: 0;
  padding: 16px 24px;
  background: #F7FBFF;
  overflow: auto;
}

.al-courseware-panel {
  width: 580px;
  max-width: 100%;
  min-height: 240px;
  padding: 14px 24px 16px;
  box-sizing: border-box;
  background: $white;
  border-radius: 12px;
}

// ===================================================================
// 左侧面板
// ===================================================================
.al-left {
  // flex: 0 0 721px;
  width: 580px;
  display: flex;
  flex-direction: column;
  background: $white;
  border-right: 1px solid $border;
  overflow: hidden;
}

// ===== 视频播放器 =====
.al-player-wrap {
  position: relative;
  width: 100%;
  background: #ffffff;
  flex-shrink: 0;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  padding: 18px 51px;
  box-sizing: border-box;
}

// 无视频占位
.al-no-video {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #666;
  font-size: 13px;
}

// ===== 标签页 =====
.al-tabs-bar {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 0 40px;
  border-bottom: 1px solid $border;
  flex-shrink: 0;

  .al-tab {
    padding: 12px 0;
    font-size: 14px;
    color: $text-sub;
    cursor: pointer;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    transition: all 0.2s;
    user-select: none;

    &:hover {
      color: $primary;
    }

    &.active {
      color: $primary;
      font-weight: 600;
      border-bottom-color: $primary;
    }
  }
}

// ===== 内容区 =====
.al-content-area {
  flex: 1;
  height: 0;
  padding: 14px 24px 16px;
  box-sizing: border-box;
  overflow: auto;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    background: #ddd;
    border-radius: 2px;
  }
}

// 图文纪要按钮
.al-pictxt-row {
  margin-bottom: 14px;
}

.al-pictxt-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  background: $primary-light;
  color: $primary;
  border: none;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s;

  &:hover {
    background: darken($primary-light, 3%);
  }

  .al-new-badge {
    background: $primary;
    color: $white;
    font-size: 10px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 8px;
    letter-spacing: 0.3px;
  }
}

// ===== 转写列表 =====
.al-transcript-list {
  display: flex;
  flex-direction: column;
  gap: 0;
  height: 100%;
}

.al-transcript-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  margin-bottom: 8px;
}

.al-transcript-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid $primary;
  border-radius: 6px;
  background: $white;
  color: $primary;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;

  &:hover {
    background: $primary-light;
  }
}

.al-tran-entry {
  padding: 10px 8px;
  border-bottom: 1px solid #F5F5F5;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: $bg-hover;
  }

  &--active {
    background: $primary-light;
    border-bottom-color: transparent;

    .al-tran-ts {
      color: $primary;
    }

    .al-tran-text {
      color: $primary;
    }
  }
}

// 发言人头像
.al-speaker-avatar {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.al-tran-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
}

.al-speaker-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  color: $white;
  flex-shrink: 0;

  &.speaker-color-1  { background: #3B6FFF; }
  &.speaker-color-2  { background: #7B5EA7; }
  &.speaker-color-3  { background: #FF7043; }
  &.speaker-color-4  { background: #26A69A; }
  &.speaker-color-5  { background: #EF5350; }
  &.speaker-color-6  { background: #FFA726; }
  &.speaker-color-7  { background: #29B6F6; }
  &.speaker-color-8  { background: #66BB6A; }
  &.speaker-color-9  { background: #EC407A; }
  &.speaker-color-10 { background: #8D6E63; }
}

.al-speaker-name {
  font-size: 13px;
  color: $text-main;
  font-weight: 500;
}

.al-tran-sep {
  font-size: 12px;
  color: $text-hint;
}

.al-tran-ts {
  font-size: 12px;
  color: $text-hint;
}

.al-tran-text {
  font-size: 13px;
  color: #444;
  line-height: 1.65;
  margin: 0;
  padding-left: 26px;
}

.al-transcript-fs-box {
  position: relative;
  width: 92vw;
  height: 90vh;
  background: #fff;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
}

.al-transcript-fs-header {
  padding: 18px 56px 12px 20px;
  border-bottom: 1px solid $border;
  flex-shrink: 0;
}

.al-transcript-fs-title {
  font-size: 16px;
  font-weight: 600;
  color: $text-main;
}

.al-transcript-fs-subtitle {
  margin-top: 4px;
  font-size: 12px;
  color: $text-hint;
}

.al-transcript-fs-list {
  flex: 1;
  overflow: auto;
  padding: 12px 20px 20px;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-thumb {
    background: #d6dbe3;
    border-radius: 3px;
  }
}

.al-tran-entry--fs {
  padding: 12px 12px;
}

// ===== AI纪要区域 =====
.al-summary-area {
  padding: 4px 0;
  box-sizing: border-box;
 height: 100%;
 display: flex;
 flex-direction: column;
 justify-content: flex-start;
}

.al-summary-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.al-summary-download-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 12px;
  border: 1px solid $primary;
  border-radius: 6px;
  background: $white;
  color: $primary;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;

  &:hover {
    background: $primary-light;
  }
}

.al-summary-iframe-wrap {
  height: 0;
  overflow: auto;
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
}

.al-summary-fullscreen-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  height: 28px;
  border: 1px solid $border;
  border-radius: 6px;
  background: $white;
  color: $text-sub;
  font-size: 12px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;

  &:hover {
    background: $bg-hover;
    border-color: #c0c0c0;
    color: $text-main;
  }
}

.al-summary-iframe {
  width: 100%;
  flex: 1;
  min-height: 400px;
  border: 1px solid $border;
  border-radius: 6px;
  background: #fff;
}

// ===== 全屏遮罩 =====
.al-summary-fs-mask {
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: rgba(0, 0, 0, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
}

.al-summary-fs-box {
  position: relative;
  width: 96vw;
  height: 94vh;
  background: #fff;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
}

.al-summary-fs-toolbar {
  flex-shrink: 0;
  height: 44px;
  padding: 0 12px 0 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  justify-content: flex-end;
  border-bottom: 1px solid $border;
  background: #fafafa;
}

.al-summary-fs-tip {
  flex: 1;
  min-width: 0;
  color: $text-sub;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.al-summary-fs-zoom-btns {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border: 1px solid $border;
  border-radius: 8px;
  background: $white;
}

.al-summary-fs-zoom-btn,
.al-summary-fs-zoom-label {
  height: 28px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: $text-main;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: $bg-hover;
  }
}

.al-summary-fs-zoom-btn {
  width: 28px;
  font-size: 16px;
  line-height: 1;
}

.al-summary-fs-zoom-label {
  min-width: 56px;
  padding: 0 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.al-summary-fs-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.06);
  color: #555;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;

  &:hover {
    background: rgba(0, 0, 0, 0.14);
    color: #111;
  }
}

.al-summary-fs-viewport {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: #f0f2f5;
  overscroll-behavior: contain;
}

.al-summary-fs-scaler {
  position: relative;
  min-width: 100%;
  min-height: 100%;
}

.al-summary-fs-iframe {
  display: block;
  border: none;
  background: #fff;
}

// ===== 全屏遮罩过渡动画 =====
.al-fs-fade-enter-active,
.al-fs-fade-leave-active {
  transition: opacity 0.2s ease;

  .al-summary-fs-box {
    transition: transform 0.2s ease, opacity 0.2s ease;
  }
}

.al-fs-fade-enter,
.al-fs-fade-leave-to {
  opacity: 0;

  .al-summary-fs-box {
    transform: scale(0.94);
    opacity: 0;
  }
}

.al-summary-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 120px;
  color: $text-hint;
  font-size: 13px;
}

// ===== 骨架屏 =====
.al-loading-placeholder {
  padding: 8px 0;
}

.al-skeleton {
  height: 14px;
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  border-radius: 4px;
  margin-bottom: 12px;
  animation: al-shimmer 1.5s infinite;

  &:nth-child(2) { width: 85%; }
  &:nth-child(3) { width: 70%; }
  &:nth-child(4) { width: 90%; }
}

// ===================================================================
// 右侧 AI 问答面板
// ===================================================================
.al-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: $white;
  min-width: 0;
  padding-bottom: 35px;
  box-sizing: border-box;

  button:focus-visible {
    outline: 2px solid #8CAEFF;
    outline-offset: 3px;
  }
}

// ===== AI问答 Header =====
.al-chat-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 28px 0 16px;
  border-bottom: 1px solid #E4E6EA;
  flex-shrink: 0;

  .al-chat-title {
    font-size: 18px;
    font-weight: 500;
    color: #333;
  }

  .al-chat-hd-btns {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .al-hd-btn {
    width: 30px;
    height: 30px;
    border: none;
    border-radius: 6px;
    background: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #666;
    transition: background 0.2s, color 0.2s;

    &:hover:not(:disabled) {
      background: $bg-hover;
      color: $primary;
    }

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    svg {
      flex-shrink: 0;
    }
  }

  .al-hd-close-btn {
    border-color: #DDD;

    &:hover {
      border-color: #FF5252;
      color: #FF5252;
    }
  }
}

// ===== Chat Body =====
.al-chat-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 26px 30px 24px;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-thumb {
    background: #ddd;
    border-radius: 2px;
  }
}

.al-session-panel {
  position: sticky;
  top: 0;
  z-index: 5;
  margin-bottom: 14px;
  border: 1px solid #E4E7EF;
  border-radius: 10px;
  background: #FFFFFF;
  box-shadow: 0 10px 28px rgba(20, 34, 66, 0.12);
  overflow: hidden;
}

.al-session-panel-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 42px;
  padding: 0 12px 0 14px;
  border-bottom: 1px solid #EEF0F5;
  font-size: 14px;
  font-weight: 600;
  color: $text-main;
}

.al-session-refresh,
.al-session-delete {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: $text-hint;
  cursor: pointer;
  transition: color 0.15s, background 0.15s;
}

.al-session-refresh {
  width: 28px;
  height: 28px;
  border-radius: 6px;

  &:hover {
    background: $bg-hover;
    color: $primary;
  }
}

.al-session-list {
  max-height: 300px;
  overflow-y: auto;
  padding: 6px;
}

.al-session-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 8px 10px 10px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: $bg-hover;

    .al-session-delete {
      opacity: 1;
    }
  }

  &.active {
    background: $primary-light;

    .al-session-title {
      color: $primary;
      font-weight: 600;
    }
  }
}

.al-session-main {
  min-width: 0;
  flex: 1;
}

.al-session-title {
  font-size: 14px;
  color: $text-main;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.al-session-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 4px;
  font-size: 12px;
  color: $text-hint;
}

.al-session-delete {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  opacity: 0.72;
  flex-shrink: 0;

  &:hover {
    background: #FFF0F0;
    color: #FF5252;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
}

.al-session-empty {
  padding: 24px 12px;
  text-align: center;
  font-size: 13px;
  color: $text-hint;
}

.al-session-slide-enter-active,
.al-session-slide-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.al-session-slide-enter,
.al-session-slide-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}

// 欢迎状态
.al-welcome-area {
  padding: 0;
}

.al-welcome-greeting {
  display: flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  max-width: 100%;
  margin: 0 auto 22px;
  padding: 16px 20px;
  border-radius: 12px;
  background: #F8F9FA;
  line-height: 1.2;

  .al-welcome-emoji {
    font-size: 24px;
    flex-shrink: 0;
  }

  .al-welcome-text {
    font-size: clamp(18px, 1.9vw, 24px);
    font-weight: 400;
    color: #333;
  }
}

.al-scope-hint {
  font-size: 14px;
  color: #333;
  margin: 0;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.al-scope-label {
  color: #999;
}

.al-quick-questions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 30px;
  margin-top: 40px;
}

.al-quick-skeleton {
  display: block;
  width: 240px;
  max-width: 100%;
  height: 48px;
  border-radius: 48px;
  background: linear-gradient(90deg, #EEF3F8 0%, #F8FBFF 48%, #EEF3F8 100%);
  background-size: 200% 100%;
  animation: alQuickSkeleton 1.2s ease-in-out infinite;
}

@keyframes alQuickSkeleton {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}

.al-quick-btn {
  display: block;
  text-align: left;
  max-width: 100%;
  padding: 12px 23px;
  box-sizing: border-box;
  background: linear-gradient(90deg, #DFF6FF 0%, rgba(255, 255, 255, 0) 100%);
  border-radius: 48px;
  border: none;
  font-size: 16px;
  color: #222;
  cursor: pointer;
  transition: box-shadow 0.2s;
  line-height: 1.5;
  overflow-wrap: anywhere;

  &:hover {
    box-shadow: inset 0 0 0 1px #DAF0FF;
  }
}

.al-quick-btn2 {
  display: block;
  text-align: left;
  padding: 10px 23px;
  box-sizing: border-box;
 background:#F3F4F8;
border-radius: 48px 48px 48px 48px;
  border: none;
  font-size: 16px;
  color: $text-main;
  cursor: pointer;
  transition: background 0.2s;
  line-height: 1.5;
  margin-bottom: 13px;

}
// 消息列表
.al-msg-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.al-msg-item {
  &.msg-user {
    display: flex;
    justify-content: flex-end;
  }

  &.msg-ai,
  &.msg-assistant {
    display: flex;
    justify-content: flex-start;
  }
}

// 用户消息气泡
.al-msg-user-wrap {
  max-width: 80%;
}

.al-bubble-user {
  display: inline-block;
  background: #F3F4F8;
  color: #333333;
  padding: 8px 12px;
  border-radius:16px 16px 8px 16px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}

// AI消息
.al-msg-ai-wrap {
  max-width: 100%;
  width: 100%;
}

.al-thinking-label {
  font-size: 14px;
  color:#333333;
  margin-bottom: 6px;
}

.al-bubble-ai {
  font-size: 13.5px;
  color: $text-main;
  line-height: 1.75;
  word-break: break-word;
}

.al-markdown-body {
  ::v-deep p {
    margin: 0 0 8px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  ::v-deep ul,
  ::v-deep ol {
    margin: 6px 0 8px;
    padding-left: 20px;
  }

  ::v-deep li + li {
    margin-top: 4px;
  }

  ::v-deep code {
    padding: 2px 5px;
    border-radius: 4px;
    background: #F1F3F6;
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
  }

  ::v-deep pre {
    margin: 8px 0;
    padding: 10px 12px;
    border-radius: 8px;
    background: #F7F8FA;
    overflow-x: auto;

    code {
      padding: 0;
      background: transparent;
      font-size: 12px;
      line-height: 1.6;
    }
  }

  ::v-deep blockquote {
    margin: 8px 0;
    padding: 6px 10px;
    border-left: 3px solid #D7DEEA;
    color: $text-sub;
    background: #F8FAFD;
  }

  ::v-deep table {
    width: 100%;
    margin: 8px 0;
    border-collapse: collapse;
    font-size: 13px;
  }

  ::v-deep th,
  ::v-deep td {
    border: 1px solid #E5E8EF;
    padding: 6px 8px;
    text-align: left;
  }

  ::v-deep th {
    background: #F6F8FC;
    font-weight: 600;
  }

  ::v-deep a {
    color: $primary;
    text-decoration: none;
  }

  ::v-deep .katex-display {
    margin: 10px 0;
    overflow-x: auto;
    overflow-y: hidden;
  }
}

// 消息操作按钮
.al-msg-ops {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 21px;
}

.al-op-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  color: $text-hint;
  font-size: 16px;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  transition: color 0.15s;

  &:hover {
    color: $primary;
  }
}

.al-op-divider {
  color: #DDD;
  font-size: 12px;
  margin: 0 2px;
}

// AI 加载中
.al-ai-loading {
  display: flex;
  align-items: center;
  padding: 8px 0;
}

.al-dot-loader {
  display: flex;
  gap: 5px;

  span {
    width: 7px;
    height: 7px;
    background: #CCC;
    border-radius: 50%;
    animation: al-bounce 1.2s infinite ease-in-out;

    &:nth-child(1) { animation-delay: 0s; }
    &:nth-child(2) { animation-delay: 0.2s; }
    &:nth-child(3) { animation-delay: 0.4s; }
  }
}

// 继续提问区域
.al-followup-area {
  margin-top: 25px;
  border-top: 1px solid  #D9D9D9;
  padding-top: 25px;
}

.al-followup-title {
  font-size: 16px;
  font-weight: 600;
  color: #333333;
  margin-bottom: 15px;
}

// ===== Chat Footer =====
.al-chat-ft {
  flex-shrink: 0;
  min-height: 112px;
  margin: 0 30px;
  padding: 14px 12px 16px;
  box-sizing: border-box;
  background: $white;
  border: 1px solid #A5BFFF;
  border-radius: 16px;
  box-shadow: 0 0 0 1px rgba(147, 181, 255, 0.16),
    -5px 3px 24px rgba(119, 95, 255, 0.14),
    5px 8px 24px rgba(74, 178, 255, 0.16);
  transition: border-color 0.2s, box-shadow 0.2s;

  &:focus-within {
    border-color: #7FA5FF;
    box-shadow: 0 0 0 1px rgba(147, 181, 255, 0.24),
      -5px 3px 24px rgba(119, 95, 255, 0.2),
      5px 8px 24px rgba(74, 178, 255, 0.2);
  }
}

.al-input-box {
  margin-bottom: 12px;
  padding: 0 4px;

  .al-textarea {
    display: block;
    width: 100%;
    box-sizing: border-box;
    padding: 0;
    background: none;
    border: none;
    outline: none;
    resize: none;
    font-size: 14px;
    color: #353941;
    line-height: 22px;
    font-family: inherit;
    min-height: 40px;
    max-height: 120px;
    overflow-y: auto;

    &::placeholder {
      color: #B8BCC5;
    }

    &::-webkit-scrollbar {
      width: 3px;
    }
  }
}

.al-ft-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 29px;
}

.al-ft-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  border-radius: 20px;
  transition: background 0.2s, opacity 0.2s;

  img {
    display: block;
    flex-shrink: 0;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.al-ft-attach {
  width: 29px;
  height: 29px;

  &:hover:not(:disabled) {
    background: $bg-hover;
  }
}

.al-ft-divider {
  width: 1px;
  height: 22px;
  flex-shrink: 0;
  background: #E4E6EA;
}

.al-deep-think-btn {
  width: 80px;
  height: 24px;

  &:hover {
    background: #F5F3FF;
  }
}

.al-ft-spacer {
  flex: 1;
}

.al-send-btn {
  width: 29px;
  height: 29px;
  padding: 0;
  flex-shrink: 0;
  border-radius: 50%;
  border: none;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: not-allowed;
  opacity: 0.7;
  transition: opacity 0.2s, transform 0.2s;

  img {
    display: block;
  }

  &.enabled {
    opacity: 1;
    cursor: pointer;

    &:hover {
      transform: translateY(-1px);
    }
  }

  &:disabled {
    cursor: not-allowed;
  }
}

@media (max-width: 1100px) {
  .al-chat-hd {
    padding-right: 16px;
  }

  .al-chat-body {
    padding-right: 20px;
    padding-left: 20px;
  }

  .al-chat-ft {
    margin-right: 20px;
    margin-left: 20px;
  }

  .al-welcome-greeting {
    padding: 14px 12px;
  }
}

// ===================================================================
// 过渡动画
// ===================================================================
.al-fade-enter-active,
.al-fade-leave-active {
  transition: opacity 0.2s;
}

.al-fade-enter,
.al-fade-leave-to {
  opacity: 0;
}

// ===================================================================
// Keyframes
// ===================================================================
@keyframes al-spin {
  to { transform: rotate(360deg); }
}

@keyframes al-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@keyframes al-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

@keyframes al-bounce {
  0%, 60%, 100% { transform: translateY(0); }
  30% { transform: translateY(-6px); }
}
</style>
