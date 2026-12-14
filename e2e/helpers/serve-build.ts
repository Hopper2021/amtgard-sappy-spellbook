import fs from 'fs'
import http from 'http'
import path from 'path'
import { Route } from '@playwright/test'

// Serves a build folder the way GitHub Pages does: a folder gives its
// index.html, and a missing file gives the site's index.html.

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
}

export function buildFile(root: string, pathname: string) {
  let file = path.join(root, decodeURIComponent(pathname))
  if (!file.startsWith(root)) file = path.join(root, 'index.html')
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
  if (!fs.existsSync(file)) file = path.join(root, 'index.html')
  return { body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' }
}

/** For context.route: answers any address from ./build. */
export const routeToBuild = (root = path.resolve('build')) => async (route: Route) => {
  await route.fulfill(buildFile(root, new URL(route.request().url()).pathname))
}

/** A server on its own port for a copy of a build; close it when done. */
export async function serveFolder(root: string): Promise<{ url: string; close: () => void }> {
  const server = http.createServer((req, res) => {
    const { body, contentType } = buildFile(root, (req.url || '/').split('?')[0])
    res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' })
    res.end(body)
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() }
}
