import { adjust } from './adjust'
import { common } from './common'
import { exportStrings } from './export'
import { filter } from './filter'
import { library } from './library'
import { scan } from './scan'

export const strings = { common, library, scan, adjust, filter, export: exportStrings }
export type Namespace = keyof typeof strings
