import axios from 'axios'
import { get, post, put, del, download, upload } from '@/utils/request'
import { getToken } from '@/utils/auth'

const withPageParams = params => ({ pageNum: 1, pageSize: 10, ...(params || {}) })

/**
 * 教师端接口
 */

// 获取教师消息列表
export const getTeacherNoticeList = params => get('/edu/notice/information', withPageParams(params))

// 获取班级列表
export const getClassList = params => get('/edu/class/list', params)

// 获取直播班级列表
export const getLiveClassList = params => get('/edu/class/liveList', params)

// 获取班级详情
export const getClassDetail = classId => get(`/edu/class/detail/${classId}`)

// 获取班级学生列表
export const getClassStudents = (classId, params) => get(`/edu/class/${classId}/students`, params)

// 获取班级课程列表
export const getClassCourses = (classId, params) => get(`/edu/class/${classId}/courses`, params)

// 搜索学生（跨班级）
export const searchStudents = params => get('/edu/class/searchStudents', params)

// 获取班级公告列表
export const getClassNotices = classId => get(`/edu/class/${classId}/notices`)

// 班级置顶 / 取消置顶
export const toggleClassTop = classId => post(`/edu/class/${classId}/top`)

// 设置班级别名
export const setClassAlias = (classId, alias) => post(`/edu/class/${classId}/alias`, {}, { params: { alias } })

// 获取学生详情
export const getStudentDetail = (classId, studentId, params) => get(`/edu/class/${classId}/students/${studentId}`, params)

// 获取学生直播统计汇总
export const getStudentStatisticsSummary = params => get('/edu/live/statistics/student/summary', params)

// 获取学生直播观看详情列表
export const getStudentLiveStatistics = params => get('/edu/live/statistics/student/lives', params)

// 添加/更新学生备注
export const saveStudentNote = (classId, studentId, content) => post(`/edu/class/${classId}/students/${studentId}/note`, { content })

// 获取实时课堂列表
export const getLiveList = (params, config = {}) => get('/edu/live/list', withPageParams(params), config)

// 获取历史课堂列表
export const getHistoryList = (params, config = {}) => get('/edu/history/list', params, config)

// 创建班级
export const createClass = params => post('/edu/class/create', params)

// 修改班级信息（className / beginTime / endTime / describe 均可选）
export const updateClass = (classId, data) => put(`/edu/class/${classId}`, data)

// 删除班级
export const deleteClass = classId => post('/edu/class/remove', {}, { params: { classId } })

// 获取课程详情（目录树）
export const getCourseDetail = (params, config = {}) => get('/edu/course/detail', params, config)

// 重置学生密码
export const resetStudentPassword = data => post('/edu/class/students/resetPassword', data)

// 创建课堂
export const createLiveClass = params => post('/edu/live/create', params)

// 创建阿里云互动课堂（固定域名）
export const createAliyunClass = params =>
  // axios.post('https://live.fjlsjy123.com/auikits/api/v2/class/create', params, {
  axios.post('https://live.fjlsjy123.com/auikits/api/v2/class/create', params, {
    headers: {
      'Content-Type': 'application/json;charset=utf-8',
      'Authorization': `Bearer ${getToken()}`
    }
  }).then(res => res.data)

// 获取课时学习进度列表
export const getLessonProgress = params => get('/edu/course/lesson/progress', params)

// 获取课程维度学习进度列表（班级内所有学生对该课程的进度）
export const getCourseProgress = (courseId, classId) => get(`/edu/course/${courseId}/class/${classId}/students/progress`)

// 获取课表列表
export const getScheduleList = (params, config = {}) => get('/edu/schedule/list', params, config)

// 获取课表日历标记（按月返回有课日期和当天场次）
export const getScheduleMonthMarks = params => get('/edu/schedule/month-marks', params)

// 获取某一天的课表（分页）
export const getScheduleDayList = (params, config = {}) => get('/edu/schedule/day-list', params, config)

// 按日期区间获取课表列表
export const getScheduleListByRange = (params, config = {}) => get('/edu/schedule/list-by-range', params, config)

// 删除课堂
export const deleteLiveClass = liveId => del(`/edu/live/${liveId}`)

// 获取消息接收人列表（type: '0' 老师，'1' 学生）
export const getNoticeReceivers = params => get('/edu/notice/pc/receivers', params)

// 创建消息通知（multipart/form-data）
export const createNotice = data => post('/edu/notice/pc/create', data)

// 删除消息记录（type: '1' 已收消息，'2' 已发消息）
export const removeNotice = params => post('/edu/notice/remove', {}, { params })

// 获取直播详情
export const getLiveDetail = liveId => get(`/edu/live/detail/${liveId}`)

// 获取直播分享链接
export const getLiveShare = liveId => get(`/edu/live/share/${liveId}`)

// 更新直播信息（ifShare: '1' 开启分享, '2' 关闭分享）
export const updateLive = (liveId, data) => put(`/edu/live/${liveId}`, data)

// 获取我的教研组统计（groupCount / memberCount）
export const getTeachingGroupStats = () => get('/edu/teaching-group/my/stats')

// 获取我的教研组列表
export const getTeachingGroupList = () => get('/edu/teaching-group/my/list')

// 获取教研组详情
export const getTeachingGroupDetail = groupId => get(`/edu/teaching-group/detail/${groupId}`)

// 获取当前用户信息
export const getSsoInfo = () => get('/edu/sso/info')

// 更新当前用户信息（multipart/form-data）
export const updateSsoInfo = params => {
  const formData = new FormData()
  Object.keys(params).forEach(key => formData.append(key, params[key]))
  return post('/edu/sso/updateInfo', formData)
}

