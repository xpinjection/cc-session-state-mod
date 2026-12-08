import type { Register } from 'claude-code'

import { registerBand } from './band'
import { registerCacheBlock } from './cache/block'
import { registerContextBlock } from './context/block'
import { registerFiveHourBlock } from './five-hour/block'
import { registerWindows } from './five-hour/windows'
import { registerSevenDayBlock } from './seven-day/block'
import { registerSkillsBlock } from './skills/block'
import { registerSubagentsBlock } from './subagents/block'

export const register: Register = on => {
  registerContextBlock(on)
  registerCacheBlock(on)
  registerFiveHourBlock(on)
  registerSevenDayBlock(on)
  registerWindows(on)
  registerSubagentsBlock(on)
  registerSkillsBlock(on)
  registerBand(on)
}
