import { describe, expect, it } from 'vitest'
import { createFocusField } from '../../src/niivue/rendering/FocusField'

/** The obvious slow way: check every target voxel for every voxel. */
function slowField(mask: Uint8Array, dims: number[], spacing: number[], radius: number): Uint8Array {
    const [nx, ny] = dims
    const position = (i: number): number[] => [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))]
    const targets = [...mask.keys()].filter((i) => mask[i]).map(position)
    return Uint8Array.from(mask, (_, i) => {
        const p = position(i)
        const d = Math.min(...targets.map((t) => Math.hypot(...t.map((v, a) => (v - p[a]) * spacing[a]))))
        return Math.round(255 * Math.max(0, 1 - d / radius))
    })
}

describe('createFocusField', () => {
    it('matches the brute force distance for scattered targets and uneven voxels', () => {
        const dims = [14, 11, 9]
        const spacing = [1, 0.7, 2.5]
        const mask = new Uint8Array(14 * 11 * 9)
        for (const i of [0, 333, 334, 700, 1100, mask.length - 1]) {
            mask[i] = 3
        }
        expect(createFocusField(mask, dims, spacing, 5)).toEqual(slowField(mask, dims, spacing, 5))
    })

    it('is full inside the target and empty beyond the radius', () => {
        const mask = new Uint8Array(21)
        mask[10] = 1
        const field = createFocusField(mask, [21, 1, 1], [1, 1, 1], 4)!
        expect([...field.slice(5, 16)]).toEqual([0, 0, 64, 128, 191, 255, 191, 128, 64, 0, 0])
    })

    it('returns null when there is nothing to focus on', () => {
        expect(createFocusField(new Uint8Array(8), [2, 2, 2], [1, 1, 1], 4)).toBeNull()
    })

    it('rejects a mask of the wrong size', () => {
        expect(() => createFocusField(new Uint8Array(7), [2, 2, 2], [1, 1, 1], 4)).toThrow('expected 8')
    })
})
