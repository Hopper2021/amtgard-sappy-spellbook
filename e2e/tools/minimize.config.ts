import base from '../../playwright.config'

// Runs e2e/tools/minimize.spec.ts against the same build as the suite.
export default { ...base, testDir: '.', testMatch: 'minimize.spec.ts', reporter: [['line']] as any, outputDir: '../reports/minimize' }
