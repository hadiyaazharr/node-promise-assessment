import * as http from 'http';
import * as https from 'https';
import * as url from 'url';
import * as async from 'async';
import { TitleResult } from './types';
import { normalizeUrl, extractTitle, generateHtmlResponse } from './utils';

const PORT = 3002;

function fetchTitle(address: string, callback: async.AsyncResultCallback<TitleResult>): void {
  const normalizedUrl = normalizeUrl(address);
  
  try {
    const parsedUrl = new url.URL(normalizedUrl);
    const client = parsedUrl.protocol === 'https:' ? https : http;
    
    const request = client.get(normalizedUrl, { timeout: 5000 }, (response) => {
      let data = '';
      
      response.on('data', (chunk) => {
        data += chunk;
      });
      
      response.on('end', () => {
        const title = extractTitle(data);
        callback(null, {
          url: address,
          title: title
        });
      });
    });
    
    request.on('error', (error) => {
      callback(null, {
        url: address,
        title: null,
        error: error.message
      });
    });
    
    request.on('timeout', () => {
      request.destroy();
      callback(null, {
        url: address,
        title: null,
        error: 'Timeout'
      });
    });
    
  } catch (error) {
    callback(null, {
      url: address,
      title: null,
      error: (error as Error).message
    });
  }
}

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url || '', true);
  
  if (req.method === 'GET' && (parsedUrl.pathname === '/I/want/title' || parsedUrl.pathname === '/I/want/title/')) {
    const queryAddresses = parsedUrl.query.address;
    
    if (!queryAddresses) {
      res.writeHead(400, { 'Content-Type': 'text/html' });
      res.end('<html><body><h1>No addresses provided</h1></body></html>');
      return;
    }
    
    const addresses = Array.isArray(queryAddresses) ? queryAddresses : [queryAddresses];
    const stringAddresses = addresses.map(addr => String(addr));
    
    async.map<string, TitleResult>(stringAddresses, fetchTitle, (_err, results) => {
      const validResults = results?.filter((r): r is TitleResult => r !== undefined) || [];
      const html = generateHtmlResponse(validResults);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    });
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Async.js-based server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/I/want/title/?address=google.com&address=yahoo.com`);
  });
}