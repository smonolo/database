import { describe, expect, it } from 'vitest'
import { toCsv } from './export'

describe('toCsv', () => {
  it('escapes commas, quotes, newlines, null values, and JSON objects properly', () => {
    const csv = toCsv(
      ['id', 'name', 'meta'],
      [
        { id: 1, name: 'Alice, "A"', meta: { role: 'admin' } },
        { id: 2, name: 'Line1\nLine2', meta: null },
      ]
    )

    expect(csv).toBe(
      [
        'id,name,meta',
        '1,"Alice, ""A""","{""role"":""admin""}"',
        '2,"Line1\nLine2",',
      ].join('\n')
    )
  })
})
