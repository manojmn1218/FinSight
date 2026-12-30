import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

/**
 * Generates pre-compressed `.br` (Brotli) and `.gz` (Gzip) sibling assets
 * in `dist/` during production builds for CDNs and reverse proxies.
 */
function staticPrecompressPlugin(): Plugin {
  let outDir = 'dist';
  const eligibleExt = new Set(['.js', '.css', '.svg', '.html', '.json']);

  const walk = (dir: string, collector: string[] = []): string[] => {
    if (!fs.existsSync(dir)) return collector;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath, collector);
      else if (entry.isFile() && eligibleExt.has(path.extname(entry.name).toLowerCase())) {
        collector.push(fullPath);
      }
    }
    return collector;
  };

  return {
    name: 'finsight-static-precompress',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    closeBundle() {
      const targetDir = path.resolve(process.cwd(), outDir);
      for (const filePath of walk(targetDir)) {
        const raw = fs.readFileSync(filePath);
        if (raw.length < 1024) continue;

        const gzipped = zlib.gzipSync(raw, { level: zlib.constants.Z_BEST_COMPRESSION });
        if (gzipped.length < raw.length) {
          fs.writeFileSync(`${filePath}.gz`, gzipped);
        }

        const brotli = zlib.brotliCompressSync(raw, {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
          },
        });
        if (brotli.length < raw.length) {
          fs.writeFileSync(`${filePath}.br`, brotli);
        }
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), staticPrecompressPlugin()],
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    proxy: {
      '/api/alphavantage': {
        target: 'https://www.alphavantage.co',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/alphavantage/, ''),
      },
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err, _req, res) => {
            console.warn('[Vite Proxy Warning] Cannot connect to backend:', err.message);
            if (res && 'writeHead' in res && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                error: 'Backend server is not running or still starting up on http://127.0.0.1:5000. Please make sure you ran "npm run dev".'
              }));
            }
          });
        },
      },
    }
  },
  preview: {
    proxy: {
      '/api/alphavantage': {
        target: 'https://www.alphavantage.co',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/alphavantage/, ''),
      },
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    }
  }
})


