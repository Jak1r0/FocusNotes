import { Modal, StyleSheet } from 'react-native'
import { ThemedPressable as Pressable, ThemedText as Text, ThemedView as View } from '../theme'
import { CalendarHeart, ChevronLeft } from 'lucide-react-native'
import type { TodoItem } from '@focusnotes/core'

interface Props {
  visible: boolean
  todos: TodoItem[]
  onClose(): void
  onEdit(todo: TodoItem): void
}

function daysUntil(iso: string, now: Date): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const target = new Date(iso)
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime()
  return Math.round((targetDay - today) / 86_400_000)
}

function label(days: number): string {
  if (days === 0) return '今天'
  return `${days}天后`
}

export function CountdownView({ visible, todos, onClose, onEdit }: Props) {
  const now = new Date()
  const upcoming = todos
    .filter((todo) => !todo.deleted && !todo.completed && todo.tags.includes('纪念日') && todo.dueAt)
    .map((todo) => ({ todo, days: daysUntil(todo.dueAt!, now) }))
    .filter((item) => item.days >= 0)
    .sort((a, b) => a.days - b.days || Date.parse(a.todo.dueAt!) - Date.parse(b.todo.dueAt!))

  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable style={styles.back} onPress={onClose} accessibilityLabel="返回"><ChevronLeft size={22} color="#0071e3" /></Pressable>
        <Text style={styles.heading}>倒数纪念日</Text>
        <View style={styles.back} />
      </View>
      <View style={styles.body}>
        <Text style={styles.intro}>未来的重要日子，按日期由近到远排列。</Text>
        {upcoming.length ? upcoming.map(({ todo, days }) => (
          <Pressable key={todo.id} style={styles.card} onPress={() => onEdit(todo)}>
            <View style={styles.icon}><CalendarHeart size={18} color="#0071e3" /></View>
            <View style={styles.cardText}>
              <Text style={styles.title} numberOfLines={2}>{todo.title}</Text>
              <Text style={styles.date}>{new Date(todo.dueAt!).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })}</Text>
            </View>
            <Text style={styles.days}>{label(days)}</Text>
          </Pressable>
        )) : <View style={styles.empty}>
          <CalendarHeart size={34} color="#8e8d93" />
          <Text style={styles.emptyTitle}>还没有纪念日</Text>
          <Text style={styles.emptyText}>新建待办时点「纪念日」，或用智能识别说出「明年十月一是生日」。</Text>
        </View>}
      </View>
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#d1d1d6' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 17, fontWeight: '600' },
  body: { flex: 1, paddingHorizontal: 18, paddingTop: 18 },
  intro: { marginBottom: 16, color: '#6e6e73', fontSize: 13, lineHeight: 19 },
  card: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10, padding: 14, borderRadius: 16, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: .04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#eef6ff' },
  cardText: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: '600' },
  date: { marginTop: 4, color: '#6e6e73', fontSize: 12 },
  days: { color: '#0071e3', fontSize: 15, fontWeight: '700' },
  empty: { minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyTitle: { marginTop: 6, fontSize: 16, fontWeight: '600' },
  emptyText: { maxWidth: 260, color: '#6e6e73', fontSize: 12, lineHeight: 18, textAlign: 'center' },
})
