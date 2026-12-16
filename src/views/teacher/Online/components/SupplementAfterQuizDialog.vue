<template>
  <el-dialog
    title="追加发布"
    :visible="true"
    width="900px"
    top="8vh"
    append-to-body
    custom-class="supplement-quiz-dialog"
    :close-on-click-modal="false"
    :close-on-press-escape="!submitting"
    :show-close="!submitting"
    :before-close="close"
  >
    <div class="supplement-quiz">
      <p class="supplement-quiz__name" :title="quiz.name">{{ quiz.name }}</p>
      <div class="supplement-quiz__filters">
        <el-input
          v-model="keyword"
          placeholder="搜索学生姓名、账号"
          aria-label="搜索学生姓名、账号"
          prefix-icon="el-icon-search"
          clearable
          :disabled="submitting"
          @input="scheduleSearch"
          @keyup.enter.native="applyFilters"
        />
        <el-select v-model="classId" placeholder="全部班级" aria-label="班级筛选" clearable filterable :disabled="submitting" @change="applyFilters">
          <el-option v-for="item in classOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-select v-model="issued" aria-label="发放状态筛选" :disabled="submitting" @change="applyFilters">
          <el-option label="未发放" value="false" />
          <el-option label="全部" value="all" />
        </el-select>
      </div>

      <div class="supplement-quiz__table-wrap" v-loading="loading">
        <table class="supplement-quiz__table">
          <thead>
            <tr>
              <th class="supplement-quiz__check">
                <input
                  type="checkbox"
                  aria-label="选择当前页可选学生"
                  :checked="allPageSelected"
                  :indeterminate.prop="somePageSelected && !allPageSelected"
                  :disabled="loading || submitting || !!loadError || !selectableStudents.length"
                  @change="togglePage($event.target.checked, $event.target)"
                >
              </th>
              <th>学生姓名</th>
              <th>账号</th>
              <th>所属班级</th>
              <th>发放状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loadError">
              <td colspan="5" class="supplement-quiz__empty" role="alert">
                <span>{{ loadError }}</span>
                <button type="button" class="supplement-quiz__link" @click="loadStudents">重新加载</button>
              </td>
            </tr>
            <tr v-else-if="!students.length">
              <td colspan="5" class="supplement-quiz__empty">{{ loading ? '正在加载学生...' : '暂无符合条件的学生' }}</td>
            </tr>
            <tr v-for="student in students" v-else :key="student.studentId" :class="{ 'is-issued': !isSelectable(student) }">
              <td class="supplement-quiz__check">
                <input
                  type="checkbox"
                  :aria-label="'选择学生 ' + (student.realName || student.userName)"
                  :checked="selectedStudentIds.includes(student.studentId)"
                  :disabled="!isSelectable(student) || loading || submitting"
                  @change="toggleStudent(student, $event.target.checked, $event.target)"
                >
              </td>
              <td>{{ student.realName || '--' }}</td>
              <td>{{ student.userName || '--' }}</td>
              <td>{{ student.classNames.length ? student.classNames.join('、') : '未加入班级' }}</td>
              <td><span class="supplement-quiz__status" :class="{ 'is-unissued': isSelectable(student) }">{{ statusLabel(student) }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="supplement-quiz__pagination">
        <span>共 {{ total }} 人</span>
        <el-pagination
          layout="prev, pager, next, sizes"
          :current-page="pageNum"
          :page-size="pageSize"
          :page-sizes="[20, 50, 100, 500]"
          :total="total"
          :disabled="loading || submitting"
          @current-change="changePage"
          @size-change="changePageSize"
        />
      </div>
      <p v-if="submitError" class="supplement-quiz__error" role="alert">{{ submitError }}</p>
    </div>

    <div slot="footer" class="supplement-quiz__footer">
      <div class="supplement-quiz__summary" aria-live="polite">
        已选 <strong>{{ selectedStudentIds.length }}</strong> / 500 人
        <button type="button" class="supplement-quiz__link" :disabled="submitting || !selectedStudentIds.length" @click="clearSelection">清空选择</button>
      </div>
      <el-button :disabled="submitting" @click="close">取消</el-button>
      <el-button type="primary" :loading="submitting" :disabled="!selectedStudentIds.length || loading || !!loadError || submitting" @click="submit">
        {{ submitting ? '发布中...' : '确认追加发布（' + selectedStudentIds.length + '）' }}
      </el-button>
    </div>
  </el-dialog>
</template>

<script>
import { getAfterQuizSupplementStudents, supplementAfterQuizStudents } from '@/api/modules/teacher'

const MAX_STUDENTS = 500

export default {
  name: 'SupplementAfterQuizDialog',
  props: {
    quiz: { type: Object, required: true },
    classOptions: { type: Array, default: () => [] }
  },
  data() {
    return {
      keyword: '',
      classId: '',
      issued: 'false',
      pageNum: 1,
      pageSize: 20,
      students: [],
      total: 0,
      selectedStudentIds: [],
      loading: false,
      submitting: false,
      loadError: '',
      submitError: '',
      listRequestId: 0,
      searchTimer: null
    }
  },
  computed: {
    selectableStudents() {
      return this.students.filter(this.isSelectable)
    },
    allPageSelected() {
      return this.selectableStudents.length > 0 && this.selectableStudents.every(student => this.selectedStudentIds.includes(student.studentId))
    },
    somePageSelected() {
      return this.selectableStudents.some(student => this.selectedStudentIds.includes(student.studentId))
    }
  },
  created() {
    this.loadStudents()
  },
  beforeDestroy() {
    clearTimeout(this.searchTimer)
    this.listRequestId += 1
  },
  methods: {
    isSelectable(student) {
      return !!student.studentId && (student.issued === false || student.issued === 'false') && String(student.finishStatus) !== '1'
    },
    statusLabel(student) {
      if (String(student.finishStatus) === '1') return '已交卷'
      return this.isSelectable(student) ? '未发放' : '已发放'
    },
    scheduleSearch() {
      clearTimeout(this.searchTimer)
      this.pageNum = 1
      // 输入时立即使旧响应失效，避免在防抖期间展示旧搜索结果。
      this.listRequestId += 1
      this.loading = true
      this.loadError = ''
      this.searchTimer = setTimeout(() => this.loadStudents(), 300)
    },
    applyFilters() {
      if (this.submitting) return
      this.pageNum = 1
      this.loadStudents()
    },
    changePage(page) {
      if (this.submitting || this.loading) return
      this.pageNum = page
      this.loadStudents()
    },
    changePageSize(size) {
      if (this.submitting || this.loading) return
      this.pageSize = size
      this.pageNum = 1
      this.loadStudents()
    },
    async loadStudents() {
      clearTimeout(this.searchTimer)
      const requestId = ++this.listRequestId
      this.loading = true
      this.loadError = ''
      const params = {
        issued: this.issued,
        includeClassNames: true,
        pageNum: this.pageNum,
        pageSize: this.pageSize
      }
      if (this.keyword.trim()) params.keyword = this.keyword.trim()
      if (this.classId) params.classId = this.classId
      try {
        const res = await getAfterQuizSupplementStudents(this.quiz.examConfigId, params, { skipErrorMessage: true })
        if (requestId !== this.listRequestId) return
        const data = res.data || {}
        const seen = new Set()
        this.students = (Array.isArray(data.list) ? data.list : []).filter(student => {
          if (!student || student.studentId == null || String(student.studentId) === '' || seen.has(String(student.studentId))) return false
          seen.add(String(student.studentId))
          return true
        }).map(student => ({
          ...student,
          studentId: String(student.studentId),
          classNames: Array.isArray(student.classNames) ? student.classNames.filter(Boolean) : []
        }))
        this.total = Number(data.total) || 0
        // 他处已发放的学生不再计入本次选择。
        const unavailableIds = new Set(this.students.filter(student => !this.isSelectable(student)).map(student => student.studentId))
        this.selectedStudentIds = this.selectedStudentIds.filter(id => !unavailableIds.has(id))
      } catch (error) {
        if (requestId !== this.listRequestId) return
        this.students = []
        this.total = 0
        this.loadError = '学生列表加载失败，请重试'
      } finally {
        if (requestId === this.listRequestId) this.loading = false
      }
    },
    toggleStudent(student, checked, input) {
      if (this.loading || this.submitting || !this.isSelectable(student)) return
      if (!checked) {
        this.selectedStudentIds = this.selectedStudentIds.filter(id => id !== student.studentId)
      } else if (!this.selectedStudentIds.includes(student.studentId)) {
        if (this.selectedStudentIds.length >= MAX_STUDENTS) {
          this.$message.warning('每次最多追加发布 500 人')
        } else {
          this.selectedStudentIds = [...this.selectedStudentIds, student.studentId]
        }
      }
      // 超限时数据未变，需要立即还原原生复选框。
      if (input) input.checked = this.selectedStudentIds.includes(student.studentId)
      this.submitError = ''
    },
    togglePage(checked, input) {
      if (this.loading || this.submitting || this.loadError) return
      const pageIds = this.selectableStudents.map(student => student.studentId)
      if (checked) {
        const nextIds = [...new Set([...this.selectedStudentIds, ...pageIds])]
        if (nextIds.length > MAX_STUDENTS) {
          this.$message.warning('每次最多追加发布 500 人，请减少选择后重试')
        } else {
          this.selectedStudentIds = nextIds
        }
      } else {
        this.selectedStudentIds = this.selectedStudentIds.filter(id => !pageIds.includes(id))
      }
      if (input) {
        input.checked = this.allPageSelected
        input.indeterminate = this.somePageSelected && !this.allPageSelected
      }
      this.submitError = ''
    },
    clearSelection() {
      if (this.submitting) return
      this.selectedStudentIds = []
      this.submitError = ''
    },
    close() {
      if (!this.submitting) this.$emit('close')
    },
    async submit() {
      if (this.submitting || this.loading || this.loadError || !this.selectedStudentIds.length) return
      const studentIds = [...new Set(this.selectedStudentIds)]
      if (studentIds.length > MAX_STUDENTS) return
      this.submitting = true
      this.submitError = ''
      try {
        const res = await supplementAfterQuizStudents(this.quiz.examConfigId, { studentIds }, { skipErrorMessage: true })
        this.$emit('published', res.data || {})
      } catch (error) {
        this.submitError = '追加发布失败：' + (error.message || '请求失败') + '，请重试'
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.supplement-quiz {
  color: #314158;
  &__name { margin: 0 0 22px; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
  &__filters { display: flex; gap: 12px; margin-bottom: 18px; }
  &__filters > .el-input { flex: 1; min-width: 0; }
  &__filters > .el-select { width: 170px; }
  &__filters > .el-select:last-child { width: 130px; }
  &__table-wrap { height: min(420px, 42vh); min-height: 160px; overflow: auto; border: 1px solid #e5eaf2; border-radius: 10px; }
  &__table { width: 100%; border-collapse: collapse; text-align: left; table-layout: fixed; font-size: 14px; }
  &__table th { background: #f7f9fc; color: #62748e; font-weight: 500; position: sticky; top: 0; z-index: 1; }
  &__table th, &__table td { padding: 14px 12px; border-bottom: 1px solid #edf1f7; overflow-wrap: anywhere; }
  &__table th:nth-child(4) { width: 27%; }
  &__table th:last-child { width: 100px; }
  &__table .is-issued { color: #94a3b8; }
  &__table input { width: 16px; height: 16px; accent-color: #2478ff; cursor: pointer; vertical-align: middle; }
  &__table input:disabled { cursor: not-allowed; }
  &__table .supplement-quiz__check { width: 42px; text-align: center; }
  &__table .supplement-quiz__empty { text-align: center; height: 130px; color: #90a1b9; }
  &__status { display: inline-block; padding: 3px 9px; border-radius: 5px; background: #f1f5f9; font-size: 12px; }
  &__status.is-unissued { color: #2478ff; background: #edf5ff; }
  &__pagination { display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-top: 14px; color: #62748e; font-size: 13px; }
  &__pagination > span:first-child { margin-right: auto; }
  &__footer { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  &__footer .el-button + .el-button { margin-left: 0; }
  &__summary { margin-right: auto; color: #62748e; font-size: 14px; }
  &__summary strong { color: #2478ff; }
  &__link { background: none; border: 0; padding: 0 0 0 12px; font: inherit; color: #2478ff; cursor: pointer; }
  &__link:disabled { color: #a8b3c2; cursor: not-allowed; }
  &__error { color: #e5484d; margin: 12px 0 0; }
}
</style>

<style lang="scss">
.supplement-quiz-dialog {
  max-width: calc(100vw - 32px);
  border-radius: 16px;
  .el-dialog__header { padding: 24px 26px 0; }
  .el-dialog__title { color: #020618; font-size: 20px; font-weight: 600; }
  .el-dialog__body { padding: 14px 26px 18px; }
  .el-dialog__footer { padding: 18px 26px 22px; border-top: 1px solid #edf1f7; }
  .el-input__inner { border-radius: 8px; }
  .el-button { border-radius: 8px; }
  .el-button--primary { background: #2478ff; border-color: #2478ff; }
  .el-button--primary.is-disabled { background: #a0cfff; border-color: #a0cfff; }
  @media (max-width: 680px) {
    margin-top: 3vh !important;
    .el-dialog__body { padding: 14px 16px; }
    .supplement-quiz__filters { flex-wrap: wrap; }
    .supplement-quiz__filters > .el-input { flex-basis: 100%; }
    .supplement-quiz__table { min-width: 560px; }
    .supplement-quiz__summary { flex-basis: 100%; text-align: left; }
  }
}
</style>
