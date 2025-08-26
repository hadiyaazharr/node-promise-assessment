import * as http from 'http';
import * as https from 'https';
import * as url from 'url';
import { TitleResult, FetchTitleCallback } from './types';
import { normalizeUrl, extractTitle, generateHtmlResponse } from './utils';

const PORT = 3001;

function fetchTitle(address: string, callback: FetchTitleCallback): void {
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

function fetchAllTitles(addresses: string[], callback: (results: TitleResult[]) => void): void {
  if (addresses.length === 0) {
    callback([]);
    return;
  }
  
  const results: TitleResult[] = [];
  let completed = 0;
  
  addresses.forEach((address, index) => {
    fetchTitle(address, (_error, result) => {
      if (result) {
        results[index] = result;
      }
      
      completed++;
      
      if (completed === addresses.length) {
        callback(results);
      }
    });
  });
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
    
    fetchAllTitles(stringAddresses, (results) => {
      const html = generateHtmlResponse(results);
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
    console.log(`Callback-based server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/I/want/title/?address=google.com&address=yahoo.com`);
  });
}