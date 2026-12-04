<template>
  <div class="app_container">
    <template v-if="loginAllowed">
      <div class="app_container_box">
        <section class="login-brand" aria-label="Learn InClass">
          <img src="@/assets/images/login/newIcon.png" class="app_container_logo" alt="Learn InClass">
          <div class="login-brand-copy">
            <h1>让课堂生动发生</h1>
            <p>连接每一次教与学</p>
          </div>
          <img src="@/assets/images/login/newBird.png" class="login-brand-bird" alt="">
        </section>

        <section class="app_container_mess login-card" :class="{ 'login-card-phone': loginType === '2' }">
          <header class="login-card-head">
            <h2>欢迎登录</h2>
            <p>{{ loginType === '1' ? '登录立升云播，开启今天的课堂' : '使用手机号和短信验证码登录' }}</p>
          </header>
          <div class="login-tabs" role="tablist" aria-label="登录方式">
            <button
              type="button"
              role="tab"
              :aria-selected="loginType === '1'"
              :class="{ active: loginType === '1' }"
              @click="handleUserLogin"
            >账号登录</button>
            <button
              type="button"
              role="tab"
              :aria-selected="loginType === '2'"
              :class="{ active: loginType === '2' }"
              @click="handlePhoneLogin"
            >手机号登录</button>
          </div>

          <div v-if="loginType === '1'" class="login-form">
            <div class="login-fields">
              <label class="login-field">
                <span>账号</span>
                <div class="app_container_mess_top_input">
                  <div class="app_container_mess_top_input_input">
                    <input
                      v-model="form.userName"
                      type="text"
                      placeholder="请输入账号名/账号ID"
                      @keyup.enter="handleLogin"
                    >
                  </div>
                </div>
              </label>
              <label class="login-field">
                <span>密码</span>
                <div class="app_container_mess_top_input">
                  <div class="app_container_mess_top_input_input">
                    <input
                      v-model="form.password"
                      :type="showPassword ? 'text' : 'password'"
                      placeholder="请输入登录密码"
                      @keyup.enter="handleLogin"
                    >
                  </div>
                  <img
                    class="app_container_mess_top_input_input_icon pwd-toggle"
                    :src="showPassword ? require('@/assets/images/login/password_no.png') : require('@/assets/images/login/password_yes.png')"
                    @click="showPassword = !showPassword"
                    alt="切换密码可见状态"
                  >
                </div>
              </label>
            </div>
            <div class="app_container_mess_tips">
              <div class="app_container_mess_tips_left" @click="toggleRemember">
                <img
                  :src="rememberPwd ? require('@/assets/images/login/check_yes.png') : require('@/assets/images/login/check_no.png')"
                  class="app_container_mess_tips_left_icon"
                  alt=""
                >
                <div class="app_container_mess_tips_left_text">记住密码</div>
              </div>
              <div class="app_container_mess_tips_right" @click="handleForget">忘记密码？</div>
            </div>
            <div
              class="app_container_mess_btn"
              :class="{ 'btn-disabled': loading }"
              @click="handleLogin"
            >
              {{ loading ? '登录中...' : '登录' }}
            </div>
          </div>

          <div v-else class="login-form">
            <div class="login-fields">
              <label class="login-field">
                <span>手机号</span>
                <div class="app_container_mess_top_input">
                  <div class="app_container_mess_top_input_input">
                    <input
                      v-model="phoneForm.phone"
                      type="text"
                      placeholder="请输入手机号"
                      @keyup.enter="handleCodeLogin"
                    >
                  </div>
                </div>
              </label>
              <label class="login-field">
                <span>验证码</span>
                <div class="phone-code-row">
                  <div class="app_container_mess_top_input phone-code-input">
                    <div class="app_container_mess_top_input_input">
                      <input
                        v-model="phoneForm.code"
                        type="text"
                        placeholder="请输入验证码"
                        @keyup.enter="handleCodeLogin"
                      >
                    </div>
                  </div>
                  <button
                    type="button"
                    class="code_box"
                    :class="{ 'code_box_active': countdown === 0 && !sendCodeLoading && isPhoneValid }"
                    @click="handleSendCode"
                  >
                    {{ sendCodeLoading ? '发送中...' : countdown > 0 ? `${countdown}s后重发` : '获取验证码' }}
                  </button>
                </div>
              </label>
            </div>
            <div class="app_container_mess_tips phone-tips">
              <div class="app_container_mess_tips_left" @click="toggleRememberPhone">
                <img
                  :src="rememberPhone ? require('@/assets/images/login/check_yes.png') : require('@/assets/images/login/check_no.png')"
                  class="app_container_mess_tips_left_icon"
                  alt=""
                >
                <div class="app_container_mess_tips_left_text">记住手机号</div>
              </div>
            </div>
            <div
              class="app_container_mess_btn"
              :class="{ 'btn-disabled': codeLoginLoading }"
              @click="handleCodeLogin"
            >
              {{ codeLoginLoading ? '登录中...' : '登录' }}
            </div>
          </div>
          <div class="login-agreement">
            <button
              type="button"
              class="agreement-checkbox"
              :class="{ checked: hasAgreed }"
              :aria-pressed="hasAgreed"
              aria-label="同意用户协议和隐私政策"
              @click="hasAgreed = !hasAgreed"
            />
            <span>我已阅读并同意</span>
            <button type="button" class="agreement-link" @click="openAgreement('user_agreement', '用户协议')">用户协议</button>
            <span>和</span>
            <button type="button" class="agreement-link" @click="openAgreement('privacy_agreement', '隐私政策')">隐私政策</button>
          </div>
        </section>
      </div>

      <div v-if="showAgreementDialog" class="agreement-mask" @click.self="closeAgreement">
        <section class="agreement-dialog" role="dialog" aria-modal="true" :aria-label="agreementTitle">
          <header class="agreement-dialog-header">
            <h2>{{ agreementTitle }}</h2>
            <button type="button" class="agreement-dialog-close" aria-label="关闭" @click="closeAgreement">×</button>
          </header>
          <div v-if="agreementLoading" class="agreement-dialog-state">正在加载...</div>
          <div v-else class="agreement-dialog-content rich-text-content" v-html="agreementContent || '暂无内容'" />
        </section>
      </div>

      <!-- 多用户选择弹窗 -->
      <div class="mask" v-if="showMask">
        <div class="mask_con">
          <div class="mask_con_con">
            <img
              src="@/assets/images/login/close.png"
              class="mask_con_con_top_close"
              @click="showMask = false"
              alt=""
            >
            <div class="mask_con_con_top">请选择登录身份</div>
            <div class="mask_con_con_list">
              <div
                v-for="(item, index) in eduUserList"
                :key="index"
                class="mask_con_con_list_detail"
                :class="{ 'item-loading': chooseLoading && currentChooseIndex === index }"
                @click="handleChooseLogin(item, index)"
              >
                <img
                  :src="item.profilePicture || require('@/assets/images/class/such.png')"
                  class="mask_con_con_list_detail_img"
                  alt=""
                  @error="onAvatarError"
                >
                <div class="mask_con_con_list_detail_mess">
                  <div class="mask_con_con_list_detail_mess_name">
                    {{ item.institutionName || item.school || '立升教育' }}
                  </div>
                  <div class="mask_con_con_list_detail_mess_last">
                    <div :class="getRoleTagClass(item.role)">{{ getRoleLabel(item.role) }}</div>
                    <div class="mask_con_con_list_detail_mess_last_name">
                      {{ item.realName || item.userName }}
                    </div>
                  </div>
                </div>
                <div class="mask_con_con_list_detail_btn">
                  <span v-if="chooseLoading && currentChooseIndex === index">登录中...</span>
                  <span v-else>进入</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 邀请码加入弹窗 -->
      <div class="mask" v-if="showInviteMask">
         <div class="mask_con">
            <div class="inviteCode_box">
               <img
              src="@/assets/images/login/close.png"
              class="mask_con_con_top_close"
              @click="showInviteMask = false"
              alt=""
            >
              <div class="inviteCode_box_title">邀请码加入课堂</div>
              <div class="inviteCode_box_con">
                <div class="inviteCode_box_con_input">
                  <input type="text" placeholder="请输入邀请码">
                </div>
                <div class="inviteCode_box_con_input">
                  <input type="text" placeholder="请输入昵称">
                </div>
              </div>
              <div class="inviteCode_box_btn">加入课堂</div>
            </div>
         </div>
      </div>
    </template>
    <div v-else class="app_container_box app_container_box_notice">
      <img src="@/assets/images/login/newIcon.png" class="app_container_logo" alt="Learn InClass">
      <div class="app_container_login_notice" role="status">请使用桌面客户端登录</div>
    </div>
  </div>
