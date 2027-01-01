# Wildfell Hall

[Website](https://wildfellhall.github.io/)

## The Poet’s Quill

The GitHub Pages site sends the selected model and writing fields to
`https://wildfellhall-quill.vercel.app/api/write` when the visitor presses
the writing button. The Vercel function streams text back to the page.
The application does not store drafts on the server or log prompt contents.

### Local development

Run `npm ci`, then `npm run quill:prepare` once to prepare the two pinned
Hugging Face checkpoints on the development machine. Run `npm run dev` or
`npm run build && npm run preview` for a local server with the same API.
The static build and GitHub Pages deployment require no checkpoints.
`npm test` prepares missing checkpoints before testing.

### Deployment

Push the site to `main` to run the existing Pages workflow. The API is a
separate Vercel project. For API changes, run `npm run quill:prepare`, then
from `quill-api/` link the `wildfellhall-quill` project and run
`vercel deploy --prod`. Only files under `quill-api/public/` are public
static files on that project. The model weights live in the function bundle.
Keep the production origin in `quill-api/api/write.js` and the endpoint in
`src/quill-panel.js` in sync if either domain changes.
