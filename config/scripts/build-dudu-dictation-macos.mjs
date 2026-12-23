#!/usr/bin/env node
import { buildSwiftCliHelper } from './swift-cli-helper-macos.mjs'

buildSwiftCliHelper({
  nativeDir: 'dudu-dictation',
  executable: 'dudu-dictation',
  // The first macOS with this speech engine; the app does not start the helper on older ones.
  minMacOs: '26.0',
  argv: process.argv.slice(2)
})
