# Artificium API guide

**Local candidate 0.1.0** · [Setup](developer-guide.md#run-the-pilot) · [Troubleshooting](developer-guide.md#troubleshooting) · [Package manifest](../packages/build/package.json)

| Package | Named export | Use it to |
| --- | --- | --- |
| `artificium-build` | [`stageNode(options)`](#stagenode) | Prepare a verified Node executable and its license for a macOS bundle. |

This is the complete public API at this revision. Import from the package root. The apps, test drivers and build scripts are examples and tooling. The synthetic MCP tools `list_documents` and `list_notes` belong to the apps. Shared server and desktop libraries are [planned](roadmap.md#delivery-gates).

## stageNode

~~~js
import { stageNode } from 'artificium-build'

const { directory, nodePath, licensePath } = await stageNode(options)
~~~

**Signature** — `stageNode(options: StageOptions): Promise<StagedNode>`. The type names below describe plain JavaScript objects. The package ships ESM JavaScript. Use Node 22 or 24 on an Apple Silicon Mac for staging. The Node version running your build can differ from the version you bundle.

### StageOptions

Pass one object. All eight properties are required strings.

| Property | Meaning | Example |
| --- | --- | --- |
| `archive` | Absolute path to an existing official Node tar.gz file. The file name is arbitrary. | `resolve('.cache/node.tar.gz')` |
| `parent` | Absolute path to an existing, writable, caller-controlled scratch directory. | `scratch` in the example below |
| `version` | Target Node version with three numeric components and no leading `v`. | `'24.24.0'` |
| `platform` | Target OS. Only Darwin is supported. | `'darwin'` |
| `arch` | Target CPU. Only Apple Silicon is supported. | `'arm64'` |
| `sha256` | Independently reviewed digest of the compressed archive, 64 lowercase hexadecimal characters. | [Reference pin](../scripts/runtime.mjs) |
| `executable` | Destination relative to the fresh staging directory. | `'MacOS/node'` |
| `license` | Distinct destination relative to the same directory. | `'Resources/Node-LICENSE.txt'` |

Use forward slashes in destinations. Each component starts with an ASCII letter, digit, underscore or hyphen. Subsequent characters may also include dots and spaces, except at the end. Keep the paths distinct under case folding. Neither file can be an ancestor of the other. Absolute input paths can contain spaces and Unicode.

### StagedNode

The promise resolves after the strict native signature check and a probe of the staged executable's version, platform and architecture. Each result property is an absolute path string.

| Property | What it points to |
| --- | --- |
| `directory` | New private directory under `parent`, unique to this call. |
| `nodePath` | Runnable Node executable under `directory` at `executable`. |
| `licensePath` | Unmodified Node license bytes under `directory` at `license`. |

**Ownership.** The caller owns the result on success. Move `directory` into a fresh bundle as `Contents` before adding the rest of the app, or copy both files into the candidate and remove `directory`. Paths in the original result become stale after a move. Sign and verify the assembled app separately. See the [example builder](../scripts/build.mjs).

**Failures.** Await the call and handle rejection. Unsupported targets, invalid arguments, archive or filesystem errors, failed verification and timeouts all reject. The helper attempts to remove its own incomplete directory. Discard the enclosing failed candidate and surface cleanup failures. Error wording can change. See the [diagnostic table](developer-guide.md#troubleshooting).

**Execution cost.** The helper reads a bounded snapshot, hashes it and selects exactly one regular `bin/node` and `LICENSE` under `node-v<version>-darwin-arm64/`. It ignores unrelated links. The compressed and expanded limits are 96 and 320 MiB, with at most 20,000 entries. Node and its license are limited to 192 and 2 MiB respectively. Decompression and native checks block the calling thread. Each subprocess has a 10-second timeout. Use this in a build process. The helper performs no downloads or cache updates.

## Run a complete example

After [provisioning the archive and creating the package](developer-guide.md#run-the-pilot), run these commands from the Artificium root in a POSIX shell. They create an isolated project and use the local package without a workspace link. Keep the same shell for the final command.

~~~sh
archive="$PWD/.cache/node.tar.gz"
package="$PWD/out/artificium-build-0.1.0.tgz"
example="$(mktemp -d)"
cd "$example"
printf '%s\n' '{"private":true}' > package.json
npm install --offline --ignore-scripts --no-audit --no-fund --save-dev "$package"
~~~

Save this as `stage-example.mjs` in that temporary project. If you provisioned a different archive location, set `archive` in the shell to its absolute path before running the command.

~~~js
import { stageNode } from 'artificium-build'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

const scratch = await mkdtemp(join(tmpdir(), 'stage-example-'))
try {
  const result = await stageNode({
    archive: process.argv[2],
    parent: scratch,
    version: '24.24.0',
    platform: 'darwin',
    arch: 'arm64',
    sha256: 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
    executable: 'MacOS/node',
    license: 'Resources/Node-LICENSE'
  })
  for (const file of [result.nodePath, result.licensePath]) {
    if (!(await stat(file)).isFile()) throw Error('Expected a file')
    console.log(relative(result.directory, file))
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}
~~~

~~~sh
node stage-example.mjs "$archive"
~~~

Expect `MacOS/node` and `Resources/Node-LICENSE` on separate lines. The script removes its staging tree even on failure. The temporary npm project remains available for experimentation. Change only `license` to `'Resources/Node-LICENSE.txt'` to try Tabula's layout. To test a rejection, change one digest character in the example, run it again and expect `Archive digest mismatch` before any executable runs.
