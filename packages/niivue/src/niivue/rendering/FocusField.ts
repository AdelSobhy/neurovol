/**
 * Builds the "focus field" used to keep a target region (for example a tumor) visible in 3D renderings.
 * This module provides pure functions, so it can be tested without WebGL.
 */

/** Squared distance along one line (Felzenszwalb & Huttenlocher 2012): lower envelope of parabolas. */
function transformLine(f: Float64Array, n: number, spacing: number, out: Float64Array, v: Int32Array, z: Float64Array): void {
    const s2 = spacing * spacing
    let k = -1
    for (let q = 0; q < n; q++) {
        if (f[q] === Infinity) {
            continue
        }
        let s = -Infinity
        while (k >= 0) {
            const p = v[k]
            s = (f[q] - f[p] + s2 * (q * q - p * p)) / (2 * s2 * (q - p))
            if (s > z[k]) {
                break
            }
            k--
        }
        k++
        v[k] = q
        z[k] = k === 0 ? -Infinity : s
    }
    if (k < 0) {
        out.fill(Infinity, 0, n)
        return
    }
    let j = 0
    for (let q = 0; q < n; q++) {
        while (j < k && z[j + 1] < q) {
            j++
        }
        out[q] = s2 * (q - v[j]) ** 2 + f[v[j]]
    }
}

/**
 * Convert a mask to a field that is 255 inside the mask and falls linearly to 0 at `radius` mm from it.
 * @param mask - voxels, first dimension changes fastest; any value other than 0 belongs to the target
 * @param dims - number of columns, rows and slices
 * @param spacing - voxel size in mm for each dimension
 * @param radius - width of the falloff in mm
 * @returns field with the same size as the mask, or null if the mask is empty
 */
export function createFocusField(mask: ArrayLike<number>, dims: number[], spacing: number[], radius: number): Uint8Array | null {
    const [nx, ny, nz] = dims
    if (mask.length < nx * ny * nz) {
        throw new Error(`focus mask has ${mask.length} voxels, expected ${nx * ny * nz}`)
    }
    const lo = [nx, ny, nz]
    const hi = [-1, -1, -1]
    for (let z = 0, i = 0; z < nz; z++) {
        for (let y = 0; y < ny; y++) {
            for (let x = 0; x < nx; x++, i++) {
                if (mask[i] !== 0) {
                    const p = [x, y, z]
                    for (let a = 0; a < 3; a++) {
                        lo[a] = Math.min(lo[a], p[a])
                        hi[a] = Math.max(hi[a], p[a])
                    }
                }
            }
        }
    }
    if (hi[0] < 0) {
        return null
    }
    // the field is 0 further away than the radius, so only a box around the target is needed
    for (let a = 0; a < 3; a++) {
        const pad = Math.ceil(radius / spacing[a])
        lo[a] = Math.max(0, lo[a] - pad)
        hi[a] = Math.min(dims[a] - 1, hi[a] + pad)
    }
    const size = [hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1]
    const index = (x: number, y: number, z: number): number => x + lo[0] + (y + lo[1]) * nx + (z + lo[2]) * nx * ny
    const step = [1, size[0], size[0] * size[1]]
    const dist = new Float64Array(size[0] * size[1] * size[2])
    for (let z = 0, i = 0; z < size[2]; z++) {
        for (let y = 0; y < size[1]; y++) {
            for (let x = 0; x < size[0]; x++, i++) {
                dist[i] = mask[index(x, y, z)] !== 0 ? 0 : Infinity
            }
        }
    }
    const longest = Math.max(...size)
    const line = new Float64Array(longest)
    const out = new Float64Array(longest)
    const v = new Int32Array(longest)
    const bounds = new Float64Array(longest)
    for (let a = 0; a < 3; a++) {
        const [b, c] = [0, 1, 2].filter((other) => other !== a)
        for (let j = 0; j < size[c]; j++) {
            for (let i = 0; i < size[b]; i++) {
                const start = i * step[b] + j * step[c]
                for (let q = 0; q < size[a]; q++) {
                    line[q] = dist[start + q * step[a]]
                }
                transformLine(line, size[a], spacing[a], out, v, bounds)
                for (let q = 0; q < size[a]; q++) {
                    dist[start + q * step[a]] = out[q]
                }
            }
        }
    }
    const field = new Uint8Array(nx * ny * nz)
    for (let z = 0, i = 0; z < size[2]; z++) {
        for (let y = 0; y < size[1]; y++) {
            for (let x = 0; x < size[0]; x++, i++) {
                field[index(x, y, z)] = Math.round(255 * Math.max(0, 1 - Math.sqrt(dist[i]) / radius))
            }
        }
    }
    return field
}
