export const SIGNUP_RESEND_COOLDOWN_SECONDS = 60

const EMAIL_PROVIDER_URLS = new Map([
  ['gmail.com', 'https://mail.google.com/'],
  ['googlemail.com', 'https://mail.google.com/'],
  ['outlook.com', 'https://outlook.live.com/mail/'],
  ['hotmail.com', 'https://outlook.live.com/mail/'],
  ['live.com', 'https://outlook.live.com/mail/'],
  ['yahoo.com', 'https://mail.yahoo.com/'],
  ['icloud.com', 'https://www.icloud.com/mail/'],
  ['proton.me', 'https://mail.proton.me/'],
  ['protonmail.com', 'https://mail.proton.me/']
])

export function getSignupConfirmationDetails(data, error) {
  const user = data?.user
  if (error || data?.session || !user?.id || !user.email || !user.confirmation_sent_at || user.confirmed_at || user.email_confirmed_at) return null
  return { email: user.email, sentAt: user.confirmation_sent_at }
}

export function getEmailProviderUrl(email) {
  const domain = String(email || '').trim().toLowerCase().split('@').pop()
  return EMAIL_PROVIDER_URLS.get(domain) || null
}

export function getEmailResendFeedback(error) {
  const code = String(error?.code || '').toLowerCase()
  const message = String(error?.message || '').toLowerCase()
  const rateLimited = Number(error?.status) === 429
    || code.includes('rate_limit')
    || code.includes('rate-limit')
    || message.includes('rate limit')
    || message.includes('too many')

  return {
    rateLimited,
    message: rateLimited
      ? 'Email sending is temporarily rate-limited. Please wait one minute before trying again.'
      : 'We could not resend the verification email. Check your connection and try again.'
  }
}

export function getSignupResendCooldownSeconds(sentAt, now = Date.now()) {
  const sentTime = Date.parse(sentAt)
  if (!Number.isFinite(sentTime)) return 0
  return Math.max(0, Math.ceil((sentTime + SIGNUP_RESEND_COOLDOWN_SECONDS * 1000 - now) / 1000))
}

export function getOrderSuccessDetails(data) {
  if (!data?.id || !data?.order_number) return null
  return { orderNumber: String(data.order_number) }
}
