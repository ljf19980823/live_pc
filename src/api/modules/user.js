import { get, post, put } from '@/utils/request'

/**
 * 用户相关接口
 */

// 账号密码登录
export const login = data => post('/user/login', data , { skipAuthorization: true })

// SSO 账号密码登录
export const ssoLogin = data => post('/edu/sso/login', data)

// SSO 多用户选择登录
export const chooseLogin = data => post('/edu/sso/chooseLogin', data )

// 发送手机验证码
export const sendCode = data => post('/edu/sso/sendCode', data)

// 手机验证码登录
export const codeLogin = data => post('/edu/sso/codeLogin', data , { skipAuthorization: true })

// 访客发送直播验证码
export const visitorSendCode = data => post('/edu/live/visitor/sendCode', data, { skipAuthorization: true })

// 访客登录前查询是否需要验证码
export const visitorCaptchaRequired = liveId =>
  get(`/edu/live/visitor/captcha-required/${encodeURIComponent(liveId)}`, {}, { skipAuthorization: true })

// 访客验证码登录
export const visitorLogin = data => post('/edu/live/visitor/login', data, { skipAuthorization: true })

// 手机号验证码登录
export const loginByPhone = data => post('/user/login/phone', data, { skipAuthorization: true })

// 退出登录
export const logout = () => post('/edu/sso/logout')

// 获取验证码
export const getSmsCode = data => post('/user/sms/code', data)

// 获取当前用户信息
export const getUserInfo = config => get('/edu/sso/info', {}, config)

// 更新用户信息
export const updateUserInfo = data => put('/user/info', data)

// 修改密码
export const changePassword = data => put('/user/password', data)

// 重置密码
export const resetPassword = data => post('/edu/sso/resetPassword', data)

// 刷新 Token
export const refreshToken = data => post('/user/token/refresh', data)
