import { stage, verifyMac } from './archive.mjs'

/** Stage a reviewed local archive under a caller-owned scratch directory. */
export async function stageNode(options) {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') {
    throw Error('Node staging requires an Apple Silicon Mac')
  }
  return stage(options, verifyMac)
}
