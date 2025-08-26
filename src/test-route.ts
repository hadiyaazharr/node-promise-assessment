import * as url from 'url';

const testUrls = [
  'http://localhost:3001/I/want/title/?address=google.com',
  'http://localhost:3001/I/want/title?address=google.com',
  '/I/want/title/?address=google.com',
  '/I/want/title?address=google.com'
];

testUrls.forEach(testUrl => {
  const parsedUrl = url.parse(testUrl, true);
  console.log('URL:', testUrl);
  console.log('Pathname:', parsedUrl.pathname);
  console.log('Query:', parsedUrl.query);
  console.log('---');
});