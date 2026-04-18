/**
 * Jest Configuration for Casper Encryption Test Suite
 * 
 * This configuration supports:
 * - Unit tests with proper mocking
 * - Integration tests with real service simulation
 * - Security and compliance validation
 * - Terraform infrastructure validation
 * - Performance benchmarking
 */

module.exports = {
  // Use ts-jest for TypeScript support
  preset: 'ts-jest',
  
  // Test environment
  testEnvironment: 'node',
  
  // Root directory for tests
  roots: ['<rootDir>'],
  
  // Test file patterns
  testMatch: [
    '**/tests/**/*.test.ts',
    '**/tests/**/*.spec.ts'
  ],
  
  // File extensions to process
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  
  // Transform configuration - use babel-jest for faster compilation
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.test.json',
        isolatedModules: true,
        diagnostics: {
          warnOnly: true,
          ignoreCodes: [5083, 5023]
        }
      }
    ]
  },
  
  // Coverage configuration
  collectCoverageFrom: [
    '../src/utils/encryption/**/*.ts',
    '../src/utils/secrets/**/*.ts',
    '!**/node_modules/**',
    '!**/vendor/**',
    '!**/dist/**'
  ],

  coverageDirectory: '<rootDir>/coverage',
  
  coverageReporters: [
    'text',
    'lcov',
    'clover',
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
  
  // Module path mapping for imports
  moduleNameMapper: {
    '^@casper/encryption/(.*)$': '<rootDir>/../src/utils/encryption/$1',
    '^@casper/secrets/(.*)$': '<rootDir>/../src/utils/secrets/$1',
    '^@casper/bot/(.*)$': '<rootDir>/../src/bot/$1',
    '^@casper/users/(.*)$': '<rootDir>/../src/users/$1',
    '^@casper/pipelines/(.*)$': '<rootDir>/../src/pipelines/$1',
    '^@casper/travel/(.*)$': '<rootDir>/../src/travel/$1',
    '^@casper/financial/(.*)$': '<rootDir>/../src/financial/$1',
    '^@casper/health/(.*)$': '<rootDir>/../src/health/$1',
    '^@casper/ml/(.*)$': '<rootDir>/../src/ml/$1',
    '^@casper/recommendations/(.*)$': '<rootDir>/../src/recommendations/$1',
    '^@/(.*)$': '<rootDir>/../src/$1'
  },
  
  // Setup files
  setupFilesAfterEnv: [
    '<rootDir>/setup.ts'
  ],
  
  // Test timeout
  testTimeout: 30000,
  
  // Slow test threshold
  slowTestThreshold: 5000,
  
  // Max workers
  maxWorkers: '50%',
  
  // Verbose output
  verbose: true,
  
  // Test path ignore patterns
  testPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/coverage/'
  ],
  
  // Coverage path ignore patterns
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/tests/',
    '/examples/'
  ],
  
  // Reporters
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: '<rootDir>/test-results',
      outputName: 'junit.xml',
      ancestorSeparator: ' › ',
      suiteNameTemplate: '{filepath}',
      classNameTemplate: '{classname}',
      titleTemplate: '{title}'
    }]
  ]
};
