import { canPurchaseVariant, createPurchasableCartItem } from './catalog-state.js'

function isPurchasableItem(item) {
  return Boolean(item?.variantId && canPurchaseVariant(item, {
    id: item.variantId,
    catalogSource: item.catalogSource,
    previewOnly: item.previewOnly
  }))
}

export async function syncAuthenticatedCartItem(client, userId, item, remove = false) {
  if (!client || !userId || !isPurchasableItem(item)) return

  let query
  if (!remove) {
    query = client.from('carts').upsert({
      user_id: userId,
      product_id: item.id,
      variant_id: item.variantId,
      quantity: item.quantity
    }, { onConflict: 'user_id,product_id,variant_id' })
  } else {
    query = client.from('carts').delete()
      .eq('user_id', userId)
      .eq('product_id', item.id)
      .eq('variant_id', item.variantId)
  }
  const { error } = await query
  if (error) throw error
}

export async function loadAuthenticatedCart(client, userId, products) {
  const { data, error } = await client.from('carts')
    .select('product_id,variant_id,quantity')
    .eq('user_id', userId)
    .limit(100)
  if (error) throw error

  const cart = []
  for (const row of data || []) {
    const quantity = Number(row.quantity)
    if (!Number.isFinite(quantity) || quantity <= 0) continue
    const product = products.find((entry) => String(entry.id) === String(row.product_id))
    const variant = product?.variants?.find((entry) => String(entry.id) === String(row.variant_id))
    if (!product || !variant) continue
    const item = createPurchasableCartItem(product, variant, quantity)
    if (!item) continue
    cart.push(item)
    if (item.quantity < quantity) await syncAuthenticatedCartItem(client, userId, item)
  }
  return cart
}
