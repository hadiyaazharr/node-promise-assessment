import * as cheerio from 'cheerio';
import { TitleResult } from './types';

export function normalizeUrl(address: string): string {
  if (!address.startsWith('http://') && !address.startsWith('https://')) {
    return `https://${address}`;
  }
  return address;
}

export function extractTitle(html: string): string | null {
  const $ = cheerio.load(html);
  const title = $('title').text().trim();
  return title || null;
}

export function generateHtmlResponse(results: TitleResult[]): string {
  const listItems = results
    .map(result => {
      if (result.error) {
        return `    <li>${result.url} - NO RESPONSE</li>`;
      }
      return `    <li>${result.url} - "${result.title || 'NO RESPONSE'}"</li>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html>
<head></head>
<body>
  <h1>Following are the titles of given websites:</h1>
  <ul>
${listItems}
  </ul>
</body>
</html>`;
}