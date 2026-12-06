import { APP_VERSION } from '../src/domain/version';
test('version is semver', () => {
  expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
});
