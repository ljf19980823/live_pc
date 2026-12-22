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
      <el-radio-group class="supplement-quiz__modes" :value="activeMode" :disabled="submitting" aria-label="补录方式" @input="switchMode">
        <el-radio-button label="students">按学生补录</el-radio-button>
        <el-radio-button label="classes">按班级补录</el-radio-button>
      </el-radio-group>
      <p v-if="isClassMode" class="supplement-quiz__hint">按班级补齐未发放的学生，已关联班级也可选择；已有成绩和答题记录不受影响。</p>
      <div class="supplement-quiz__filters">
        <el-input
          :value="activeKeyword"
          :placeholder="isClassMode ? '搜索班级名称' : '搜索学生姓名、账号'"
          :aria-label="isClassMode ? '搜索班级名称' : '搜索学生姓名、账号'"
          prefix-icon="el-icon-search"
          clearable
          :disabled="submitting"
          @input="onKeywordInput"
          @keyup.enter.native="applyActiveFilters"
        />
        <el-select v-if="!isClassMode" v-model="classId" placeholder="全部班级" aria-label="班级筛选" clearable filterable :disabled="submitting" @change="applyFilters">
          <el-option v-for="item in classOptions" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
        <el-select v-if="!isClassMode" v-model="issued" aria-label="发放状态筛选" :disabled="submitting" @change="applyFilters">
          <el-option label="未发放" value="false" />
          <el-option label="全部" value="all" />
        </el-select>
      </div>

      <div class="supplement-quiz__table-wrap" v-loading="activeLoading">
        <table class="supplement-quiz__table" :class="{ 'is-classes': isClassMode }">
          <thead>
            <tr>
              <th class="supplement-quiz__check">
                <input
                  type="checkbox"
                  :aria-label="isClassMode ? '选择当前页班级' : '选择当前页可选学生'"
                  :checked="allActivePageSelected"
                  :indeterminate.prop="someActivePageSelected && !allActivePageSelected"
                  :disabled="activeLoading || submitting || !!activeLoadError || !activeSelectableRows.length"
                  @change="toggleActivePage($event.target.checked, $event.target)"
                >
              </th>
              <template v-if="isClassMode">
                <th>班级名称</th>
                <th>关联状态</th>
                <th>有效学生数</th>
                <th>已发放人数</th>
                <th>待补发人数</th>
              </template>
              <template v-else>
                <th>学生姓名</th>
                <th>账号</th>
                <th>所属班级</th>
                <th>发放状态</th>
              </template>
            </tr>
          </thead>
          <tbody>
            <tr v-if="activeLoadError">
              <td :colspan="isClassMode ? 6 : 5" class="supplement-quiz__empty" role="alert">
                <span>{{ activeLoadError }}</span>
                <button type="button" class="supplement-quiz__link" @click="reloadActiveList">重新加载</button>
              </td>
            </tr>
            <tr v-else-if="!activeRows.length">
              <td :colspan="isClassMode ? 6 : 5" class="supplement-quiz__empty">{{ activeLoading ? '正在加载...' : (isClassMode ? '暂无符合条件的班级' : '暂无符合条件的学生') }}</td>
            </tr>
            <tr v-for="row in activeRows" v-else :key="activeMode + '-' + rowId(row)" :class="{ 'is-issued': !isActiveSelectable(row) }">
              <td class="supplement-quiz__check">
                <input
                  type="checkbox"
                  :aria-label="isClassMode ? '选择班级 ' + row.className : '选择学生 ' + (row.realName || row.userName)"
                  :checked="activeSelectedIds.includes(rowId(row))"
                  :disabled="!isActiveSelectable(row) || activeLoading || submitting"
                  @change="toggleActiveRow(row, $event.target.checked, $event.target)"
                >
              </td>
              <template v-if="isClassMode">
                <td>{{ row.className || '--' }}</td>
                <td><span class="supplement-quiz__status" :class="{ 'is-linked': row.linked === true || row.linked === 'true' }">{{ row.linked === true || row.linked === 'true' ? '已关联' : '未关联' }}</span></td>
                <td>{{ row.studentCount == null ? '--' : row.studentCount }}</td>
                <td>{{ row.issuedStudentCount == null ? '--' : row.issuedStudentCount }}</td>
                <td>{{ row.unissuedStudentCount == null ? '--' : row.unissuedStudentCount }}</td>
              </template>
              <template v-else>
                <td>{{ row.realName || '--' }}</td>
                <td>{{ row.userName || '--' }}</td>
                <td>{{ row.classNames.length ? row.classNames.join('、') : '未加入班级' }}</td>
                <td><span class="supplement-quiz__status" :class="{ 'is-unissued': isSelectable(row) }">{{ statusLabel(row) }}</span></td>
              </template>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="supplement-quiz__pagination">
        <span>共 {{ activeTotal }} {{ isClassMode ? '个班级' : '人' }}</span>
        <el-pagination
          :key="activeMode"
          layout="prev, pager, next, sizes"
          :current-page="activePageNum"
          :page-size="activePageSize"
          :page-sizes="[20, 50, 100, 500]"
          :total="activeTotal"
          :disabled="activeLoading || submitting"
          @current-change="changeActivePage"
          @size-change="changeActivePageSize"
        />
      </div>
      <p v-if="submitError" class="supplement-quiz__error" role="alert">{{ submitError }}</p>
    </div>

    <div slot="footer" class="supplement-quiz__footer">
      <div class="supplement-quiz__summary" aria-live="polite">
        已选 <strong>{{ activeSelectedIds.length }}</strong> / 500 {{ isClassMode ? '个班级' : '人' }}
        <button type="button" class="supplement-quiz__link" :disabled="submitting || !activeSelectedIds.length" @click="clearActiveSelection">清空选择</button>
      </div>
      <el-button :disabled="submitting" @click="close">取消</el-button>
      <el-button type="primary" :loading="submitting" :disabled="!activeSelectedIds.length || activeLoading || !!activeLoadError || submitting" @click="submit">
        {{ submitting ? '发布中...' : '确认追加发布（' + activeSelectedIds.length + (isClassMode ? ' 个班级' : '') + '）' }}
      </el-button>
    </div>
  </el-dialog>
