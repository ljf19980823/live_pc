<template>
  <div class="app_container">
    <main class="reset-shell">
      <section class="login-brand" aria-label="Learn InClass">
        <img src="@/assets/images/login/newIcon.png" class="app_container_logo" alt="Learn InClass">
        <div class="login-brand-copy">
          <h1>让课堂生动发生</h1>
          <p>连接每一次教与学</p>
        </div>
        <img src="@/assets/images/login/newBird.png" class="login-brand-bird" alt="">
      </section>

      <section class="reset-card" :class="`step-${currentStep}`">
        <button type="button" class="back_box_box" @click="handleBack">返回登录</button>

        <div class="reset-steps" aria-label="找回密码进度">
          <div
            v-for="(step, index) in resetSteps"
            :key="step"
            class="reset-step"
            :class="{ 'is-current': Number(currentStep) === index + 1 }"
          >
            <span class="reset-step-line" :class="{ 'is-complete': Number(currentStep) > index }" />
            <span>{{ index + 1 }} {{ step }}</span>
          </div>
        </div>

        <!-- 第一步：验证手机号 -->
        <div v-if="currentStep === '1'" class="reset-form">
          <h2 class="reset-title">找回密码</h2>
          <p class="reset-subtitle">验证账号绑定的手机号</p>
          <label class="reset-field">
            <span>绑定手机号</span>
            <el-input v-model="phone" maxlength="11" placeholder="请输入手机号" />
          </label>
          <p class="reset-helper">我们将向此手机号发送短信验证码。</p>
          <button
            type="button"
            class="reset-submit"
            :class="{ 'is-active': isPhoneValid }"
            @click="handleNextOne"
          >获取验证码</button>
        </div>

        <!-- 第二步：输入验证码 -->
        <div v-if="currentStep === '2'" class="reset-form">
          <h2 class="reset-title">输入验证码</h2>
          <p class="reset-subtitle">验证码已发送至 {{ maskedPhone }}</p>
          <label class="reset-field">
            <span>短信验证码</span>
            <el-input v-model="code" placeholder="请输入 6 位验证码" />
          </label>
          <div class="reset-code-actions">
            <button
              type="button"
              class="reset-resend"
              :class="{ 'is-active': countdown === 0 }"
              @click="handleSendCode"
            >{{ countdown > 0 ? `${countdown}s 后重发` : '获取验证码' }}</button>
            <span>请查收手机短信</span>
          </div>
          <button
            type="button"
            class="reset-submit"
            :class="{ 'is-active': code.length > 0 }"
            @click="handleNextTwo"
          >下一步</button>
        </div>

        <!-- 第三步：设置新密码 -->
        <div v-if="currentStep === '3'" class="reset-form">
          <h2 class="reset-title">设置新密码</h2>
          <p class="reset-subtitle">8–20 位，包含数字和大小写字母</p>
          <label class="reset-field">
            <span>新密码</span>
            <el-input
              v-model="newPassword"
              type="password"
              show-password
              placeholder="请输入新密码"
            />
          </label>
          <label class="reset-field reset-field-confirm">
            <span>确认新密码</span>
            <el-input
              v-model="newPassword2"
              type="password"
              show-password
              placeholder="请再次输入新密码"
            />
          </label>
          <button
            type="button"
            class="reset-submit"
            :class="{
              'is-active': isPasswordValid && newPassword === newPassword2 && newPassword2.length > 0,
              'is-loading': resetLoading
            }"
            @click="!resetLoading && handleResetPassword()"
          >
            <i v-if="resetLoading" class="el-icon-loading" />
            {{ resetLoading ? '提交中...' : '完成重置' }}
          </button>
        </div>
      </section>
    </main>
  </div>
