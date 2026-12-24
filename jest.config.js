const application = {
  preset: '@react-native/jest-preset',
  testMatch: [
    '<rootDir>/src/**/?(*.)+(spec|test).[jt]s?(x)',
    '<rootDir>/app/**/__tests__/**/*.test.[jt]s?(x)',
  ],
  modulePathIgnorePatterns: [
    '<rootDir>/app/instances/.*/styles/package.json',
    '<rootDir>/app/instances/.*/assets/images/package.json',
  ],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|@react-native-firebase|nanoid|domutils|domhandler|dom-serializer|domelementtype|entities)/)',
  ],
};

module.exports = {
  projects: [
    {displayName: 'app', ...application},
    {
      displayName: 'tooling',
      testEnvironment: 'node',
      modulePathIgnorePatterns: application.modulePathIgnorePatterns,
      testMatch: ['<rootDir>/app/__tests__/tooling/**/*.test.cjs'],
      // Exercise the real D3 packages in Node, independently of the native
      // component suite's mocks and React Native setup.
      transform: {
        '^.+\\.m?js$': ['babel-jest', {
          babelrc: false,
          configFile: false,
          presets: [['@babel/preset-env', {targets: {node: 'current'}}]],
        }],
      },
      transformIgnorePatterns: ['node_modules/(?!(d3-shape|d3-path)/)'],
    },
  ],
};
