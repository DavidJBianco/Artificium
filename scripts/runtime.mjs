import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'

export const runtime = {
  version: '24.24.0',
  platform: 'darwin',
  arch: 'arm64',
  sha256: 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
  archive: resolve(process.env.ARTIFICIUM_NODE_ARCHIVE ?? '.cache/node.tar.gz'),
  executable: 'MacOS/node'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { stageNode } = await import('artificium-build')
  const { directory } = await stageNode({ ...runtime, parent: tmpdir(), license: 'Resources/Node-LICENSE' })
  await rm(directory, { recursive: true })
  console.log('Verified official runtime signature, version, CPU and OS')
}
