import { normalizeUrl, extractTitle, generateHtmlResponse } from '../utils';
import { TitleResult } from '../types';

describe('Utils', () => {
  describe('normalizeUrl', () => {
    it('should add https:// to URLs without protocol', () => {
      expect(normalizeUrl('google.com')).toBe('https://google.com');
      expect(normalizeUrl('example.org')).toBe('https://example.org');
    });

    it('should not modify URLs with existing protocol', () => {
      expect(normalizeUrl('https://google.com')).toBe('https://google.com');
      expect(normalizeUrl('http://example.org')).toBe('http://example.org');
    });

    it('should handle URLs with paths', () => {
      expect(normalizeUrl('google.com/search')).toBe(
        'https://google.com/search'
      );
      expect(normalizeUrl('https://google.com/search')).toBe(
        'https://google.com/search'
      );
    });
  });

  describe('extractTitle', () => {
    it('should extract title from HTML', () => {
      const html =
        '<html><head><title>Test Title</title></head><body></body></html>';
      expect(extractTitle(html)).toBe('Test Title');
    });

    it('should return null for HTML without title', () => {
      const html = '<html><head></head><body><h1>No Title</h1></body></html>';
      expect(extractTitle(html)).toBeNull();
    });

    it('should handle empty title tags', () => {
      const html = '<html><head><title></title></head><body></body></html>';
      expect(extractTitle(html)).toBeNull();
    });

    it('should trim whitespace from title', () => {
      const html =
        '<html><head><title>  Test Title  </title></head><body></body></html>';
      expect(extractTitle(html)).toBe('Test Title');
    });

    it('should handle malformed HTML', () => {
      const html = '<html><head><title>Test Title</head><body>';
      expect(extractTitle(html)).toBe('Test Title</head><body>');
    });
  });

  describe('generateHtmlResponse', () => {
    it('should generate HTML for successful results', () => {
      const results: TitleResult[] = [
        { url: 'google.com', title: 'Google' },
        { url: 'yahoo.com', title: 'Yahoo' },
      ];

      const html = generateHtmlResponse(results);

      expect(html).toContain(
        '<h1>Following are the titles of given websites:</h1>'
      );
      expect(html).toContain('<li>google.com - "Google"</li>');
      expect(html).toContain('<li>yahoo.com - "Yahoo"</li>');
    });

    it('should handle results with errors', () => {
      const results: TitleResult[] = [
        { url: 'google.com', title: 'Google' },
        { url: 'invalid-url', title: null, error: 'Network error' },
      ];

      const html = generateHtmlResponse(results);

      expect(html).toContain('<li>google.com - "Google"</li>');
      expect(html).toContain('<li>invalid-url - NO RESPONSE</li>');
    });

    it('should handle empty results', () => {
      const results: TitleResult[] = [];
      const html = generateHtmlResponse(results);

      expect(html).toContain(
        '<h1>Following are the titles of given websites:</h1>'
      );
      expect(html).toContain('<ul>');
      expect(html).toContain('</ul>');
    });

    it('should handle results with null titles', () => {
      const results: TitleResult[] = [{ url: 'example.com', title: null }];

      const html = generateHtmlResponse(results);
      expect(html).toContain('<li>example.com - "NO RESPONSE"</li>');
    });
  });
});
