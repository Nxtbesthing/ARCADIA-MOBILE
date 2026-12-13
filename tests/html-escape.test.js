import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { escapeHtml } from '../src/html-escape.js'

const app = await readFile(new URL('../script.js', import.meta.url), 'utf8')

test('catalog HTML and script payloads are rendered as text', () => {
  assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;')
  assert.equal(
    escapeHtml('</script><script>alert("xss")</script>'),
    '&lt;/script&gt;&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
  )
  assert.equal(escapeHtml(`'" onmouseover="alert(1)`), '&#039;&quot; onmouseover=&quot;alert(1)')
  assert.equal(escapeHtml('Arcadia Mobile'), 'Arcadia Mobile')
})

test('all storefront catalog text templates escape untrusted values', () => {
  for (const template of [
    '<span class="deal-brand">${escapeHtml(product.brand)}</span>',
    '<h3>${escapeHtml(product.name)}</h3>',
    '<span class="product-brand">${escapeHtml(product.brand)}</span>',
    '<h2>${escapeHtml(product.name)}</h2>',
    '<p class="detail-brand">${escapeHtml(product.brand)}</p>',
    '<h1>${escapeHtml(product.name)}</h1>',
    '<p>${escapeHtml(product.description)}</p>',
    '<li>${escapeHtml(spec)}</li>',
    '<strong>${escapeHtml(item.name)}</strong>',
    'src="${safeSrc}"'
  ]) {
    assert.ok(app.includes(template), `Expected safe catalog template: ${template}`)
  }
})
