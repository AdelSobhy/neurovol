/**
 * Prepares scans for the tumor model and puts its answer back into the scan.
 * These steps must stay identical to ml/prepare_data.py, which prepared the training data.
 *
 * Scans are in RAS order with x changing fastest. The model wants channels T1c and FLAIR, with z changing fastest.
 */

/** Size of the block the model was trained on, in voxels of 1 mm. */
export const BOX = [160, 192, 160]

export interface PreparedScan {
    input: Float32Array
    /** Position of the block in the scan. Can be negative: the missing part is filled with 0. */
    corner: number[]
}

/** Calls visit(scan index, block index) for every voxel that is in both the scan and the block. */
function forEachShared(dims: number[], corner: number[], visit: (scan: number, block: number) => void): void {
    const from = corner.map((c) => Math.max(0, -c))
    const to = corner.map((c, a) => Math.min(BOX[a], dims[a] - c))
    for (let z = from[2]; z < to[2]; z++) {
        for (let y = from[1]; y < to[1]; y++) {
            const row = ((z + corner[2]) * dims[1] + y + corner[1]) * dims[0] + corner[0]
            for (let x = from[0]; x < to[0]; x++) {
                visit(row + x, (x * BOX[1] + y) * BOX[2] + z)
            }
        }
    }
}

export function prepareScan(flair: ArrayLike<number>, t1c: ArrayLike<number>, dims: number[]): PreparedScan {
    const [nx, ny, nz] = dims
    const count = nx * ny * nz
    // the brain is everything that is not 0 in at least one scan
    const brain = new Uint8Array(count)
    const lo = [nx, ny, nz]
    const hi = [-1, -1, -1]
    let voxels = 0
    for (let z = 0, i = 0; z < nz; z++) {
        for (let y = 0; y < ny; y++) {
            for (let x = 0; x < nx; x++, i++) {
                if (flair[i] !== 0 || t1c[i] !== 0) {
                    brain[i] = 1
                    voxels++
                    lo[0] = Math.min(lo[0], x)
                    hi[0] = Math.max(hi[0], x)
                    lo[1] = Math.min(lo[1], y)
                    hi[1] = Math.max(hi[1], y)
                    lo[2] = Math.min(lo[2], z)
                    hi[2] = Math.max(hi[2], z)
                }
            }
        }
    }
    if (!voxels) {
        throw new Error('These scans are empty.')
    }
    if (lo.some((l, a) => hi[a] - l + 1 > BOX[a])) {
        throw new Error('The head is too large for the model. Use scans with the skull removed.')
    }
    const corner = lo.map((l, a) => Math.floor((l + hi[a] + 1) / 2) - BOX[a] / 2)

    const size = BOX[0] * BOX[1] * BOX[2]
    const input = new Float32Array(2 * size)
    const channels = [t1c, flair]
    channels.forEach((scan, channel) => {
        let sum = 0
        for (let i = 0; i < count; i++) {
            sum += brain[i] ? scan[i] : 0
        }
        const mean = sum / voxels
        let squares = 0
        for (let i = 0; i < count; i++) {
            squares += brain[i] ? (scan[i] - mean) ** 2 : 0
        }
        const std = Math.sqrt(squares / voxels) + 1e-6
        forEachShared(dims, corner, (i, block) => {
            input[channel * size + block] = brain[i] ? (scan[i] - mean) / std : 0
        })
    })
    return { input, corner }
}

/**
 * Turns the model output into a label for every voxel of the scan:
 * 0 = healthy, 1 = swelling, 2 = non-enhancing core, 3 = enhancing tumor.
 */
export function toLabels(logits: ArrayLike<number>, corner: number[], dims: number[]): Uint8Array {
    const size = BOX[0] * BOX[1] * BOX[2]
    const labels = new Uint8Array(dims[0] * dims[1] * dims[2])
    forEachShared(dims, corner, (i, block) => {
        if (logits[2 * size + block] > 0) {
            labels[i] = 3
        } else if (logits[size + block] > 0) {
            labels[i] = 2
        } else if (logits[block] > 0) {
            labels[i] = 1
        }
    })
    return labels
}
