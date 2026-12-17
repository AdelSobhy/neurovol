import { describe, expect, it } from 'vitest'
import { BOX, prepareScan, toLabels } from '../../src/neurovol/preprocess'

const SIZE = BOX[0] * BOX[1] * BOX[2]
const inBlock = (x: number, y: number, z: number): number => (x * BOX[1] + y) * BOX[2] + z

/** A small "brain" of 3 x 2 x 2 voxels somewhere in an empty scan. */
function smallBrain(dims: number[], at: number[]): { flair: Float32Array; t1c: Float32Array; index: (x: number, y: number, z: number) => number } {
    const index = (x: number, y: number, z: number): number => at[0] + x + dims[0] * (at[1] + y + dims[1] * (at[2] + z))
    const flair = new Float32Array(dims[0] * dims[1] * dims[2])
    const t1c = new Float32Array(flair.length)
    for (let i = 0; i < 12; i++) {
        const voxel = index(i % 3, Math.floor(i / 3) % 2, Math.floor(i / 6))
        flair[voxel] = i + 1
        t1c[voxel] = 100 - i * i
    }
    return { flair, t1c, index }
}

describe('tumor model input', () => {
    const dims = [200, 210, 155]
    const { flair, t1c, index } = smallBrain(dims, [90, 100, 70])

    it('centers the block on the brain like prepare_data.py', () => {
        // (first + last + 1) // 2 - size // 2 for each axis
        expect(prepareScan(flair, t1c, dims).corner).toEqual([91 - 80, 101 - 96, 71 - 80])
    })

    it('normalizes inside the brain, puts T1c first and lets z change fastest', () => {
        const { input, corner } = prepareScan(flair, t1c, dims)
        const mean = 6.5
        const std = Math.sqrt(143 / 12)
        const block = inBlock(90 + 2 - corner[0], 100 + 1 - corner[1], 70 + 1 - corner[2])
        expect(input[SIZE + block]).toBeCloseTo((12 - mean) / std, 4)
        expect(input[block]).toBeLessThan(-1) // T1c is darkest there
        expect(input.reduce((n, v) => n + (v !== 0 ? 1 : 0), 0)).toBeLessThanOrEqual(24)
    })

    it('puts the answer back on the voxels it came from', () => {
        const { corner } = prepareScan(flair, t1c, dims)
        const logits = new Float32Array(3 * SIZE).fill(-1)
        const mark = (region: number, x: number): void => {
            logits[region * SIZE + inBlock(90 + x - corner[0], 100 - corner[1], 70 - corner[2])] = 1
        }
        mark(0, 0)
        mark(0, 1)
        mark(1, 1)
        mark(0, 2)
        mark(1, 2)
        mark(2, 2)
        const labels = toLabels(logits, corner, dims)
        expect([labels[index(0, 0, 0)], labels[index(1, 0, 0)], labels[index(2, 0, 0)]]).toEqual([1, 2, 3])
        expect(labels.reduce((a, b) => a + b, 0)).toBe(6)
    })

    it('explains scans it cannot use', () => {
        const large = [200, 10, 10]
        expect(() => prepareScan(new Float32Array(20000).fill(1), new Float32Array(20000), large)).toThrow('skull removed')
        expect(() => prepareScan(new Float32Array(20000), new Float32Array(20000), large)).toThrow('empty')
    })
})
