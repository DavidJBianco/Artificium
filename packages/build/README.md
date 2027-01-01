# artificium-build

Experimental ESM build dependency for Apple Silicon macOS. Install the locally packed archive as a development dependency for a trial. No registry or release publication is required.

~~~js
import { stageNode } from 'artificium-build'

const staged = await stageNode({
  archive, parent, version, sha256,
  platform: 'darwin', arch: 'arm64',
  executable: 'MacOS/node', license: 'Resources/Node-LICENSE'
})
~~~

Pass absolute paths to a local official Node tar.gz archive and an existing private scratch directory. Supply the reviewed version without a leading v and an independently pinned lowercase SHA-256 hex digest. Output names use slash-separated relative paths. Each component starts with an ASCII letter, digit, underscore or hyphen and may contain internal spaces and dots.

The helper checks a bounded snapshot, selects the exact executable and license, verifies the signature and probes the staged Node. It returns absolute paths in `directory`, `nodePath` and `licensePath`. On success, move the fresh tree into the app candidate or remove it. On failure, discard the candidate. Never use a working installation as scratch space.

Provision inputs separately. The helper performs no network requests and owns no cache. It targets trusted, pinned archives and can use several hundred MiB during decompression. The compressed and expanded limits are 96 and 320 MiB. Only use it in a build process. Preserve the Node license and sign the final bundle separately.