</template>
<script>
import { sendCode, resetPassword } from '@/api/modules/user'
export default {
    data() {
        return {
            phone:'',
            code:'',
            currentStep:"1",
            resetSteps: ['验证手机号', '输入验证码', '设置新密码'],
            newPassword:"",
            newPassword2:'',
            countdown: 0,
            countdownTimer: null,
            resetLoading: false
        }
    },
    computed: {
        isPhoneValid() {
            return /^1[3-9]\d{9}$/.test(this.phone)
        },
        maskedPhone() {
            if (this.phone.length === 11) {
                return this.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')
            }
            return this.phone
        },
        isPasswordValid() {
            return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d!@#$%^&*]{8,20}$/.test(this.newPassword)
        }
    },
    beforeDestroy() {
        if (this.countdownTimer) {
            clearInterval(this.countdownTimer)
        }
    },
    methods:{
        handleBack(){
            this.$router.back()
        },
        handleNextOne(){
            if (!this.isPhoneValid) {
                this.$message.warning('请输入正确的手机号')
                return
            }
            this.currentStep = '2'
            this.handleSendCode()
        },
        async handleSendCode() {
            if (this.countdown > 0) return
            try {
                await sendCode({ phone: this.phone, type: 2 })
                this.$message.success('验证码已发送')
                this.countdown = 60
                this.countdownTimer = setInterval(() => {
                    this.countdown--
                    if (this.countdown <= 0) {
                        clearInterval(this.countdownTimer)
                        this.countdownTimer = null
                    }
                }, 1000)
            } catch (e) {
                this.$message.error(e.message || '验证码发送失败，请重试')
            }
        },
        handleNextTwo(){
            if (!this.code) {
                this.$message.warning('请输入验证码')
                return
            }
            this.currentStep = '3'
        },
        async handleResetPassword(){
            if (!this.isPasswordValid) {
                this.$message.warning('密码需至少8位，且包含数字、大写字母和小写字母')
                return
            }
            if (this.newPassword !== this.newPassword2) {
                this.$message.warning('两次输入的密码不一致')
                return
            }
            if (this.resetLoading) return
            this.resetLoading = true
            try {
                await resetPassword({
                    phone: this.phone,
                    code: this.code,
                    newPassword: this.newPassword
                })
                this.$message.success('密码重置成功')
                this.$router.push('/login')
            } catch (e) {
                console.log(e)
            } finally {
                this.resetLoading = false
            }
        }
    }
}
</script>
<style lang="scss" scoped>
.app_container{
  width: 100%;
  min-height: 100vh;
  overflow-x: hidden;
  overflow-y: auto;
  box-sizing: border-box;
  color: #1d3654;
  background:
    radial-gradient(ellipse 36% 48% at 38% 31%, rgba(225, 250, 199, 0.7), transparent 76%),
    radial-gradient(ellipse 48% 54% at 30% 88%, rgba(196, 228, 255, 0.82), transparent 76%),
    #fbfdff;
}
.reset-shell{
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
.login-brand{
  min-width: 0;
  height: 620px;
  align-self: start;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  padding-top: 38px;
  box-sizing: border-box;
}
.app_container_logo{
  display: block;
  width: 140px;
  height: auto;
}
.login-brand-copy{
  margin-top: 112px;
}
.login-brand-copy h1{
  margin: 0;
  color: #183451;
  font-size: 36px;
  font-weight: 700;
  letter-spacing: 1px;
  line-height: 1.35;
}
.login-brand-copy p{
  margin: 12px 0 0;
  color: #7d91a8;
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
.reset-card{
  min-height: 464px;
  padding: 38px 40px 67px;
  border: 1px solid #dce8f3;
  border-radius: 23px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 12px 38px rgba(53, 91, 124, 0.06);
  box-sizing: border-box;
}
.reset-card.step-2{
  min-height: 483px;
}
.reset-card.step-3{
  min-height: 520px;
}
.back_box_box{
  display: inline-flex;
  align-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: #168BFF;
  font: inherit;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

.back_box_box:hover{
  color: #087bea;
}
.reset-steps{
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 34px;
}
.reset-step{
  min-width: 0;
  color: #8294a8;
  font-size: 14px;
  white-space: nowrap;
}
.reset-step-line{
  display: block;
  width: 100%;
  height: 3px;
  margin-bottom: 12px;
  border-radius: 3px;
  background: #DCE7F1;
}
.reset-step-line.is-complete{
  background: #168BFF;
}
.reset-step.is-current{
  color: #168BFF;
  font-weight: 600;
}
.reset-form{
  margin-top: 24px;
}
.step-2 .reset-form{
  margin-top: 24px;
}
.reset-title{
  margin: 0;
  color: #132B48;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.35;
}
.reset-subtitle{
  margin: 5px 0 0;
  color: #60768F;
  font-size: 14px;
  line-height: 1.5;
}
.step-2 .reset-subtitle{
  margin-top: 15px;
}
.reset-field{
  display: block;
  margin-top: 24px;
  color: #132B48;
  font-size: 15px;
  font-weight: 600;
}
.step-2 .reset-field{
  margin-top: 24px;
}
.reset-field > span{
  display: block;
  margin-bottom: 10px;
  line-height: 20px;
}
.reset-field-confirm{
  margin-top: 20px;
}
.reset-helper{
  margin: 12px 0 0;
  color: #60768F;
  font-size: 14px;
  line-height: 1.5;
}
::v-deep .el-input{
  width: 100%;
}
::v-deep .el-input__inner{
  height: 46px !important;
  padding: 0 17px;
  border: 1px solid #d9e6f2 !important;
  border-radius: 10px !important;
  background: #fff !important;
  color: #354c65;
  font-size: 15px;
  line-height: 58px !important;
  transition: border-color 0.2s, box-shadow 0.2s;
}
::v-deep .el-input__inner:focus{
  border-color: #70b5ff !important;
  box-shadow: 0 0 0 3px rgba(22, 136, 248, 0.08);
}
::v-deep .el-input__inner::placeholder{
  color: #a0adbb;
}
::v-deep .el-input__suffix{
  right: 12px;
}
.reset-submit{
  width: 100%;
  height: 46px;
  margin-top: 28px;
  border: 0;
  border-radius: 9px;
  background: #c9e1fb;
  color: #fff;
  font: inherit;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s, opacity 0.2s;
}
.reset-submit.is-active{
  background: #168BFF;
}
.reset-submit.is-active:hover{
  background: #087bea;
}
.reset-submit.is-loading{
  cursor: not-allowed;
  opacity: 0.7;
}
.reset-submit:disabled{
  pointer-events: none;
}
.reset-submit .el-icon-loading{
  margin-right: 6px;
  font-size: 16px;
}
.reset-code-actions{
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 16px;
  color: #60768F;
  font-size: 14px;
}
.step-2 ::v-deep .el-input__inner{
  height: 46px !important;
  line-height: 46px !important;
}
.step-2 .reset-code-actions{
  margin-top: 12px;
}
.reset-resend{
  min-width: 166px;
  height: 46px;
  padding: 0 16px;
  border: 0;
  border-radius: 9px;
  background: #f1f6fb;
  color: #7d91a8;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.reset-resend.is-active{
  color: #168BFF;
}
.reset-form .reset-code-actions + .reset-submit{
  margin-top: 24px;
}

@media (max-width: 1020px){
  .app_container{
    overflow: auto;
  }
  .reset-shell{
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
  .reset-card,
  .reset-card.step-2,
  .reset-card.step-3{
    min-height: 0;
    padding: 32px;
  }
  .reset-steps{
    margin-top: 24px;
  }
  .reset-form,
  .step-2 .reset-form{
    margin-top: 30px;
  }
  .step-2 .reset-subtitle{
    margin-top: 5px;
  }
  .step-2 .reset-field{
    margin-top: 30px;
  }
  .step-2 ::v-deep .el-input__inner{
    height: 58px !important;
    line-height: 58px !important;
  }
  .step-2 .reset-code-actions{
    margin-top: 16px;
  }
  .step-2 .reset-resend{
    min-width: 112px;
    height: 48px;
  }
  .step-2 .reset-form .reset-code-actions + .reset-submit{
    margin-top: 30px;
  }
  .reset-helper{
    margin-top: 16px;
  }
  .reset-submit,
  .reset-form .reset-code-actions + .reset-submit{
    margin-top: 28px;
  }
  .reset-field-confirm{
    margin-top: 20px;
  }
}

@media (max-width: 520px){
  .reset-shell{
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
  .reset-card,
  .reset-card.step-2,
  .reset-card.step-3{
    padding: 26px 22px 28px;
    border-radius: 18px;
  }
  .reset-steps{
    gap: 8px;
    margin-top: 24px;
  }
  .reset-step{
    font-size: 12px;
  }
  .reset-form{
    margin-top: 30px;
  }
  .reset-title{
    font-size: 26px;
  }
  .reset-code-actions{
    gap: 10px;
    font-size: 12px;
  }
  .reset-resend{
    min-width: 112px;
    padding: 0 10px;
    font-size: 13px;
  }
}
</style>