</template>

<script>
import { ssoLogin, chooseLogin, sendCode, codeLogin } from '@/api'
import { getAgreement } from '@/api/modules/teacher'
import { setToken, setUserInfo } from '@/utils/auth'
import { isAccountLoginAllowed } from '@/utils/loginAccess'

const REMEMBER_KEY = 'lisheng_remember_pwd'
const REMEMBER_PHONE_KEY = 'lisheng_remember_phone'

export default {
  name: 'Login',
  data() {
    return {
      loginAllowed: false,
      loading: false,
      codeLoginLoading: false,
      sendCodeLoading: false,
      countdown: 0,
      countdownTimer: null,
      chooseLoading: false,
      currentChooseIndex: -1,
      showPassword: false,
      rememberPwd: false,
      rememberPhone: false,
      showMask: false,
      hasAgreed: false,
      showAgreementDialog: false,
      agreementTitle: '',
      agreementContent: '',
      agreementLoading: false,
      agreementRequestId: 0,
      eduUserList: [],
      form: {
        userName: '',
        password: ''
      },
      phoneForm: {
        phone: '',
        code: ''
      },
      loginType: '1',
      showInviteMask:false
    }
  },
  created() {
    this.refreshLoginAccess()
    this.loadRemembered()
    this.loadRememberedPhone()
  },
  computed: {
    isPhoneValid() {
      return /^1[3-9]\d{9}$/.test(this.phoneForm.phone.trim())
    }
  },
  watch: {
    '$route.fullPath'() {
      this.refreshLoginAccess()
    }
  },
  beforeDestroy() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer)
    }
  },
  methods: {
    refreshLoginAccess() {
      this.loginAllowed = isAccountLoginAllowed()
      if (!this.loginAllowed) {
        this.showMask = false
        this.showInviteMask = false
        this.eduUserList = []
      }
      return this.loginAllowed
    },

    loadRemembered() {
      try {
        const saved = localStorage.getItem(REMEMBER_KEY)
        if (saved) {
          const { userName, password } = JSON.parse(saved)
          this.form.userName = userName || ''
          this.form.password = password || ''
          this.rememberPwd = true
        }
      } catch {
        // ignore
      }
    },

    toggleRemember() {
      this.rememberPwd = !this.rememberPwd
      if (!this.rememberPwd) {
        localStorage.removeItem(REMEMBER_KEY)
      }
    },

    getRoleLabel(role) {
      const map = {
        TEACHER: '老师',
        STUDENT: '学生',
        ADMIN: '管理员',
        PARENT: '家长'
      }
      return map[role] || role || '学生'
    },

    getRoleTagClass(role) {
      const teacherRoles = ['TEACHER', 'ADMIN']
      return teacherRoles.includes(role)
        ? 'mask_con_con_list_detail_mess_last_tag'
        : 'mask_con_con_list_detail_mess_last_tag2'
    },

    onAvatarError(e) {
      e.target.src = require('@/assets/images/class/such.png')
    },

    async handleLogin() {
      if (!this.refreshLoginAccess()) return
      if (this.loading) return
      if (!this.hasAgreed) {
        this.$message.warning('请先阅读并同意用户协议和隐私政策')
        return
      }
      if (!this.form.userName.trim()) {
        this.$message.warning('请输入账号名/账号ID')
        return
      }
      if (!this.form.password) {
        this.$message.warning('请输入登录密码')
        return
      }

      this.loading = true
      try {
        const res = await ssoLogin({
          userName: this.form.userName.trim(),
          password: this.form.password
        })

        if (this.rememberPwd) {
          localStorage.setItem(REMEMBER_KEY, JSON.stringify({
            userName: this.form.userName.trim(),
            password: this.form.password
          }))
        } else {
          localStorage.removeItem(REMEMBER_KEY)
        }

        const data = res.data || {}
        const list = Array.isArray(data.eduUserList) ? data.eduUserList : []

        if (list.length > 1) {
          // 多用户：展示身份选择弹窗，token 由用户选择后再保存
          this.eduUserList = list
          this.showMask = true
        } else if (list.length === 1) {
          // 单用户：默认取第一个用户自动登录
          await this.handleChooseLogin(list[0], 0)
        } else {
          // 无用户列表：直接完成登录
          this.saveLoginData(data)
          this.$message.success('登录成功')
          this.navigateAfterLogin()
        }
      } catch (err) {
        // 错误已由 request.js 拦截器统一处理
      } finally {
        this.loading = false
      }
    },

    async handleChooseLogin(item, index) {
      if (!this.refreshLoginAccess()) return
      if (this.chooseLoading) return
      this.chooseLoading = true
      this.currentChooseIndex = index
      try {
        // 先用选中用户自己的 token 写入 store 和 localStorage，供 chooseLogin 请求头鉴权
        setToken(item.token)
        this.$store.commit('user/SET_TOKEN', item.token)
        const res = await chooseLogin({
          role: item.role,
          userId: item.userId
        })
        const data = res.data || {}
        this.saveLoginData(data)
         this.$message.success('登录成功')
        this.navigateAfterLogin()
        // this.showMask = false
       
      } catch (err) {
        // 错误已由 request.js 拦截器统一处理
        this.showMask = false
      } finally {
        this.chooseLoading = false
        this.currentChooseIndex = -1
      }
    },

    saveLoginData(data) {
      const token = data.token || ''
      const userInfo = {
        token: data.token,
        tokenHead: data.tokenHead,
        role: data.role,
        userId: data.userId,
        userName: data.userName,
        realName: data.realName,
        profilePicture: data.profilePicture,
        phone: data.phone,
        sex: data.sex,
        email: data.email,
        school: data.school,
        grade: data.grade,
        gradeName: data.gradeName,
        address: data.address,
        institutionId: data.institutionId,
        institutionName: data.institutionName,
        campusId: data.campusId
      }
      setToken(token)
      setUserInfo(userInfo)
      this.$store.commit('user/SET_TOKEN', token)
      this.$store.commit('user/SET_USER_INFO', userInfo)
      this.$store.commit('user/SET_ROLE', data.role ? data.role : '')
    },

    navigateAfterLogin() {
      const role = this.$store.getters['user/role']
      const redirect = this.$route.query.redirect
      if (redirect && redirect !== '/') {
        this.$router.push(redirect)
      } else {
        this.$router.push(role === 'STUDENT' ? '/student/home' : '/home')
      }
    },

    loadRememberedPhone() {
      try {
        const saved = localStorage.getItem(REMEMBER_PHONE_KEY)
        if (saved) {
          const { phone } = JSON.parse(saved)
          this.phoneForm.phone = phone || ''
          this.rememberPhone = true
        }
      } catch {
        // ignore
      }
    },

    toggleRememberPhone() {
      this.rememberPhone = !this.rememberPhone
      if (!this.rememberPhone) {
        localStorage.removeItem(REMEMBER_PHONE_KEY)
      }
    },

    async handleSendCode() {
      if (!this.refreshLoginAccess()) return
      if (this.countdown > 0 || this.sendCodeLoading) return
      if (!this.phoneForm.phone.trim()) {
        this.$message.warning('请输入手机号')
        return
      }
      if (!this.isPhoneValid) {
        this.$message.warning('请输入正确的手机号')
        return
      }
      this.sendCodeLoading = true
      try {
        await sendCode({ phone: this.phoneForm.phone.trim(), type: 1 })
        this.$message.success('验证码已发送')
        this.countdown = 60
        this.countdownTimer = setInterval(() => {
          this.countdown--
          if (this.countdown <= 0) {
            clearInterval(this.countdownTimer)
            this.countdownTimer = null
          }
        }, 1000)
      } catch {
        // ignore
      } finally {
        this.sendCodeLoading = false
      }
    },

    async handleCodeLogin() {
      if (!this.refreshLoginAccess()) return
      if (this.codeLoginLoading) return
      if (!this.hasAgreed) {
        this.$message.warning('请先阅读并同意用户协议和隐私政策')
        return
      }
      if (!this.phoneForm.phone.trim()) {
        this.$message.warning('请输入手机号')
        return
      }
      if (!this.phoneForm.code.trim()) {
        this.$message.warning('请输入验证码')
        return
      }
      this.codeLoginLoading = true
      try {
        const res = await codeLogin({
          phone: this.phoneForm.phone.trim(),
          code: this.phoneForm.code.trim()
        })

        if (this.rememberPhone) {
          localStorage.setItem(REMEMBER_PHONE_KEY, JSON.stringify({
            phone: this.phoneForm.phone.trim()
          }))
        } else {
          localStorage.removeItem(REMEMBER_PHONE_KEY)
        }

        const data = res.data || {}
        const list = Array.isArray(data.eduUserList) ? data.eduUserList : []

        if (list.length > 1) {
          // 多用户：展示身份选择弹窗，token 由用户选择后再保存
          this.eduUserList = list
          this.showMask = true
        } else if (list.length === 1) {
          // 单用户：默认取第一个用户自动登录
          await this.handleChooseLogin(list[0], 0)
        } else {
          // 无用户列表：直接完成登录
          this.saveLoginData(data)
          this.$message.success('登录成功')
          this.navigateAfterLogin()
        }
      } catch {
        // ignore
      } finally {
        this.codeLoginLoading = false
      }
    },

    handleForget() {
      this.$router.push('/forget')
    },
    async openAgreement(type, title) {
      this.agreementTitle = title
      this.agreementContent = ''
      this.showAgreementDialog = true
      this.agreementLoading = true
      const requestId = ++this.agreementRequestId
      try {
        const res = await getAgreement(type)
        if (requestId !== this.agreementRequestId) return
        const config = Array.isArray(res && res.data) ? res.data[0] : res && res.data
        this.agreementContent = config && config.moduleValue ? config.moduleValue : ''
      } catch (e) {
        if (requestId === this.agreementRequestId) {
          this.agreementContent = '协议内容加载失败，请稍后重试。'
        }
      } finally {
        if (requestId === this.agreementRequestId) {
          this.agreementLoading = false
        }
      }
    },
    closeAgreement() {
      this.showAgreementDialog = false
      this.agreementRequestId++
      this.agreementLoading = false
    },
    handlePhoneLogin() {
      this.loginType = '2'
    },
    handleUserLogin() {
      this.loginType = '1'
    },
    handleCodeLoginPath(){
      this.$router.push('/codeLogin')
    }
  }
}
</script>

