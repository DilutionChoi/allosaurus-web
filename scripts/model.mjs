import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'

const revision = '26a42cd0668c85e04a9e4061f3e52ed239e86d8f'
const base = `https://huggingface.co/allan-valin/allosaurus-onnx/resolve/${revision}/`
const target = new URL('../public/model/', import.meta.url)
const files = {
  'model.onnx': '4daef2400712ede5f93febac2c025863fc42f0c70ede6a3e78c9987bb1af01b2',
  'vocab.json': 'cadadb3855197cf6b4e72ed85342fd7ad054d069881eb12db2205da3cc3e5885',
}

await mkdir(target, { recursive: true })
for (const [name, expected] of Object.entries(files)) {
  const response = await fetch(new URL(name, base))
  if (!response.ok) throw new Error(`Cannot download ${name} (HTTP ${response.status})`)
  const data = new Uint8Array(await response.arrayBuffer())
  if (createHash('sha256').update(data).digest('hex') !== expected) {
    throw new Error(`Unexpected SHA-256 for ${name}`)
  }
  await writeFile(new URL(name, target), data)
  console.log(`Restored ${name}`)
}
