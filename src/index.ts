import type { Register } from 'claude-code'

import { registerBand } from './band'
import { registerCacheBlock } from './cache/block'
import { registerContextBlock } from './context/block'

export const register: Register = on => {
  registerContextBlock(on)
  registerCacheBlock(on)
  registerBand(on)
}
