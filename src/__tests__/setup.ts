// Global test setup
beforeAll(() => {
  // Set test environment variables
  process.env.NODE_ENV = 'test';
  process.env.PORT = '0'; // Use random port for tests
});

afterAll(() => {
  // Cleanup
});

// Increase timeout for network requests
jest.setTimeout(10000);
