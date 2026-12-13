import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadOwnedOrderAndItems } from '../supabase/functions/send-order-notification/order-data.js'

function createMockClient(orders, itemsByOrderId) {
  const calls = []

  return {
    calls,
    from(table) {
      const filters = []
      const query = {
        select() { return this },
        eq(column, value) { filters.push([column, value]); return this },
        order() { return this },
        maybeSingle() {
          const rows = orders.filter((row) => filters.every(([column, value]) => row[column] === value))
          calls.push({ table, filters: [...filters] })
          return Promise.resolve({ data: rows[0] || null, error: rows.length > 1 ? new Error('multiple rows') : null })
        },
        then(resolve, reject) {
          const orderId = filters.find(([column]) => column === 'order_id')?.[1]
          calls.push({ table, filters: [...filters] })
          return Promise.resolve({ data: itemsByOrderId[orderId] || [], error: null }).then(resolve, reject)
        }
      }
      return query
    }
  }
}

test('notification selects the requested order for customers with multiple orders', async () => {
  const orders = [
    { id: 'order-1', user_id: 'customer-1' },
    { id: 'order-2', user_id: 'customer-1' }
  ]
  const client = createMockClient(orders, { 'order-2': [{ product_name: 'Requested order item' }] })

  const result = await loadOwnedOrderAndItems(client, 'order-2', 'customer-1')

  assert.equal(result.status, 'ok')
  assert.equal(result.order.id, 'order-2')
  assert.deepEqual(client.calls[0], {
    table: 'orders',
    filters: [['id', 'order-2'], ['user_id', 'customer-1']]
  })
  assert.deepEqual(client.calls[1], {
    table: 'order_items',
    filters: [['order_id', 'order-2']]
  })
})

test('foreign order IDs are rejected before order items are queried', async () => {
  const client = createMockClient([{ id: 'victim-order', user_id: 'customer-2' }], {
    'victim-order': [{ product_name: 'Private order item' }]
  })

  const result = await loadOwnedOrderAndItems(client, 'victim-order', 'customer-1')

  assert.deepEqual(result, { status: 'not_found' })
  assert.deepEqual(client.calls, [{
    table: 'orders',
    filters: [['id', 'victim-order'], ['user_id', 'customer-1']]
  }])
})

test('notification handler gates provider requests on the owner-scoped lookup', async () => {
  const handler = await readFile(new URL('../supabase/functions/send-order-notification/index.ts', import.meta.url), 'utf8')
  const lookup = handler.indexOf('loadOwnedOrderAndItems(supabase, orderId, userResult.user.id)')
  const providerCall = handler.indexOf('fetch("https://api.resend.com/emails"')

  assert.notEqual(lookup, -1)
  assert.ok(providerCall > lookup)
  assert.match(handler, /notificationData\.status === "not_found"/)
})
