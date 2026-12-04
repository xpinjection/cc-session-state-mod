import type { Register } from 'claude-code'

import { registerBand } from './band'
import { registerContextBlock } from './context/block'

export const register: Register = on => {
  registerContextBlock(on)
  registerBand(on)
}
