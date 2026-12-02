/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/test'],
  testMatch: ['**/*.test.ts'],
  collectCoverageFrom: [
    'src/engine/**/*.ts',
    'src/rules/**/*.ts',
    'src/suppressions/ignoreComments.ts',
    'src/util/**/*.ts',
  ],
  coverageDirectory: 'coverage',
  moduleFileExtensions: ['ts', 'js', 'json'],
};
