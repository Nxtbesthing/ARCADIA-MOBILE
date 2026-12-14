import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GUEST_CART_STORAGE_KEY,
  LEGACY_CART_STORAGE_KEY,
  LEGACY_GUEST_CART_PROVENANCE_KEY,
  loadGuestCart
} from '../src/guest-cart-storage.js'

const productId = 'c0a80101-0000-4000-8000-000000000001'
const variantId = 'c0a80101-0000-4000-8000-000000000002'
const products = [{
  id: productId,
  name: 'Phone',
  brand: 'Arcadia',
  catalogSource: 'supabase',
  previewOnly: false,
  variants: [{ id: variantId, catalogSource: 'supabase', previewOnly: false, stock: 5 }]
}]

function createStorage(values = {}) {
  const entries = new Map(Object.entries(values))
  return {
    entries,
    getItem(key) { return entries.has(key) ? entries.get(key) : null },
    setItem(key, value) { entries.set(key, String(value)) },
    removeItem(key) { entries.delete(key) }
  }
}

function legacyStorage(cart) {
  return createStorage({
    [LEGACY_CART_STORAGE_KEY]: JSON.stringify(cart),
    [LEGACY_GUEST_CART_PROVENANCE_KEY]: 'guest-only-v1'
  })
}

test('restores explicitly guest-proven legacy carts, merges duplicates, caps stock, then removes the source', () => {
  const storage = legacyStorage([
    { id: productId, variantId, quantity: 3 },
    { id: productId, variantId, quantity: 4 }
  ])

  const cart = loadGuestCart(storage, products, {
    isAuthenticated: false,
    allowLegacyMigration: true
  })

  assert.equal(cart.length, 1)
  assert.equal(cart[0].quantity, 5)
  assert.equal(JSON.parse(storage.getItem(GUEST_CART_STORAGE_KEY))[0].quantity, 5)
  assert.equal(storage.getItem(LEGACY_CART_STORAGE_KEY), null)
  assert.equal(storage.getItem(LEGACY_GUEST_CART_PROVENANCE_KEY), null)
})

test('signed-in users do not read, migrate, or overwrite legacy cart data', () => {
  const storage = legacyStorage([{ id: productId, variantId, quantity: 1 }])

  const cart = loadGuestCart(storage, products, {
    isAuthenticated: true,
    allowLegacyMigration: true
  })

  assert.deepEqual(cart, [])
  assert.equal(storage.getItem(GUEST_CART_STORAGE_KEY), null)
  assert.notEqual(storage.getItem(LEGACY_CART_STORAGE_KEY), null)
})

test('account switching does not enable migration after an authenticated session', () => {
  const storage = legacyStorage([{ id: productId, variantId, quantity: 1 }])

  loadGuestCart(storage, products, { isAuthenticated: true, allowLegacyMigration: true })
  const cartAfterSignOut = loadGuestCart(storage, products, {
    isAuthenticated: false,
    allowLegacyMigration: false
  })

  assert.deepEqual(cartAfterSignOut, [])
  assert.equal(storage.getItem(GUEST_CART_STORAGE_KEY), null)
  assert.notEqual(storage.getItem(LEGACY_CART_STORAGE_KEY), null)
})

test('malformed legacy data stays untouched and is not imported', () => {
  const storage = legacyStorage([
    { id: productId, variantId, quantity: 1 },
    { id: productId, variantId, quantity: 'not-a-quantity' }
  ])
  const legacyBefore = storage.getItem(LEGACY_CART_STORAGE_KEY)

  const cart = loadGuestCart(storage, products, {
    isAuthenticated: false,
    allowLegacyMigration: true
  })

  assert.deepEqual(cart, [])
  assert.equal(storage.getItem(GUEST_CART_STORAGE_KEY), null)
  assert.equal(storage.getItem(LEGACY_CART_STORAGE_KEY), legacyBefore)
})

test('unmarked legacy carts remain untouched because guest ownership is ambiguous', () => {
  const storage = createStorage({
    [LEGACY_CART_STORAGE_KEY]: JSON.stringify([{ id: productId, variantId, quantity: 1 }])
  })

  const cart = loadGuestCart(storage, products, {
    isAuthenticated: false,
    allowLegacyMigration: true
  })

  assert.deepEqual(cart, [])
  assert.equal(storage.getItem(LEGACY_CART_STORAGE_KEY), JSON.stringify([{ id: productId, variantId, quantity: 1 }]))
})

test('existing guest carts take precedence over a marked legacy cart', () => {
  const storage = legacyStorage([{ id: productId, variantId, quantity: 4 }])
  storage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify([{ id: productId, variantId, quantity: 2 }]))

  const cart = loadGuestCart(storage, products, {
    isAuthenticated: false,
    allowLegacyMigration: true
  })

  assert.equal(cart[0].quantity, 2)
  assert.equal(storage.getItem(LEGACY_CART_STORAGE_KEY), JSON.stringify([{ id: productId, variantId, quantity: 4 }]))
})

test('failed guest-cart persistence leaves the legacy source intact', () => {
  const storage = legacyStorage([{ id: productId, variantId, quantity: 1 }])
  storage.setItem = () => { throw new Error('storage is full') }

  assert.throws(() => loadGuestCart(storage, products, {
    isAuthenticated: false,
    allowLegacyMigration: true
  }), /storage is full/)
  assert.notEqual(storage.getItem(LEGACY_CART_STORAGE_KEY), null)
})
