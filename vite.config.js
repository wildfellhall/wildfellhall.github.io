import { defineConfig } from 'vite';
import { gazettePlugin } from './scripts/gazette-catalog.mjs';
import write from './quill-api/api/write.js';

// Vite serves the same HTTP handler for local development and previews.
// The Pages build contains neither the handler nor its checkpoints.
function quillApi(server) {
  server.middlewares.use('/api/write', (req, res, next) => {
    write(req, res).catch(next);
  });
  server.middlewares.use('/quill-api/checkpoints', (_req, res) => {
    res.writeHead(404).end();
  });
}

export default defineConfig({
  base: './',
  plugins: [
    gazettePlugin(),
    { name: 'quill-api', configureServer: quillApi, configurePreviewServer: quillApi },
  ],
  build: {
    rollupOptions: {
      output: { manualChunks: { three: ['three'] } },
    },
  },
});
