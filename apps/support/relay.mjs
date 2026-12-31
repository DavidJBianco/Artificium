import { createConnection } from 'node:net'
import { endpoint } from './endpoint.mjs'

function fail() {
  console.error('Cannot reach the desktop server. Start it in the application and retry.')
  process.exit(1)
}

try {
  const socket = createConnection(endpoint())
  const deadline = setTimeout(fail, 3000)
  socket.on('error', fail)
  process.stdin.on('error', fail)
  process.stdout.on('error', fail)
  socket.once('connect', () => {
    clearTimeout(deadline)
    process.stdin.pipe(socket).pipe(process.stdout)
  })
  socket.once('close', () => {
    process.stdin.destroy()
    process.stdout.end()
  })
} catch {
  fail()
}