// 修改密码（跳过全局错误提示，由页面自行展示失败状态）
export const updatePassword = data => post('/edu/sso/updatePassword', data, { skipErrorMessage: true })

// 获取协议内容（type: user_agreement 用户协议 | privacy_policy 隐私协议）
export const getAgreement = type => get('/edu/recentView/getConfig', { type })

// 获取文件预览方式配置
export const getFilePreviewConfig = type => get('/edu/recentView/getConfig', { type }, { skipAuthorization: true })

// 发送验证码（type: 3 修改手机号）
export const sendCode = data => post('/edu/sso/sendCode', data)

// 修改手机号
export const updatePhone = data => post('/edu/sso/updatePhone', data)

// 移除班级学生
export const removeClassStudent = (classId, studentId) => del(`/edu/class/${classId}/students/${studentId}`)

export const joinClass = params => post('/edu/class/join', {}, { params })

// 更新课时最近学习
export const updateRecentStudy = data => post('/edu/course/recentStudy', data)

// 更新课时学习进度
export const updateCourseProgress = data => post('/edu/course/progress', data)

// 获取教师课后测列表
export const getAfterQuizTeacherList = (params, config = {}) => get('/edu/after/quiz/teacher/list', params, config)

// 查询可追加发布的学生 / 批量追加发布（复用教师登录 Token）
export const getAfterQuizSupplementStudents = (examConfigId, params, config = {}) => get(
  `/edu/after/quiz/${encodeURIComponent(examConfigId)}/supplement/students`, params, config
)
export const supplementAfterQuizStudents = (examConfigId, data, config = {}) => post(
  `/edu/after/quiz/${encodeURIComponent(examConfigId)}/supplement/students`, data, config
)

// 按班级补录：学生去重和补发由后端处理，已关联班级仍可再次补录。
export const getAfterQuizSupplementClasses = (examConfigId, params, config = {}) => get(
  `/edu/after/quiz/${encodeURIComponent(examConfigId)}/supplement/classes`, params, config
)
export const supplementAfterQuizClasses = (examConfigId, data, config = {}) => post(
  `/edu/after/quiz/${encodeURIComponent(examConfigId)}/supplement/classes`, data, config
)

// 科目下拉选项（可按 classId 筛选）
export const getSubjectOptions = params => get('/edu/subject/options', params)

// 知构笔记列表
export const getNoteList = (params, config = {}) => get('/edu/history/note-list', params, config)

// 更新是否重点笔记（isPoint: 1=设为重点 2=取消重点）
export const updateNoteIsPoint = data => post('/edu/history/update-is-point', data)

// 课后测下拉选项
export const getAfterQuizOptions = params => get('/edu/after/quiz/options', params)

// 上课老师下拉选项
export const getTeacherOptions = params => get('/edu/sso/teacher/options', params)
// 获取课后测列表
export const getAfterQuizList = (params, config = {}) => get('/edu/after/quiz/list', params, config)

// 根据考试配置 ID 获取考试题目（Path 参数 configId）
export const getExamQuestionsByConfig = configId => get(`/edu/after/quiz/quests/config/${configId}`)

// 提交单题答案（过程保存）
export const saveExamAnswer = data => post('/edu/after/quiz/answer/save', data)

// 提交考试（最终提交）
export const submitExam = data => post('/edu/after/quiz/submit', data)

// 课后测判分提交
export const gradeExam = data => post('/edu/after/quiz/grade', data)

// 获取课后测考试记录列表
export const getAfterQuizRecordList = params => get('/edu/after/quiz/record/list', params)

// 获取课后测做题记录详情（Path 参数 recordId）
export const getAfterQuizRecordDetail = recordId => get(`/edu/after/quiz/record/detail/${recordId}`)

// 获取课后测学生做题排行榜（支持按班级或全部班级查询）
export const getAfterQuizLeaderboard = (examConfigId, classId, params = {}) => get(
  classId
    ? `/edu/after/quiz/leaderboard/${examConfigId}`
    : `/edu/after/quiz/leaderboard/${examConfigId}`,
  params
)

// 获取课后测排行榜统计（排名统计由服务端按学生最佳提交计算）
export const getAfterQuizLeaderboardStatistics = (examConfigId, classId) => get(
  classId
    ? `/edu/after/quiz/leaderboard/statistics/${examConfigId}`
    : `/edu/after/quiz/leaderboard/statistics/${examConfigId}`
)

// 获取课后测未提交学生列表（支持按班级或全部班级查询）
export const getAfterQuizUnSubmitList = (examConfigId, classId, params = {}) => get(
  classId
    ? `/edu/after/quiz/student/unSubmit/list/${examConfigId}`
    : `/edu/after/quiz/student/unSubmit/list/${examConfigId}`,
  params
)

// 导出课后测排行榜（Path 参数 examConfigId, classId）
export const exportAfterQuizLeaderboard = (examConfigId, classId) => download(`/edu/after/quiz/leaderboard/export/${examConfigId}`, {}, '课后测报告.xlsx')

// 收藏/取消收藏切换
export const collectToggle = data => post('/edu/recentView/collect/toggle', data)

// 获取资料列表（type: '1' 个人资料 '2' 教研组资料）
export const getBusinessFileList = (params, config = {}) => get('/edu/businessFile/list', params, config)

// 新建文件夹 / 上传资料（multipart/form-data）
export const uploadBusinessFile = (formData, onProgress) => upload('/edu/businessFile/upload', formData, onProgress)

// 重命名资料
export const renameBusinessFile = (id, name) => post('/edu/businessFile/rename', {}, { params: { id, name } })

// 删除资料
export const deleteBusinessFile = id => post('/edu/businessFile/delete', {}, { params: { id } })
