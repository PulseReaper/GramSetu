import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BookOpenCheck, Check, Download, GraduationCap, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button, PageHeader, Panel, PanelHeader, RiskBadge } from '../../components/ui'
import { useApp } from '../../store/AppContext'

type LearningLevel = 'Beginner' | 'Letter' | 'Word' | 'Paragraph' | 'Story'
const levels: LearningLevel[] = ['Beginner', 'Letter', 'Word', 'Paragraph', 'Story']
const packs = [
  { title: 'Odia foundational literacy · Pack 1', size: '2.4 MB', detail: 'Letters, words and 12 audio prompts' },
  { title: 'Functional numeracy · Pack 2', size: '1.8 MB', detail: 'Everyday arithmetic and market exercises' },
  { title: 'Health & nutrition lesson', size: '3.1 MB', detail: 'Local foods, hygiene and safe water' },
]

export function EducationModule() {
  const { data } = useApp()
  const students = useMemo(() => data.households.flatMap((household) => household.members.filter((member) => member.age >= 5 && member.age <= 16).map((member) => ({ ...member, village: household.location.village }))).slice(0, 24), [data.households])
  const [attendance, setAttendance] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('gramsetu-attendance') ?? '{}') as Record<string, boolean> } catch { return {} }
  })
  const [learning, setLearning] = useState<Record<string, LearningLevel>>(() => {
    try { return JSON.parse(localStorage.getItem('gramsetu-learning') ?? '{}') as Record<string, LearningLevel> } catch { return {} }
  })
  const [className, setClassName] = useState('Class 4 · Chhanaghar UP School')

  useEffect(() => { localStorage.setItem('gramsetu-attendance', JSON.stringify(attendance)) }, [attendance])
  useEffect(() => { localStorage.setItem('gramsetu-learning', JSON.stringify(learning)) }, [learning])

  const chartData = levels.map((level) => ({ level, count: students.filter((student) => (learning[student.id] ?? 'Paragraph') === level).length }))
  const present = students.filter((student) => attendance[student.id] ?? true).length

  const downloadPack = (title: string) => {
    const content = `GramSetu offline lesson pack\n${title}\n\nThis demo download represents the offline lesson package. Production packages contain compressed text, images and audio with language metadata.\n`
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
    toast.success('Lesson pack downloaded for offline use.')
  }

  return <div className="page">
    <PageHeader eyebrow="MODULE 07 · EDUCATION" title="Shared-device classroom" description="Offline lesson packs, one-tap attendance and ASER-style learning levels. Changes persist on this device for the next teacher session." actions={<label className="class-picker"><GraduationCap size={17} /><select value={className} onChange={(event) => setClassName(event.target.value)}><option>Class 4 · Chhanaghar UP School</option><option>Class 5 · Balipatna UP School</option><option>Class 3 · Begunia UP School</option></select></label>} />
    <div className="summary-cards three"><div><span>Marked present</span><strong>{present}/{students.length}</strong><small>Today · shared device</small></div><div><span>Story level</span><strong>{chartData.find((item) => item.level === 'Story')?.count}</strong><small>ASER-style reading check</small></div><div><span>Offline packs</span><strong>{packs.length}</strong><small>Available without network</small></div></div>
    <div className="education-layout">
      <Panel flush><PanelHeader title={className} description="Tap attendance and select a reading level; saved automatically" action={<span className="demo-tag">LOCAL CLASSROOM</span>} /><div className="student-list">{students.map((student, index) => {
        const isPresent = attendance[student.id] ?? true
        const level = learning[student.id] ?? 'Paragraph'
        return <article key={student.id}><button className={isPresent ? 'attendance-toggle present' : 'attendance-toggle'} onClick={() => setAttendance((current) => ({ ...current, [student.id]: !isPresent }))} aria-label={`${isPresent ? 'Mark absent' : 'Mark present'}: ${student.name}`}>{isPresent ? <Check size={17} /> : <Users size={17} />}<span>{isPresent ? 'Present' : 'Absent'}</span></button><div className="student-name"><strong>{student.name}</strong><span>{student.village} · {student.age} years · Roll {String(index + 1).padStart(2, '0')}</span></div><label><span className="sr-only">Reading level for {student.name}</span><select value={level} onChange={(event) => setLearning((current) => ({ ...current, [student.id]: event.target.value as LearningLevel }))}>{levels.map((item) => <option key={item}>{item}</option>)}</select></label><RiskBadge value={level} /></article>
      })}</div></Panel>
      <div className="module-side-stack">
        <Panel flush><PanelHeader title="Class reading profile" description="Number of children at each level" /><div className="chart-wrap"><ResponsiveContainer width="100%" height={240}><BarChart data={chartData} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}><CartesianGrid stroke="#e4e5df" vertical={false} /><XAxis dataKey="level" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" radius={[3, 3, 0, 0]}>{chartData.map((entry, index) => <Cell key={entry.level} fill={index === 4 ? '#1f5f3f' : index >= 2 ? '#75947d' : '#d7a33d'} />)}</Bar></BarChart></ResponsiveContainer></div></Panel>
        <Panel flush><PanelHeader title="Offline lesson packs" description="Actual demo downloads; production packs include compressed audio" /><div className="lesson-list">{packs.map((pack) => <article key={pack.title}><BookOpenCheck size={20} /><div><strong>{pack.title}</strong><span>{pack.detail} · {pack.size}</span></div><Button variant="ghost" size="sm" onClick={() => downloadPack(pack.title)} aria-label={`Download ${pack.title}`}><Download size={17} /></Button></article>)}</div></Panel>
      </div>
    </div>
  </div>
}
