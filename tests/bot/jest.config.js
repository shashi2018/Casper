/**
 * Casper Telegram Bot - Test Suite
 * 
 * Jest configuration for bot testing.
 */

module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src/bot'],
  testMatch: [
    '**/tests/**/*.test.ts',
    '**/tests/**/*.spec.ts'
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/src/bot/tsconfig.json',
        isolatedModules: true
      }
    ]
  },
  collectCoverageFrom: [
    'src/bot/**/*.ts',
    '!src/bot/**/*.d.ts',
    '!src/bot/dist/**'
  ],
  coverageDirectory: '<rootDir>/coverage/bot',
  coverageReporters: [
    'text',
    'lcov',
    'html',
    'json-summary'
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 85,
      lines: 85,
      statements: 85
    }
  },
  moduleNameMapper: {
    '^@bot/(.*)$': '<rootDir>/src/bot/$1'
  },
  setupFilesAfterEnv: [
    '<rootDir>/tests/setup.ts'
  ],
  testTimeout: 30000,
  verbose: true
};
