import * as http from 'http';
import * as https from 'https';
import * as url from 'url';
import { from, Observable, of } from 'rxjs';
import { map, catchError, mergeMap, toArray, timeout } from 'rxjs/operators';
import { TitleResult } from './types';
import { normalizeUrl, extractTitle, generateHtmlResponse } from './utils';

const PORT = 3004;

function fetchTitleStream(address: string): Observable<TitleResult> {
  return new Observable<string>(subscriber => {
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
          subscriber.next(data);
          subscriber.complete();
        });
      });
      
      request.on('error', (error) => {
        subscriber.error(error);
      });
      
      request.on('timeout', () => {
        request.destroy();
        subscriber.error(new Error('Timeout'));
      });
      
    } catch (error) {
      subscriber.error(error);
    }
  }).pipe(
    timeout(5000),
    map(html => ({
      url: address,
      title: extractTitle(html)
    })),
    catchError(error => {
      return of({
        url: address,
        title: null,
        error: error.message
      });
    })
  );
}

function fetchAllTitlesStream(addresses: string[]): Observable<TitleResult[]> {
  if (addresses.length === 0) {
    return of([]);
  }
  
  return from(addresses).pipe(
    mergeMap(address => fetchTitleStream(address), 5), // Concurrent limit of 5
    toArray()
  );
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
    
    fetchAllTitlesStream(stringAddresses).subscribe({
      next: (results) => {
        const html = generateHtmlResponse(results);
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(html);
      },
      error: (error) => {
        console.error('Stream error:', error);
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Internal Server Error');
      }
    });
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`RxJS Streams-based server running at http://localhost:${PORT}`);
    console.log(`Try: http://localhost:${PORT}/I/want/title/?address=google.com&address=yahoo.com`);
  });
}