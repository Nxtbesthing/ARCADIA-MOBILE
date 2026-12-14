import { createPurchasableCartItem } from './catalog-state.js'

export const GUEST_CART_STORAGE_KEY = 'arcadia-guest-cart'
export const LEGACY_CART_STORAGE_KEY = 'arcadia-cart'
export const LEGACY_GUEST_CART_PROVENANCE_KEY = 'arcadia-cart-provenance'

const LEGACY_GUEST_CART_PROVENANCE = 'guest-only-v1'

function normalizeCartItems(items, products, strict) {
  if (!Array.isArray(items)) return null

  const quantities = new Map()
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || (typeof item.id !== 'string' && typeof item.id !== 'number')
      || (typeof item.variantId !== 'string' && typeof item.variantId !== 'number')
      || !String(item.id).trim() || !String(item.variantId).trim()) {
      if (strict) return null
      continue
    }

    const quantity = Number(item.quantity)
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      if (strict) return null
      continue
    }

    const product = products.find((entry) => String(entry.id) === String(item.id))
    const variant = product?.variants?.find((entry) => String(entry.id) === String(item.variantId))
    const cartItem = createPurchasableCartItem(product, variant, quantity)
    if (!cartItem) {
      if (strict) return null
      continue
    }

    const key = JSON.stringify([String(item.id), String(item.variantId)])
    const previousQuantity = quantities.get(key)?.quantity || 0
    quantities.set(key, {
      product,
      variant,
      quantity: Math.min(Number(variant.stock), previousQuantity + quantity)
    })
  }

  return Array.from(quantities.values(), ({ product, variant, quantity }) =>
    createPurchasableCartItem(product, variant, quantity))
}

function readGuestCart(storage, products) {
  const savedCart = storage.getItem(GUEST_CART_STORAGE_KEY)
  if (savedCart === null) return []
  try {
    return normalizeCartItems(JSON.parse(savedCart), products, false) || []
  } catch {
    return []
  }
}

export function loadGuestCart(storage, products, { isAuthenticated, allowLegacyMigration = false }) {
  if (isAuthenticated) return []

  const savedGuestCart = storage.getItem(GUEST_CART_STORAGE_KEY)
  if (savedGuestCart !== null) return readGuestCart(storage, products)
  if (!allowLegacyMigration
    || storage.getItem(LEGACY_GUEST_CART_PROVENANCE_KEY) !== LEGACY_GUEST_CART_PROVENANCE) return []

  const legacyCart = storage.getItem(LEGACY_CART_STORAGE_KEY)
  if (legacyCart === null) return []

  let migratedCart
  try {
    migratedCart = normalizeCartItems(JSON.parse(legacyCart), products, true)
  } catch {
    return []
  }
  if (!migratedCart) return []

  const serializedCart = JSON.stringify(migratedCart)
  storage.setItem(GUEST_CART_STORAGE_KEY, serializedCart)
  storage.removeItem(LEGACY_CART_STORAGE_KEY)
  storage.removeItem(LEGACY_GUEST_CART_PROVENANCE_KEY)
  return migratedCart
}
