import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAuthenticatedCart, syncAuthenticatedCartItem } from '../src/cart-sync.js'

const productId = 'c0a80101-0000-4000-8000-000000000001'
const variantId = 'c0a80101-0000-4000-8000-000000000002'
const product = {
  id: productId,
  name: 'Phone',
  brand: 'Arcadia',
  catalogSource: 'supabase',
  previewOnly: false,
  variants: [{ id: variantId, catalogSource: 'supabase', previewOnly: false, stock: 5 }]
}

test('authenticated cart reads only that user and caps stored quantity to stock', async () => {
  const calls = []
  const client = {
    from(table) {
      assert.equal(table, 'carts')
      return {
        select() { calls.push(['select']); return this },
        eq(column, value) { calls.push(['eq', column, value]); return this },
        limit() { return Promise.resolve({ data: [{ product_id: productId, variant_id: variantId, quantity: 8 }], error: null }) },
        upsert(row, options) { calls.push(['upsert', row, options]); return Promise.resolve({ error: null }) }
      }
    }
  }
  const cart = await loadAuthenticatedCart(client, 'customer-1', [product])
  assert.equal(cart.length, 1)
  assert.equal(cart[0].quantity, 5)
  assert.ok(calls.some((call) => call[0] === 'eq' && call[1] === 'user_id' && call[2] === 'customer-1'))
  assert.ok(calls.some((call) => call[0] === 'upsert' && call[1].user_id === 'customer-1' && call[1].quantity === 5))
})

test('two customer carts remain isolated when loading their own rows', async () => {
  const requestedUsers = []
  const client = {
    from(table) {
      assert.equal(table, 'carts')
      let userId = null
      return {
        select() { return this },
        eq(column, value) { if (column === 'user_id') userId = value; return this },
        limit() {
          requestedUsers.push(userId)
          return Promise.resolve({
            data: userId === 'customer-a' ? [{ product_id: productId, variant_id: variantId, quantity: 1 }] : [],
            error: null
          })
        }
      }
    }
  }

  const customerACart = await loadAuthenticatedCart(client, 'customer-a', [product])
  const customerBCart = await loadAuthenticatedCart(client, 'customer-b', [product])

  assert.equal(customerACart.length, 1)
  assert.equal(customerACart[0].id, productId)
  assert.deepEqual(customerBCart, [])
  assert.deepEqual(requestedUsers, ['customer-a', 'customer-b'])
})

test('preview items never enter authenticated cart persistence', async () => {
  let called = false
  const client = { from() { called = true; throw new Error('should not query Supabase') } }
  await syncAuthenticatedCartItem(client, 'customer-1', { id: 'preview', variantId: 'preview-variant', catalogSource: 'preview', previewOnly: true })
  const cart = await loadAuthenticatedCart({
    from() {
      return { select() { return this }, eq() { return this }, limit: async () => ({ data: [], error: null }) }
    }
  }, 'customer-1', [])
  assert.equal(called, false)
  assert.deepEqual(cart, [])
})

test('cart synchronization errors remain explicit to the caller', async () => {
  const client = { from: () => ({ select() { return this }, eq() { return this }, limit: async () => ({ data: null, error: new Error('offline') }) }) }
  await assert.rejects(loadAuthenticatedCart(client, 'customer-1', []), /offline/)
})
