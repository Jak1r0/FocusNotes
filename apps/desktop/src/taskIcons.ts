import {
  Archive,
  BookOpen,
  BriefcaseBusiness,
  Calendar,
  Dumbbell,
  Heart,
  Inbox,
  ListTodo,
  NotebookPen,
  Rocket,
  ShoppingBag,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import { QUADRANT_GRID_ORDER, type Quadrant } from '@focusnotes/core'
export { QUADRANT_GRID_ORDER }

export const QUADRANT_ICONS: Record<Quadrant, LucideIcon> = {
  'not-important-not-urgent': Archive,
  'important-not-urgent': Calendar,
  'not-important-urgent': Timer,
  'important-urgent': Rocket,
}

const LIST_ICONS = new Map<string, LucideIcon>([
  ['inbox', Inbox],
  ['work', BriefcaseBusiness],
  ['personal', NotebookPen],
  ['study', BookOpen],
  ['shopping', ShoppingBag],
  ['fitness', Dumbbell],
  ['wish', Heart],
])

export function listIcon(listId: string): LucideIcon {
  return LIST_ICONS.get(listId) ?? ListTodo
}
