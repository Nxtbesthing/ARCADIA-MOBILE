import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAndMergeWishlist, normalizeWishlistIds, setWishlistProduct } from '../src/wishlist-sync.js'

const existingId = 'c0a80101-0000-4000-8000-000000000001'
const guestId = 'c0a80101-0000-4000-8000-000000000002'
const previewId = 'preview-product'

test('guest wishlist normalization preserves live UUID product IDs', () => {
  assert.deepEqual(
    normalizeWishlistIds([existingId, existingId, 'missing-product'], [{ id: existingId }]),
    [existingId]
  )
  assert.deepEqual(normalizeWishlistIds([1], [{ id: 1 }]), ['1'])
})

test('wishlist sync merges guest and account products without persisting preview products', async () => {
  const inserts = []
  const client = {
    from(table) {
      assert.equal(table, 'wishlists')
      return {
        select() { return this },
        eq() { return this },
        is() { return this },
        limit() { return Promise.resolve({ data: [{ product_id: existingId }], error: null }) },
        insert(row) { inserts.push(row); return Promise.resolve({ error: null }) }
      }
    }
  }
  const products = [
    { id: existingId, catalogSource: 'supabase', previewOnly: false },
    { id: guestId, catalogSource: 'supabase', previewOnly: false },
    { id: previewId, catalogSource: 'preview', previewOnly: true }
  ]
  const result = await loadAndMergeWishlist(client, 'customer-1', [guestId, previewId], products)
  assert.deepEqual(result, [existingId, guestId, previewId])
  assert.deepEqual(inserts, [{ user_id: 'customer-1', product_id: guestId, variant_id: null }])
})

test('authenticated wishlist reads stay isolated by user ID', async () => {
  const queriedUsers = []
  const products = [
    { id: existingId, catalogSource: 'supabase', previewOnly: false },
    { id: guestId, catalogSource: 'supabase', previewOnly: false }
  ]
  const client = {
    from(table) {
      assert.equal(table, 'wishlists')
      const filters = {}
      return {
        select() { return this },
        eq(column, value) { filters[column] = value; return this },
        is() { return this },
        limit() {
          queriedUsers.push(filters.user_id)
          const productId = filters.user_id === 'customer-1' ? existingId : guestId
          return Promise.resolve({ data: [{ product_id: productId }], error: null })
        }
      }
    }
  }

  const firstUserWishlist = await loadAndMergeWishlist(client, 'customer-1', [], products)
  const secondUserWishlist = await loadAndMergeWishlist(client, 'customer-2', [], products)

  assert.deepEqual(firstUserWishlist, [existingId])
  assert.deepEqual(secondUserWishlist, [guestId])
  assert.deepEqual(queriedUsers, ['customer-1', 'customer-2'])
})

test('authenticated wishlist writes remain scoped to the current user', async () => {
  const inserts = []
  const client = {
    from(table) {
      assert.equal(table, 'wishlists')
      const filters = []
      return {
        select() { return this },
        eq(column, value) { filters.push([column, value]); return this },
        is(column, value) { filters.push([column, value]); return this },
        maybeSingle: async () => ({ data: null, error: null }),
        insert: async (row) => { inserts.push(row); return { error: null } }
      }
    }
  }

  await setWishlistProduct(client, 'customer-1', existingId, true)
  assert.deepEqual(inserts, [{ user_id: 'customer-1', product_id: existingId, variant_id: null }])
})

test('wishlist errors are not converted into successful empty state', async () => {
  const client = { from: () => ({ select() { return this }, eq() { return this }, is() { return this }, limit: async () => ({ data: null, error: new Error('offline') }) }) }
  await assert.rejects(loadAndMergeWishlist(client, 'customer-1', [], []), /offline/)
})
