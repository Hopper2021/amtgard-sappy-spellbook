// Minimal static file server for a CRA build folder. Usage: node static-server.js <dir> <port>
const http = require('http'), fs = require('fs'), path = require('path')
const root = path.resolve(process.argv[2] || 'build'), port = Number(process.argv[3] || 4173)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.map': 'application/json', '.txt': 'text/plain' }
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  let f = path.join(root, p)
  if (!f.startsWith(root)) { res.writeHead(403); return res.end() }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html')
  if (!fs.existsSync(f)) f = path.join(root, 'index.html')
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
  fs.createReadStream(f).pipe(res)
}).listen(port, '127.0.0.1', () => console.log('serving ' + root + ' on ' + port))