</template>

<script>
import { getAfterQuizSupplementStudents, supplementAfterQuizStudents, getAfterQuizSupplementClasses, supplementAfterQuizClasses } from '@/api/modules/teacher'

const MAX_STUDENTS = 500
const MAX_CLASSES = 500

export default {
  name: 'SupplementAfterQuizDialog',
  props: {
    quiz: { type: Object, required: true },
    classOptions: { type: Array, default: () => [] }
  },
  data() {
    return {
      activeMode: 'students',
      classKeyword: '',
      classPageNum: 1,
      classPageSize: 20,
      classes: [],
      classTotal: 0,
      selectedClassIds: [],
      classLoading: false,
      classLoadError: '',
      classesLoaded: false,
      classRequestId: 0,
      classSearchTimer: null,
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
    isClassMode() { return this.activeMode === 'classes' },
    activeKeyword() { return this.isClassMode ? this.classKeyword : this.keyword },
    activeRows() { return this.isClassMode ? this.classes : this.students },
    activeLoading() { return this.isClassMode ? this.classLoading : this.loading },
    activeLoadError() { return this.isClassMode ? this.classLoadError : this.loadError },
    activeTotal() { return this.isClassMode ? this.classTotal : this.total },
    activePageNum() { return this.isClassMode ? this.classPageNum : this.pageNum },
    activePageSize() { return this.isClassMode ? this.classPageSize : this.pageSize },
    activeSelectedIds() { return this.isClassMode ? this.selectedClassIds : this.selectedStudentIds },
    activeSelectableRows() { return this.isClassMode ? this.classes.filter(row => !!row.classId) : this.selectableStudents },
    allActivePageSelected() {
      return this.activeSelectableRows.length > 0 && this.activeSelectableRows.every(row => this.activeSelectedIds.includes(this.rowId(row)))
    },
    someActivePageSelected() {
      return this.activeSelectableRows.some(row => this.activeSelectedIds.includes(this.rowId(row)))
    },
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
    clearTimeout(this.classSearchTimer)
    this.listRequestId += 1
    this.classRequestId += 1
  },
  methods: {
    switchMode(mode) {
      if (this.submitting || mode === this.activeMode || !['students', 'classes'].includes(mode)) return
      this.activeMode = mode
      this.submitError = ''
      if (this.isClassMode && !this.classesLoaded && !this.classLoading) this.loadClasses()
    },
    rowId(row) { return this.isClassMode ? row.classId : row.studentId },
    isActiveSelectable(row) { return this.isClassMode ? !!row.classId : this.isSelectable(row) },
    onKeywordInput(value) {
      if (this.submitting) return
      if (this.isClassMode) {
        this.classKeyword = value
        clearTimeout(this.classSearchTimer)
        this.classPageNum = 1
        this.classRequestId += 1
        this.classLoading = true
        this.classLoadError = ''
        this.classSearchTimer = setTimeout(() => this.loadClasses(), 300)
      } else {
        this.keyword = value
        this.scheduleSearch()
      }
    },
    applyActiveFilters() {
      if (this.submitting) return
      if (this.isClassMode) {
        this.classPageNum = 1
        this.loadClasses()
      } else this.applyFilters()
    },
    reloadActiveList() { return this.isClassMode ? this.loadClasses() : this.loadStudents() },
    changeActivePage(page) {
      if (this.submitting || this.activeLoading) return
      if (this.isClassMode) {
        this.classPageNum = page
        this.loadClasses()
      } else this.changePage(page)
    },
    changeActivePageSize(size) {
      if (this.submitting || this.activeLoading) return
      if (this.isClassMode) {
        this.classPageSize = size
        this.classPageNum = 1
        this.loadClasses()
      } else this.changePageSize(size)
    },
    async loadClasses() {
      clearTimeout(this.classSearchTimer)
      const requestId = ++this.classRequestId
      this.classLoading = true
      this.classLoadError = ''
      const params = { pageNum: this.classPageNum, pageSize: this.classPageSize }
      if (this.classKeyword.trim()) params.keyword = this.classKeyword.trim()
      try {
        const res = await getAfterQuizSupplementClasses(this.quiz.examConfigId, params, { skipErrorMessage: true })
        if (requestId !== this.classRequestId) return
        const data = res.data || {}
        const seen = new Set()
        this.classes = (Array.isArray(data.list) ? data.list : []).filter(row => {
          if (!row || row.classId == null || String(row.classId) === '' || seen.has(String(row.classId))) return false
          seen.add(String(row.classId))
          return true
        }).map(row => ({ ...row, classId: String(row.classId) }))
        this.classTotal = Number(data.total) || 0
        this.classesLoaded = true
      } catch (error) {
        if (requestId !== this.classRequestId) return
        this.classes = []
        this.classTotal = 0
        this.classLoadError = '班级列表加载失败，请重试'
      } finally {
        if (requestId === this.classRequestId) this.classLoading = false
      }
    },
    toggleActiveRow(row, checked, input) {
      if (!this.isClassMode) return this.toggleStudent(row, checked, input)
      if (this.classLoading || this.submitting || !row.classId) return
      const ids = checked ? [...new Set([...this.selectedClassIds, row.classId])] : this.selectedClassIds.filter(id => id !== row.classId)
      this.updateClassSelection(ids)
      if (input) input.checked = this.selectedClassIds.includes(row.classId)
    },
    toggleActivePage(checked, input) {
      if (!this.isClassMode) return this.togglePage(checked, input)
      if (this.classLoading || this.submitting || this.classLoadError) return
      const pageIds = this.activeSelectableRows.map(row => row.classId)
      const ids = checked ? [...new Set([...this.selectedClassIds, ...pageIds])] : this.selectedClassIds.filter(id => !pageIds.includes(id))
      this.updateClassSelection(ids)
      if (input) {
        input.checked = this.allActivePageSelected
        input.indeterminate = this.someActivePageSelected && !this.allActivePageSelected
      }
    },
    updateClassSelection(ids) {
      if (ids.length > MAX_CLASSES) this.$message.warning('每次最多补录 500 个班级，请减少选择后重试')
      else this.selectedClassIds = ids
      this.submitError = ''
    },
    clearActiveSelection() {
      if (this.submitting) return
      if (this.isClassMode) {
        this.selectedClassIds = []
        this.submitError = ''
      } else this.clearSelection()
    },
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
      if (this.submitting || this.activeLoading || this.activeLoadError || !this.activeSelectedIds.length) return
      const isClassMode = this.isClassMode
      const ids = [...new Set(this.activeSelectedIds)]
      if (ids.length > (isClassMode ? MAX_CLASSES : MAX_STUDENTS)) return
      this.submitting = true
      this.submitError = ''
      try {
        if (isClassMode) {
          const res = await supplementAfterQuizClasses(this.quiz.examConfigId, { classIds: ids }, { skipErrorMessage: true })
          this.$emit('published', res.data || {}, 'classes')
        } else {
          const res = await supplementAfterQuizStudents(this.quiz.examConfigId, { studentIds: ids }, { skipErrorMessage: true })
          this.$emit('published', res.data || {})
        }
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
  &__modes { margin-bottom: 18px; }
  &__hint { margin: -4px 0 16px; color: #62748e; font-size: 13px; line-height: 1.6; }
  &__filters { display: flex; gap: 12px; margin-bottom: 18px; }
  &__filters > .el-input { flex: 1; min-width: 0; }
  &__filters > .el-select { width: 170px; }
  &__filters > .el-select:last-child { width: 130px; }
  &__table-wrap { height: min(420px, 42vh); min-height: 160px; overflow: auto; border: 1px solid #e5eaf2; border-radius: 10px; }
  &__table { width: 100%; border-collapse: collapse; text-align: left; table-layout: fixed; font-size: 14px; }
  &__table th { background: #f7f9fc; color: #62748e; font-weight: 500; position: sticky; top: 0; z-index: 1; }
  &__table th, &__table td { padding: 14px 12px; border-bottom: 1px solid #edf1f7; overflow-wrap: anywhere; }
  &__table:not(.is-classes) th:nth-child(4) { width: 27%; }
  &__table:not(.is-classes) th:last-child { width: 100px; }
  &__table.is-classes th:nth-child(2) { width: 28%; }
  &__table .is-issued { color: #94a3b8; }
  &__table input { width: 16px; height: 16px; accent-color: #2478ff; cursor: pointer; vertical-align: middle; }
  &__table input:disabled { cursor: not-allowed; }
  &__table .supplement-quiz__check { width: 42px; text-align: center; }
  &__table .supplement-quiz__empty { text-align: center; height: 130px; color: #90a1b9; }
  &__status { display: inline-block; padding: 3px 9px; border-radius: 5px; background: #f1f5f9; font-size: 12px; }
  &__status.is-unissued { color: #2478ff; background: #edf5ff; }
  &__status.is-linked { color: #16835d; background: #edf9f2; }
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