<style lang="scss" scoped>
.app_container{
  width: 100%;
  min-height: 100vh;
  overflow: hidden;
  box-sizing: border-box;
  color: #1d3654;
  background:
    radial-gradient(ellipse 36% 48% at 38% 31%, rgba(225, 250, 199, 0.7), transparent 76%),
    radial-gradient(ellipse 48% 54% at 30% 88%, rgba(196, 228, 255, 0.82), transparent 76%),
    #fbfdff;
}
.app_container_box{
  width: calc(100% - 140px);
  max-width: 1230px;
  min-height: 100vh;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(450px, 41vw, 570px);
  align-items: center;
  gap: clamp(40px, 5vw, 70px);
  box-sizing: border-box;
}
.app_container_logo{
  display: block;
  width: 140px;
  height: auto;
}
.app_container_mess{
  width: 100%;
  box-sizing: border-box;
}
.login-brand{
  min-width: 0;
  height: 620px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
      align-self: flex-start;
    padding-top: 38px;
    box-sizing: border-box;
}
.login-brand-copy{
  margin-top: 112px;
}
.login-brand-copy h1{
  margin: 0;
  color: #132B48;
  font-size: 36px;
  font-weight: 700;
  letter-spacing: 1px;
  line-height: 1.35;
}
.login-brand-copy p{
  margin: 12px 0 0;
  color: #60768F;
  font-size: 18px;
  line-height: 1.5;
}
.login-brand-bird{
  width: min(390px, 82%);
  height: auto;
  object-fit: contain;
  align-self: center;
  margin-top: 26px;
}
.login-card{
  min-height: 539px;
  padding: 39px 36px 34px;
  border: 1px solid #dce8f3;
  border-radius: 23px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 38px rgba(53, 91, 124, 0.06);
}
.login-card-phone{
  min-height: 539px;
}
.login-agreement{
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 18px;
  color: #8194a9;
  font-size: 13px;
  line-height: 22px;
}
.agreement-checkbox{
  position: relative;
  flex: 0 0 18px;
  width: 18px;
  height: 18px;
  margin: 0 4px 0 0;
  padding: 0;
  border: 1px solid #d8e4ef;
  border-radius: 5px;
  background: #fff;
  cursor: pointer;
}
.agreement-checkbox.checked{
  border-color: #1688f8;
  background: #1688f8;
}
.agreement-checkbox.checked::after{
  position: absolute;
  top: 1px;
  left: 5px;
  width: 5px;
  height: 9px;
  border: solid #fff;
  border-width: 0 2px 2px 0;
  content: '';
  transform: rotate(45deg);
}
.agreement-link{
  padding: 0;
  border: 0;
  background: transparent;
  color: #1688f8;
  font: inherit;
  cursor: pointer;
}
.agreement-link:hover{
  color: #087bea;
}
.agreement-mask{
  position: fixed;
  z-index: 1001;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  background: rgba(22, 41, 62, 0.48);
}
.agreement-dialog{
  display: flex;
  flex-direction: column;
  width: min(760px, 100%);
  max-height: min(760px, 82vh);
  overflow: hidden;
  border: 1px solid #e1eaf2;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 20px 70px rgba(28, 53, 82, 0.2);
}
.agreement-dialog-header{
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid #edf1f5;
}
.agreement-dialog-header h2{
  margin: 0;
  color: #132B48;
  font-size: 20px;
  line-height: 1.4;
}
.agreement-dialog-close{
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #8194a9;
  font-size: 26px;
  line-height: 28px;
  cursor: pointer;
}
.agreement-dialog-close:hover{
  background: #f3f7fb;
  color: #35516f;
}
.agreement-dialog-content,
.agreement-dialog-state{
  overflow: auto;
  padding: 22px 26px 28px;
  color: #526982;
  font-size: 14px;
  line-height: 1.8;
}
.agreement-dialog-state{
  text-align: center;
}
.agreement-dialog-content ::v-deep img{
  max-width: 100%;
  height: auto;
}
.agreement-dialog-content ::v-deep table{
  max-width: 100%;
  border-collapse: collapse;
}
.login-card-head h2{
  margin: 0;
  color: #132B48;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.35;
}
.login-card-head p{
  margin: 5px 0 0;
  color: #60768F;
  font-size: 15px;
  line-height: 1.5;
}
.login-tabs{
  display: flex;
  margin-top: 20px;
  border-bottom: 1px solid #dce6f0;
}
.login-tabs button{
  position: relative;
  flex: 1;
  height: 48px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #60768F;
  font: inherit;
  font-size: 16px;
  cursor: pointer;
  transition: color 0.2s ease;
}
.login-tabs button.active{
  color: #168BFF;
  font-weight: 600;
}
.login-tabs button.active::after{
  position: absolute;
  bottom: -1px;
  left: 50%;
  width: 38px;
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: #168BFF;
  content: '';
  transform: translateX(-50%);
}
.login-form{
  margin-top: 25px;
}
.login-fields{
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.login-field{
  display: block;
  min-width: 0;
  color: #132B48;
  font-size: 15px;
  font-weight: 600;
}
.login-field > span{
  display: block;
  margin-bottom: 9px;
  line-height: 20px;
}
.app_container_login_notice{
  margin-top: 28px;
  font-size: 16px;
  line-height: 24px;
  color: #536b83;
  text-align: center;
}
.app_container_mess_top_input{
  width: 100%;
  display: flex;
  align-items: center;
  height: 50px;
  padding: 0 15px;
  box-sizing: border-box;
  border: 1px solid #d9e6f2;
  border-radius: 9px;
  background: #fff;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.app_container_mess_top_input:focus-within{
  border-color: #70b5ff;
  box-shadow: 0 0 0 3px rgba(22, 136, 248, 0.08);
}
.app_container_mess_top_input_input{
  flex: 1;
  width: 0;
}
.app_container_mess_top_input_input input{
  width: 100%;
  height: 46px;
  padding: 0;
  outline: none;
  font-weight: 400;
  font-size: 15px;
  color: #354c65;
  border: none !important;
  background: transparent !important;
  box-sizing: border-box;
}
.app_container_mess_top_input_input_icon{
  width: 20px;
  height: 16px;
}
.phone-code-row{
  display: flex;
  align-items: center;
  gap: 18px;
}
.phone-code-input{
  flex: 1;
  min-width: 0;
}
.app_container_mess_tips{
  margin-top: 17px;
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.app_container_mess_tips_left{
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}
.app_container_mess_tips_left_icon{
  width: 16px;
  height: 16px; 
}
.app_container_mess_tips_left_text{
  font-weight: 400;
  font-size: 14px;
  color: #8194a9;
}
.app_container_mess_tips_right{
  font-weight: 400;
  font-size: 14px;
  color: #168BFF;
cursor: pointer;
}
.app_container_mess_btn{
  margin-top: 27px;
  width: 100%;
  height: 50px;
  background: #168BFF;
  border-radius: 9px;
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 16px;
  color: #FFFFFF;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.2s, opacity 0.2s;
  &:hover {
    background: #087bea;
  }
  &:active {
    opacity: 0.85;
  }
  &.btn-disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
}
.app_container_mess_last{
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
  align-items: center;
}
.app_container_mess_last_left{
  font-weight: 400;
font-size: 14px;
cursor: pointer;
color: #0049FF;
}
.app_container_mess_last_right{
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  font-weight: 400;
font-size: 14px;
color: #0049FF;
}
.app_container_mess_last_right_sx{
  width: 1px;
height: 16px;
background: #D9D9D9;
}
.code_box{
  flex: 0 0 112px;
  width: 112px;
  height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #168BFF;
  font: inherit;
  font-size: 14px;
  white-space: nowrap;
  cursor: pointer;
}
.code_box_active{
  color: #168BFF !important;
}
.pwd-toggle{
  flex: 0 0 auto;
  cursor: pointer;
  &:hover {
    opacity: 0.7;
  }
}
.app_container_box_notice{
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}

.mask{
  width: 100%;
  height: 100%;
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(51, 51, 51, 0.60);
}
.mask_con{
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
}
.mask_con_con{
  width: 406px;
background: #FFFFFF;
border-radius: 16px 16px 16px 16px;
position: relative;
padding: 18px 16px 31px 16px;
box-sizing: border-box;
}
.mask_con_con_top{
  font-weight: bold;
font-size: 16px;
color: #333333;
}
.mask_con_con_list{
  width: 100%;
  margin-top: 17px;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 16px;
}
.mask_con_con_list_detail{
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 9px;
  padding: 13px 18px 13px 16px;
  box-sizing: border-box;
  background: #F3F4F8;
  border-radius: 8px 8px 8px 8px;
  cursor: pointer;
  transition: background 0.2s;
  &:hover {
    background: #E0E6FF;
  }
}
.mask_con_con_list_detail_img{
  width: 56px;
  height: 56px;
  border-radius: 50%;
}
.mask_con_con_list_detail_mess{
  flex: 1;
  width: 0;
}
.mask_con_con_list_detail_btn{
  font-weight: bold;
font-size: 16px;
color: #0049FF;
cursor: pointer;
}
.mask_con_con_list_detail_mess_name{
  font-weight: bold;
  word-break: break-all;
  line-height: 22px;
font-size: 16px;
color: #333333;
}
.mask_con_con_list_detail_mess_last{
  margin-top: 11px;
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;
}
.mask_con_con_list_detail_mess_last_tag{
  width: 39px;
height: 21px;
background: #CAD9FF;
border-radius: 4px 4px 4px 4px;
font-size: 12px;
color: #0049FF;
display: flex;
justify-content: center;
align-items: center;
}
.mask_con_con_list_detail_mess_last_tag2{
  width: 39px;
height: 21px;
background: #CEFFD3;
border-radius: 4px 4px 4px 4px;
font-size: 12px;
color: #11B623;
display: flex;
justify-content: center;
align-items: center;
}
.mask_con_con_list_detail_mess_last_name{
  font-weight: 400;
font-size: 14px;
color: #666666;
word-break: break-all;
line-height: 22px;
}
.mask_con_con_top_close{
  cursor: pointer;
  position: absolute;
  right: 20px;
  top: 20px;
  width: 14px;
  height: 14px;
  &:hover {
    opacity: 0.7;
  }
}
.pwd-toggle {
  cursor: pointer;
  &:hover {
    opacity: 0.7;
  }
}
.item-loading {
  opacity: 0.7;
  pointer-events: none;
}

::placeholder { /* 标准语法 */
    color: #999!important;
    font-size: 14px!important;
}

/* Chrome/Safari/Edge */
::-webkit-input-placeholder {
     color: #999!important;
    font-size: 14px!important;
}

/* Firefox 4-18 */
:-moz-placeholder {
     color: #999!important;
    font-size: 14px!important;
}

/* Firefox 19+ */
::-moz-placeholder {
    color: #999!important;
    font-size: 14px!important;
}

/* IE 10-11 */
:-ms-input-placeholder {
    color: #999!important;
    font-size: 14px!important;
}

.code_box{
  flex: 0 0 112px;
  width: 112px;
  height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  font-weight: 400;
  font-size: 14px;
  color: #168BFF;
  display: flex;
  justify-content: center;
  align-items: center;
  white-space: nowrap;
  cursor: pointer;
}
.code_box_active{
  color: #168BFF !important;
}

.inviteCode_box{
  width: 406px;
  height: 287px;
  border-radius: 16px;
  background: #F3F4F8;
  position: relative;
}
.inviteCode_box_title{
  width: 100%;
  height: 48px;
  text-align: center;
  padding-top: 18px;
  box-sizing: border-box;
  font-weight: bold;
font-size: 16px;
color: #333333;
background: #ffffff;
border-radius: 16px 16px 0 0;
}
.inviteCode_box_con{
  width: 100%;
  padding: 16px 11px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 16px;
}
.inviteCode_box_con_input{
  width: 100%;
  height: 56px;
background: #FFFFFF;
border-radius: 8px 8px 8px 8px;
}
.inviteCode_box_con_input input{
  width: 100%;
  height: 100%;
  padding: 0 13px;
  box-sizing: border-box;
  font-size: 16px;
color: #333333;
}
.inviteCode_box_btn{
  width: 226px;
  height: 44px;
  margin: 11px auto 0;
  background: #0049FF;
  border-radius: 8px;
  display: flex;
  justify-content: center;
  align-items: center; 
  font-weight: bold;
  cursor: pointer;
font-size: 16px;
color: #FFFFFF;
}

@media (max-width: 1020px){
  .app_container{
    overflow: auto;
  }
  .app_container_box{
    width: calc(100% - 40px);
    max-width: 560px;
    min-height: 100vh;
    padding: 28px 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 24px;
  }
  .login-brand{
    height: auto;
    min-height: 74px;
    display: grid;
    grid-template-columns: 130px minmax(0, 1fr);
    align-items: center;
    column-gap: 20px;
  }
  .app_container_logo{
    width: 130px;
  }
  .login-brand-copy{
    margin: 0;
  }
  .login-brand-copy h1{
    font-size: 25px;
  }
  .login-brand-copy p{
    margin-top: 4px;
    font-size: 14px;
  }
  .login-brand-bird{
    display: none;
  }
  .login-card,
  .login-card-phone{
    min-height: 0;
    padding: 32px;
  }
  .app_container_box_notice{
    align-items: center;
    justify-content: center;
  }
}

@media (max-width: 520px){
  .app_container_box{
    width: calc(100% - 32px);
    padding: 22px 0;
  }
  .login-brand{
    grid-template-columns: 100px minmax(0, 1fr);
    column-gap: 14px;
  }
  .app_container_logo{
    width: 100px;
  }
  .login-brand-copy h1{
    font-size: 21px;
  }
  .login-brand-copy p{
    font-size: 12px;
  }
  .login-card{
    padding: 26px 22px 28px;
    border-radius: 18px;
  }
  .login-card-head h2{
    font-size: 25px;
  }
  .login-tabs{
    margin-top: 16px;
  }
  .login-form{
    margin-top: 22px;
  }
  .phone-code-row{
    gap: 8px;
  }
  .code_box{
    flex-basis: 98px;
    width: 98px;
    font-size: 13px;
  }
}
</style>
