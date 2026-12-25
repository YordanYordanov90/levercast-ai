import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'vitest'

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')

function tokens(selector) {
  const block = css.split(selector + ' {')[1].split('}')[0]
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value]))
}

function luminance(hex) {
  const full = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1)
  const [r, g, b] = full.match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

for (const theme of ['light', 'dark']) {
  test(theme + ' theme keeps text readable on controls and writing surfaces', () => {
    const palette = { ...tokens(':root'), ...(theme === 'dark' ? tokens('.dark') : {}) }
    function resolve(key) {
      const value = palette[key]
      const alias = value.match(/^var\(--([\w-]+)\)$/)
      if (alias) return resolve(alias[1])
      assert.match(value, /^#([\da-f]{3}|[\da-f]{6})$/i)
      return luminance(value)
    }
    function check(text, surface, minimum = 4.5) {
      const a = resolve(text)
      const b = resolve(surface)
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      assert.ok(ratio >= minimum, text + ' on ' + surface + ' has contrast ' + ratio)
    }
    for (const surface of ['card', 'background', 'muted']) {
      check('input', surface, 3)
      check('ring', surface, 3)
      for (const text of ['foreground', 'muted-foreground', 'ember', 'destructive']) check(text, surface)
    }
    check('primary-foreground', 'primary')
    check('destructive-foreground', 'destructive')
  })
}

