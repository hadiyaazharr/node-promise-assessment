import * as http from 'http';
import * as https from 'https';
import * as url from 'url';
import { TitleResult } from './types';
import { normalizeUrl, extractTitle, generateHtmlResponse } from './utils';

const PORT = 3003;

function fetchTitle(address: string): Promise<TitleResult> {
  return new Promise((resolve) => {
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
          resolve({
            url: address,
            title: title
          });
        });
      });
      
      request.on('error', (error) => {
        resolve({
          url: address,
          title: null,
          error: error.message
        });
      });
      
      request.on('timeout', () => {
        request.destroy();
        resolve({
          url: address,
          title: null,
          error: 'Timeout'
        });
      });
      
    } catch (error) {
      resolve({
        url: address,
        title: null,
        error: (error as Error).message
      });
    }
  });
}

export const promiseSolution = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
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
    
    try {
      const promises = stringAddresses.map(address => fetchTitle(address));
      const results = await Promise.all(promises);
      
      const html = generateHtmlResponse(results);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
  }
};

if (require.main === module) {
  const server = http.createServer(promiseSolution);
  server.listen(PORT, () => {
    console.log(`Promise-based server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/I/want/title/?address=google.com&address=yahoo.com`);
  });
}