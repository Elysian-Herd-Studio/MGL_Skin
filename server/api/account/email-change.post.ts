export default defineEventHandler(async (event) => {
  const current = await requireCurrentUser(event)
  enforceRateLimit(event, 'email-change', 5, 60 * 60, String(current.id))

  const body = await readBody<{ email?: unknown, password?: unknown }>(event)
  const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!isValidEmail(email) || email.length > 254) {
    throw createError({ statusCode: 400, statusMessage: '请输入有效的邮箱地址', data: { code: 'INVALID_EMAIL' } })
  }
  if (email === current.email) {
    throw createError({ statusCode: 400, statusMessage: '新邮箱与当前邮箱相同', data: { code: 'EMAIL_UNCHANGED' } })
  }
  if (!password || !await verifyPassword(current.passwordHash, password)) {
    throw createError({ statusCode: 401, statusMessage: '当前密码不正确', data: { code: 'INVALID_PASSWORD' } })
  }
  if (await findUserByEmail(email)) {
    throw createError({ statusCode: 409, statusMessage: '该邮箱已被其他账号使用', data: { code: 'EMAIL_TAKEN' } })
  }

  const token = await createEmailChangeToken(current.id, email)
  try {
    await sendEmailChangeEmail({ username: current.username, email }, token)
  } catch (cause) {
    await clearTokens(current.id, 'email_verify')
    throw cause
  }

  return { message: `确认邮件已发送至 ${email}` }
})
