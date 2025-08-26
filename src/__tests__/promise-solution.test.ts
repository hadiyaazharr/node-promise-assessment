import request from 'supertest';
import { createServer } from 'http';
import { promiseSolution } from '../promise-solution';

describe('Promise Solution Integration Tests', () => {
  let server: ReturnType<typeof createServer>;
  let baseUrl: string;

  beforeAll((done) => {
    server = createServer(promiseSolution);
    server.listen(0, () => {
      const address = server.address();
      if (address && typeof address === 'object') {
        baseUrl = `http://localhost:${address.port}`;
      }
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  describe('GET /I/want/title', () => {
    it('should return titles for valid URLs', async () => {
      const response = await request(baseUrl)
        .get('/I/want/title')
        .query({ address: 'httpbin.org' });

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.text).toContain(
        'Following are the titles of given websites:'
      );
      expect(response.text).toContain('httpbin.org');
    });

    it('should handle multiple addresses', async () => {
      const response = await request(baseUrl)
        .get('/I/want/title')
        .query({
          address: ['httpbin.org', 'example.com'],
        });

      expect(response.status).toBe(200);
      expect(response.text).toContain('httpbin.org');
      expect(response.text).toContain('example.com');
    });

    it('should handle invalid URLs gracefully', async () => {
      const response = await request(baseUrl)
        .get('/I/want/title')
        .query({ address: 'invalid-url-that-does-not-exist.com' });

      expect(response.status).toBe(200);
      expect(response.text).toContain('NO RESPONSE');
    });

    it('should return 400 for missing address parameter', async () => {
      const response = await request(baseUrl).get('/I/want/title');

      expect(response.status).toBe(400);
      expect(response.text).toContain('No addresses provided');
    });

    it('should return 404 for non-matching routes', async () => {
      const response = await request(baseUrl).get('/some/other/route');

      expect(response.status).toBe(404);
      expect(response.text).toBe('404 Not Found');
    });

    it('should handle mixed valid and invalid URLs', async () => {
      const response = await request(baseUrl)
        .get('/I/want/title')
        .query({
          address: ['httpbin.org', 'invalid-url-that-does-not-exist.com'],
        });

      expect(response.status).toBe(200);
      expect(response.text).toContain('httpbin.org');
      expect(response.text).toContain('NO RESPONSE');
    });
  });

  describe('URL variations', () => {
    it('should handle URLs with and without trailing slash', async () => {
      const response1 = await request(baseUrl)
        .get('/I/want/title')
        .query({ address: 'example.com' });

      const response2 = await request(baseUrl)
        .get('/I/want/title/')
        .query({ address: 'example.com' });

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);
      expect(response1.text).toContain('example.com');
      expect(response2.text).toContain('example.com');
      // Both should return a title (whether success or NO RESPONSE)
      expect(response1.text).toContain('<li>');
      expect(response2.text).toContain('<li>');
    });
  });
});
