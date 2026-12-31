import { parentPort } from 'node:worker_threads'

let position = 0
parentPort.on('message', offset => {
  position += offset
  parentPort.postMessage(position)
})
