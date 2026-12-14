import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  ARCADIA_WHATSAPP_ORDER_NUMBER,
  buildWhatsAppOrderShareUrl
} from '../src/order-sharing.js'

test('WhatsApp order link has Arcadia number, encoded order details, and delivery destination', () => {
  const url = new URL(buildWhatsAppOrderShareUrl({
    orderNumber: 'ARC-2026-001',
    items: [
      { product_name: 'iPhone 17 Pro', quantity: 2 },
      { product_name: 'USB-C Cable', quantity: 1 }
    ],
    total: 1250000,
    deliveryMethod: 'delivery',
    deliveryCity: 'Jos',
    deliveryState: 'Plateau',
    deliveryAddress: '12 Market Road & Suite 4'
  }))
  const message = url.searchParams.get('text')

  assert.equal(ARCADIA_WHATSAPP_ORDER_NUMBER, '2348020376702')
  assert.equal(url.origin + url.pathname, `https://wa.me/${ARCADIA_WHATSAPP_ORDER_NUMBER}`)
  assert.ok(message.includes('Order reference: ARC-2026-001'))
  assert.ok(message.includes('- iPhone 17 Pro × 2'))
  assert.ok(message.includes('- USB-C Cable × 1'))
  assert.ok(message.includes('Order total: ₦ 1,250,000.00'))
  assert.ok(message.includes('Fulfilment: Delivery to Jos, Plateau.'))
  assert.ok(message.includes('Delivery address: 12 Market Road & Suite 4'))
  assert.ok(message.includes('Please confirm receipt'))
  assert.ok(url.href.includes(encodeURIComponent('12 Market Road & Suite 4')))
})

test('WhatsApp order link includes pickup and falls back to cart snapshot items', () => {
  const url = new URL(buildWhatsAppOrderShareUrl({
    orderNumber: 'ARC-2026-002',
    items: [],
    whatsappItems: [{ name: 'Tablet', quantity: 1 }],
    total: 50000,
    deliveryMethod: 'pickup'
  }))
  const message = url.searchParams.get('text')

  assert.ok(message.includes('- Tablet × 1'))
  assert.ok(message.includes('Fulfilment: Store pickup.'))
  assert.ok(!message.includes('Delivery address:'))
})

test('order confirmation exposes sharing only after the order RPC succeeds', async () => {
  const app = await readFile(new URL('../script.js', import.meta.url), 'utf8')
  const orderRpc = app.indexOf('const data = await placeArcadiaOrder(supabase')
  const successRender = app.indexOf('renderOrderConfirmation(order)', orderRpc)

  assert.ok(orderRpc >= 0)
  assert.ok(successRender > orderRpc)
  assert.match(app, /buildWhatsAppOrderShareUrl\(order\)/)
  assert.match(app, /SHARE ORDER VIA WHATSAPP/)
  assert.match(app, /href="\$\{escapeHtml\(whatsappUrl\)\}" target="_blank" rel="noopener noreferrer"/)
  assert.match(app, /whatsappItems: cart\.map\(\(item\) => \(\{ name: item\.name, quantity: item\.quantity \}\)\)/)
})
