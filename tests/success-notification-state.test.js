import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  getEmailProviderUrl,
  getEmailResendFeedback,
  getOrderSuccessDetails,
  getSignupConfirmationDetails,
  getSignupResendCooldownSeconds,
  SIGNUP_RESEND_COOLDOWN_SECONDS
} from '../src/success-notification-state.js'

const app = await readFile(new URL('../script.js', import.meta.url), 'utf8')
const styles = await readFile(new URL('../styles.css', import.meta.url), 'utf8')

const unconfirmedUser = {
  id: 'customer-1',
  email: 'owner@gmail.com',
  confirmation_sent_at: '2026-12-13T12:00:00.000Z'
}

test('email confirmation appears only after a successful unconfirmed signup response', () => {
  assert.deepEqual(getSignupConfirmationDetails({ user: unconfirmedUser, session: null }, null), {
    email: 'owner@gmail.com',
    sentAt: unconfirmedUser.confirmation_sent_at
  })
  assert.equal(getSignupConfirmationDetails(null, new Error('signup failed')), null)
  assert.equal(getSignupConfirmationDetails({ user: unconfirmedUser, session: { access_token: 'redacted' } }, null), null)
  assert.equal(getSignupConfirmationDetails({ user: { ...unconfirmedUser, confirmation_sent_at: undefined }, session: null }, null), null)
  assert.equal(getSignupConfirmationDetails({ user: { ...unconfirmedUser, confirmed_at: '2026-12-13T12:01:00Z' }, session: null }, null), null)
  assert.equal(getSignupConfirmationDetails({ user: { ...unconfirmedUser, email_confirmed_at: '2026-12-13T12:01:00Z' }, session: null }, null), null)
})

test('resend errors distinguish rate limits from other failures', () => {
  assert.deepEqual(getEmailResendFeedback({ status: 429 }), {
    rateLimited: true,
    message: 'Email sending is temporarily rate-limited. Please wait one minute before trying again.'
  })
  assert.equal(getEmailResendFeedback({ code: 'over_email_send_rate_limit' }).rateLimited, true)
  assert.equal(getEmailResendFeedback(new Error('offline')).rateLimited, false)
})

test('resend cooldown honors the Supabase confirmation timestamp', () => {
  const now = Date.parse('2026-12-13T12:00:00.000Z')
  assert.equal(getSignupResendCooldownSeconds(unconfirmedUser.confirmation_sent_at, now), SIGNUP_RESEND_COOLDOWN_SECONDS)
  assert.equal(getSignupResendCooldownSeconds(unconfirmedUser.confirmation_sent_at, now + 61_000), 0)
  assert.equal(getSignupResendCooldownSeconds('invalid timestamp', now), 0)
})

test('email inbox links are limited to known providers', () => {
  assert.equal(getEmailProviderUrl('owner@gmail.com'), 'https://mail.google.com/')
  assert.equal(getEmailProviderUrl('owner@unknown.example'), null)
})

test('order success details require a backend order ID and actual order number', () => {
  assert.deepEqual(getOrderSuccessDetails({ id: 'order-1', order_number: 'ARC-2026-100' }), {
    orderNumber: 'ARC-2026-100'
  })
  assert.equal(getOrderSuccessDetails({ id: 'order-1' }), null)
  assert.equal(getOrderSuccessDetails(null), null)
})

test('signup and order dialogs are wired only after their successful backend responses', () => {
  const signupRequest = app.indexOf('supabase.auth.signUp({')
  const signupConfirmationCheck = app.indexOf('getSignupConfirmationDetails(data, error)', signupRequest)
  const signupDialog = app.indexOf('showEmailConfirmationModal(confirmationDetails)', signupConfirmationCheck)
  const orderRequest = app.indexOf('await placeArcadiaOrder(supabase, {')
  const orderDetails = app.indexOf('getOrderSuccessDetails(data)', orderRequest)
  const orderDialog = app.indexOf('showOrderSuccessModal(orderSuccess.orderNumber)', orderDetails)

  assert.ok(signupRequest >= 0 && signupConfirmationCheck > signupRequest && signupDialog > signupConfirmationCheck)
  assert.ok(orderRequest >= 0 && orderDetails > orderRequest && orderDialog > orderDetails)
  assert.match(app, /if \(error\) throw error;\s*const confirmationDetails/)
})

test('success dialogs contain the approved copy, actions, and reduced-motion support', () => {
  for (const text of [
    'CHECK YOUR EMAIL!',
    "We've sent a verification link to your email address. Please check your inbox and confirm your account to continue.",
    'Open Email',
    'Resend Email',
    'ORDER PLACED SUCCESSFULLY!',
    'Thank you for shopping with ARCADIA MOBILE. Your order has been received and is being processed.',
    'VIEW MY ORDER',
    'CONTINUE SHOPPING'
  ]) {
    assert.ok(app.includes(text), `Expected success dialog copy/action: ${text}`)
  }
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/)
})
