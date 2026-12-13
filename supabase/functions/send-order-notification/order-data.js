export async function loadOwnedOrderAndItems(client, orderId, userId) {
  const { data: order, error: orderError } = await client.from('orders')
    .select('id,user_id,order_number,status,payment_status,payment_method,subtotal,discount_total,delivery_fee,grand_total,delivery_method,delivery_state,delivery_city,delivery_address,customer_name,customer_phone,customer_email,created_at')
    .eq('id', orderId)
    .eq('user_id', userId)
    .maybeSingle()
  if (orderError || !order) return { status: 'not_found' }

  const { data: items, error: itemsError } = await client.from('order_items')
    .select('product_name,variant_description,sku,quantity,unit_price,discount_amount,final_unit_price,line_total,warranty')
    .eq('order_id', order.id)
    .order('created_at')
  if (itemsError || !items?.length) return { status: 'items_unavailable' }

  return { status: 'ok', order, items }
}
