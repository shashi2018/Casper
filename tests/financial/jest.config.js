/**
 * Jest configuration for financial encryption tests
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests/financial'],
  testMatch: ['**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverage: true,
  collectCoverageFrom: [
    'src/financial/**/*.ts',
    '!src/financial/**/*.d.ts'
  ],
  coverageDirectory: 'coverage/financial',
  coverageReporters: ['text', 'lcov', 'html'],
  verbose: true
};
