import { resolve } from 'path'
import commonjs from '@rollup/plugin-commonjs'
import { defineConfig } from 'vite'

export default defineConfig({
    define: {
        __NIIVUE_VERSION__: JSON.stringify(process.env.npm_package_version)
    },
    publicDir: process.env.NODE_ENV !== 'production',
    root: '.',
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src')
        }
    },
    server: {
        open: '/src/neurovol.html',
        // these two headers let the tumor model use several processor threads
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp'
        },
        fs: {
            // Allow serving files from one level up to the project root
            allow: ['../..']
        }
    },
    optimizeDeps: {
        // include: ['nifti-reader-js'],
        // onnxruntime-web loads its .wasm file from its own folder, so it must stay there
        exclude: ['@niivue/dcm2niix', 'onnxruntime-web']
    },
    plugins: [
        commonjs({
            include: /node_modules/
        })
    ],
    worker: {
        format: 'es'
    },
    build: {
        outDir: './dist_intermediate',
        emptyOutDir: false,
        lib: {
            formats: ['umd'],
            entry: resolve(__dirname, 'src/niivue/index.ts'),
            name: 'niivue',
            fileName: (format) => `niivue.${format}.js`
        }
    }
})
