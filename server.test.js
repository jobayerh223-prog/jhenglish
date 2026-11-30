import test from 'node:test';
import assert from 'node:assert/strict';
import { isBlockedPath } from './server.js';

test('allows public static site paths', () => {
  assert.equal(isBlockedPath('/'), false);
  assert.equal(isBlockedPath('/index.html'), false);
  assert.equal(isBlockedPath('/config.js'), false);
  assert.equal(isBlockedPath('/logo.png'), false);
  assert.equal(isBlockedPath('/media/words.mp4'), false);
  assert.equal(isBlockedPath('/learn/'), false);
  assert.equal(isBlockedPath('/learn/index.html'), false);
});

test('blocks server, config, dependency, and hidden paths', () => {
  assert.equal(isBlockedPath('/server.js'), true);
  assert.equal(isBlockedPath('/server.test.js'), true);
  assert.equal(isBlockedPath('/package.json'), true);
  assert.equal(isBlockedPath('/package-lock.json'), true);
  assert.equal(isBlockedPath('/metadata.json'), true);
  assert.equal(isBlockedPath('/node_modules/express/package.json'), true);
  assert.equal(isBlockedPath('/.env'), true);
  assert.equal(isBlockedPath('/learn/.git/config'), true);
  assert.equal(isBlockedPath('/%2eenv'), true);
  assert.equal(isBlockedPath('/%E0%A4%A'), true);
});
