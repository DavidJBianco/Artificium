import { defineTool, checkCatalog } from 'artificium-server'
import { z } from 'zod'

const typed = defineTool({
  name: 'length', description: 'Show length',
  inputSchema: z.strictObject({ label: z.string().transform(s => s.length), delta: z.number().default(1) }),
  run(input) {
    const n: number = input.label + input.delta
    // @ts-expect-error Zod has already transformed this string
    const raw: string = input.label
    return { content: [{ type: 'text', text: String(n) }] }
  }
})
checkCatalog({ tools: [typed] })
