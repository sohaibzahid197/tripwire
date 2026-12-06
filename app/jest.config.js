module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: { module: 'commonjs', jsx: 'react-jsx', esModuleInterop: true, strict: true, noUncheckedIndexedAccess: true, types: ['node', 'jest'] } }] },
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/services/**/*.ts', 'src/adapters/**/*.ts'],
  coverageThreshold: { 'src/domain/': { lines: 90, branches: 85 } },
};
