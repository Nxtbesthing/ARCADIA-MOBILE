export const ARCADIA_WHATSAPP_ORDER_NUMBER = '2348020376702'

function getOrderItems(order) {
  if (Array.isArray(order.items) && order.items.length) return order.items
  return Array.isArray(order.whatsappItems) ? order.whatsappItems : []
}

function getFulfilmentMessage(order) {
  if (order.deliveryMethod === 'pickup') return 'Fulfilment: Store pickup.'

  const destination = [order.deliveryCity, order.deliveryState]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .join(', ')
  const address = String(order.deliveryAddress || '').trim()
  return [
    `Fulfilment: Delivery${destination ? ` to ${destination}` : ''}.`,
    address ? `Delivery address: ${address}` : ''
  ].filter(Boolean).join('\n')
}

export function buildWhatsAppOrderShareUrl(order) {
  const items = getOrderItems(order)
    .map((item) => {
      const name = String(item.product_name || item.name || '').trim()
      const quantity = Number(item.quantity)
      return name && Number.isFinite(quantity) && quantity > 0 ? `- ${name} × ${quantity}` : ''
    })
    .filter(Boolean)
  const total = Number(order.total).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
  const message = [
    'Hello Arcadia Mobile,',
    '',
    'Please confirm my order:',
    `Order reference: ${order.orderNumber}`,
    'Items:',
    ...(items.length ? items : ['- Item details unavailable']),
    `Order total: ₦ ${total}`,
    getFulfilmentMessage(order),
    '',
    'Please confirm receipt and advise the next steps. Thank you.'
  ].join('\n')

  return `https://wa.me/${ARCADIA_WHATSAPP_ORDER_NUMBER}?text=${encodeURIComponent(message)}`
}
