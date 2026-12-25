import { isValidEmail, normalizeEmail } from '../../../shared/utils/validation'

export default defineEventHandler(async (event) => {
  enforceRateLimit(event, 'verify-email', 30, 60 * 60)

  const body = await readBody<{ token?: string }>(event)
  const token = String(body?.token ?? '')

  const result = await consumeToken(token, 'email_verify')

  if (!result.ok) {
    const emailChangeExpired = result.reason === 'expired' && Boolean(result.targetEmail)
    throw createError({
      statusCode: result.reason === 'expired' ? 410 : 400,
      statusMessage: emailChangeExpired
        ? '邮箱更换确认邮件已过期，请返回设置重新发送'
        : result.reason === 'expired' ? '验证链接已过期，请重新发送' : '验证链接无效',
      data: { code: emailChangeExpired ? 'EMAIL_CHANGE_TOKEN_EXPIRED' : result.reason === 'expired' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN' }
    })
  }

  if (result.targetEmail) {
    const email = normalizeEmail(result.targetEmail)
    if (!isValidEmail(email) || email.length > 254) {
      throw createError({ statusCode: 400, statusMessage: '邮箱更换链接无效', data: { code: 'INVALID_TOKEN' } })
    }
    if (!await setUserEmail(result.userId, email)) {
      throw createError({ statusCode: 409, statusMessage: '该邮箱已被其他账号使用', data: { code: 'EMAIL_TAKEN' } })
    }
    const session = await getUserSession(event)
    if (session.user?.id === result.userId) await refreshProfileSession(event)
    return { ok: true, emailChanged: true }
  }

  await setUserEmailVerified(result.userId, true)

  return { ok: true, emailChanged: false }
})
