import './style.css'
import { Timer, idleState, formatMs, type Plan, type TimerState } from './timer'
import { VISUALS, type Visual, type VisualId } from './visuals'
import { BUILTIN_PRESETS, describePlan, loadCustomPresets, saveCustomPresets } from './presets'
import { TaskStore, labelColor, type Task } from './tasks'
import { Alerter, type AlertSettings } from './alerts'
import { logSession } from './history'
import { load, save } from './storage'
import { h } from './dom'

// ---------- state ----------
interface Settings extends AlertSettings {
  visual: VisualId
}
const settings: Settings = { visual: 'pie', mode: 'gentle', escalate: true, volume: 0.6, ...load('settings', {}) }
if (!(settings.visual in VISUALS)) settings.visual = 'pie'

let customPresets = loadCustomPresets()
const savedTimer = load<TimerState | null>('timer', null)
const timer = new Timer(savedTimer ?? idleState(BUILTIN_PRESETS[2]))
const tasks = new TaskStore()
const alerter = new Alerter(settings)

function saveSettings() {
  save('settings', settings)
  alerter.update(settings)
}

// ---------- layout ----------
const app = document.querySelector<HTMLDivElement>('#app')!

const phaseEl = h('span', { class: 'phase' })
const roundEl = h('span', { class: 'round' })
const taskNowEl = h('div', { class: 'task-now' })
const visualWrap = h('div', { class: 'visual-wrap' })
const timeEl = h('div', { class: 'time', 'aria-live': 'off' })
const controlsEl = h('div', { class: 'controls' })
const stylesEl = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Countdown style' })
const presetsEl = h('div', { class: 'presets' })
const customEl = h('details', { class: 'custom' })
const settingsEl = h('div', { class: 'settings' })

const timerCard = h(
  'section',
  { class: 'card timer-card' },
  h('div', { class: 'phase-line' }, phaseEl, roundEl),
  taskNowEl,
  visualWrap,
  timeEl,
  controlsEl,
  h('h3', {}, 'Start a block'),
  presetsEl,
  customEl,
  h('h3', {}, 'Look and sound'),
  stylesEl,
  settingsEl,
)

const taskForm = h('form', { class: 'task-form' })
const taskList = h('ul', { class: 'task-list' })
const doneList = h('ul', { class: 'task-list done' })
const doneDetails = h('details', { class: 'done-details' }, h('summary', {}), doneList)
const labelOptions = h('datalist', { id: 'labels' })
const tasksCard = h(
  'section',
  { class: 'card tasks-card' },
  h('h2', {}, 'Tasks'),
  taskForm,
  labelOptions,
  taskList,
  doneDetails,
)

const overlay = h('div', { class: 'alert-overlay', hidden: true, role: 'alertdialog', 'aria-modal': 'true' })

app.append(h('main', { class: 'layout' }, timerCard, tasksCard), overlay)

// ---------- countdown visual ----------
let visual: Visual
function mountVisual() {
  visual = VISUALS[settings.visual].create()
  visualWrap.replaceChildren(visual.el)
  render()
}

function renderStyles() {
  stylesEl.replaceChildren(
    ...(Object.keys(VISUALS) as VisualId[]).map((id) =>
      h(
        'button',
        {
          type: 'button',
          class: id === settings.visual ? 'seg active' : 'seg',
          'aria-pressed': String(id === settings.visual),
          onClick: () => {
            settings.visual = id
            saveSettings()
            renderStyles()
            mountVisual()
          },
        },
        VISUALS[id].label,
      ),
    ),
  )
}

// ---------- controls ----------
function startPlan(plan: Plan) {
  alerter.unlock()
  timer.start(plan)
}

function renderControls() {
  const s = timer.state
  const btn = (label: string, onClick: () => void, cls = '') =>
    h('button', { type: 'button', class: `btn ${cls}`, onClick }, label)
  const items: HTMLElement[] = []
  if (s.status === 'idle') {
    items.push(btn(`Start ${s.plan.name}`, () => startPlan(s.plan), 'primary big'))
  } else if (s.status === 'running') {
    items.push(btn('Pause', () => timer.pause(), 'big'))
    items.push(btn('+5 min', () => timer.addMinutes(5)))
    items.push(btn('Stop', () => timer.stop(), 'quiet'))
  } else if (s.status === 'paused') {
    items.push(btn('Resume', () => (alerter.unlock(), timer.resume()), 'primary big'))
    items.push(btn('Stop', () => timer.stop(), 'quiet'))
  }
  controlsEl.replaceChildren(...items)
}

function renderPresets() {
  const busy = timer.state.status !== 'idle'
  const chip = (p: Plan, custom: boolean) =>
    h(
      'span',
      { class: 'chip-wrap' },
      h(
        'button',
        {
          type: 'button',
          class: 'chip',
          disabled: busy,
          title: busy ? 'Stop the current timer to switch' : `Start now: ${describePlan(p)}`,
          onClick: () => startPlan(p),
        },
        h('strong', {}, p.name),
        h('small', {}, describePlan(p)),
      ),
      custom &&
        h(
          'button',
          {
            type: 'button',
            class: 'chip-x',
            title: `Delete ${p.name}`,
            'aria-label': `Delete preset ${p.name}`,
            onClick: () => {
              customPresets = customPresets.filter((c) => c !== p)
              saveCustomPresets(customPresets)
              renderPresets()
            },
          },
          '×',
        ),
    )
  presetsEl.replaceChildren(
    ...BUILTIN_PRESETS.map((p) => chip(p, false)),
    ...customPresets.map((p) => chip(p, true)),
  )
}

function renderCustomForm() {
  const num = (name: string, label: string, value: number, min: number, max: number) =>
    h('label', {}, label, h('input', { type: 'number', name, value, min, max, step: 1, required: true }))
  const form = h(
    'form',
    {
      class: 'custom-form',
      onSubmit: (e: SubmitEvent) => {
        e.preventDefault()
        const fd = new FormData(form)
        const plan: Plan = {
          name: String(fd.get('name') || '').trim() || 'Custom',
          focusMin: Math.max(1, Number(fd.get('focus'))),
          breakMin: Math.max(0, Number(fd.get('break'))),
          rounds: Math.max(1, Number(fd.get('rounds'))),
        }
        if ((e.submitter as HTMLButtonElement | null)?.value === 'save') {
          customPresets.push(plan)
          saveCustomPresets(customPresets)
          renderPresets()
        } else if (timer.state.status === 'idle') {
          startPlan(plan)
        }
      },
    },
    h('label', {}, 'Name', h('input', { name: 'name', placeholder: 'e.g. Study block', maxlength: 30 })),
    num('focus', 'Focus (min)', 30, 1, 240),
    num('break', 'Break (min)', 5, 0, 60),
    num('rounds', 'Rounds', 3, 1, 12),
    h(
      'div',
      { class: 'row' },
      h('button', { type: 'submit', class: 'btn primary', value: 'start' }, 'Start'),
      h('button', { type: 'submit', class: 'btn', value: 'save' }, 'Save as preset'),
    ),
  )
  customEl.replaceChildren(h('summary', {}, 'Custom focus block…'), form)
}

function renderSettings() {
  const modeBtn = (mode: AlertSettings['mode'], label: string) =>
    h(
      'button',
      {
        type: 'button',
        class: settings.mode === mode ? 'seg active' : 'seg',
        'aria-pressed': String(settings.mode === mode),
        onClick: () => {
          settings.mode = mode
          saveSettings()
          renderSettings()
          alerter.preview(mode)
        },
      },
      label,
    )
  settingsEl.replaceChildren(
    h('div', { class: 'setting' }, h('span', {}, 'Alert'), h('div', { class: 'segmented' }, modeBtn('gentle', 'Gentle chime'), modeBtn('loud', 'Loud beeps'), modeBtn('silent', 'Silent'))),
    settings.mode === 'silent'
      ? h('p', { class: 'setting-note' }, 'Visual only: the screen flashes and a silent notification appears. No sound.')
      : h(
      'label',
      { class: 'setting' },
      h('span', {}, 'Volume'),
      h('input', {
        type: 'range',
        min: 0.1,
        max: 1,
        step: 0.05,
        value: settings.volume,
        onChange: (e: Event) => {
          settings.volume = Number((e.target as HTMLInputElement).value)
          saveSettings()
          alerter.preview(settings.mode)
        },
      }),
    ),
    h(
      'label',
      { class: 'setting check' },
      h('input', {
        type: 'checkbox',
        checked: settings.escalate,
        onChange: (e: Event) => {
          settings.escalate = (e.target as HTMLInputElement).checked
          saveSettings()
        },
      }),
      h('span', {}, settings.mode === 'silent' ? 'Flash harder if I ignore it' : 'Get louder if I ignore it'),
    ),
  )
}

// ---------- tasks ----------
function renderTaskForm() {
  const title = h('input', { name: 'title', placeholder: 'What do you need to do?', required: true, maxlength: 120, autocomplete: 'off' })
  const label = h('input', { name: 'label', placeholder: 'Label', list: 'labels', maxlength: 24, autocomplete: 'off' })
  taskForm.replaceChildren(title, label, h('button', { type: 'submit', class: 'btn primary' }, 'Add'))
  taskForm.onsubmit = (e) => {
    e.preventDefault()
    if (!title.value.trim()) return
    tasks.add(title.value, label.value)
    title.value = ''
    title.focus()
  }
}

function labelChip(label: string) {
  return label ? h('span', { class: 'label', style: { '--c': labelColor(label) } }, label) : null
}

function taskItem(t: Task) {
  const isCurrent = timer.state.taskId === t.id
  const s = timer.state
  return h(
    'li',
    { class: isCurrent ? 'task current' : 'task' },
    h('input', {
      type: 'checkbox',
      checked: t.done,
      'aria-label': `Mark ${t.title} ${t.done ? 'not done' : 'done'}`,
      onChange: () => tasks.setDone(t.id, !t.done),
    }),
    h('span', { class: 'task-title' }, t.title),
    labelChip(t.label),
    !t.done &&
      h(
        'button',
        {
          type: 'button',
          class: 'btn small primary',
          title: s.status === 'idle' ? `Start ${s.plan.name} on this task` : 'Switch the running timer to this task',
          onClick: () => {
            timer.setTask(t.id)
            if (timer.state.status === 'idle') startPlan(timer.state.plan)
          },
        },
        isCurrent && s.status !== 'idle' ? 'Now' : s.status === 'idle' ? '▶ Start' : 'Switch',
      ),
    h(
      'button',
      {
        type: 'button',
        class: 'icon-btn',
        'aria-label': `Delete ${t.title}`,
        title: 'Delete',
        onClick: () => {
          if (timer.state.taskId === t.id) timer.setTask(null)
          tasks.remove(t.id)
        },
      },
      '×',
    ),
  )
}

function renderTasks() {
  const open = tasks.tasks.filter((t) => !t.done)
  const done = tasks.tasks.filter((t) => t.done)
  taskList.replaceChildren(
    ...(open.length ? open.map(taskItem) : [h('li', { class: 'empty' }, 'Add one small task. Then press ▶ Start.')]),
  )
  doneList.replaceChildren(...done.slice().reverse().map(taskItem))
  doneDetails.hidden = done.length === 0
  doneDetails.querySelector('summary')!.textContent = `Done (${done.length})`
  labelOptions.replaceChildren(...tasks.labels().map((l) => h('option', { value: l })))
}

// ---------- alert overlay ----------
let urgentTimer = 0
function showOverlay() {
  const s = timer.state
  const task = tasks.get(s.taskId)
  const btn = (label: string, onClick: () => void, cls = '') =>
    h('button', { type: 'button', class: `btn big ${cls}`, onClick: () => { alerter.unlock(); onClick() } }, label)
  const choices: HTMLElement[] = []
  let heading: string
  if (s.phase === 'focus') {
    const last = !timer.hasMoreRounds()
    heading = last && s.plan.rounds > 1 ? 'Cycle complete! 🎉' : 'Focus block done 🎉'
    if (s.plan.breakMin > 0) choices.push(btn(`Take a ${s.plan.breakMin} min break`, () => timer.startBreak(), 'primary'))
    choices.push(btn(`Keep going: ${s.plan.focusMin} more min`, () => timer.startNextFocus(), s.plan.breakMin > 0 ? '' : 'primary'))
    if (s.plan.focusMin !== 5) choices.push(btn('5 more minutes', () => timer.addMinutes(5)))
    if (task && !task.done)
      choices.push(btn('Task finished ✓', () => { tasks.setDone(task.id, true); timer.setTask(null); timer.stop() }))
  } else {
    heading = 'Break is over ⏰'
    const next = Math.min(s.round + 1, s.plan.rounds)
    choices.push(btn(`Start focus (round ${next} of ${s.plan.rounds})`, () => timer.startNextFocus(), 'primary'))
    choices.push(btn('5 more minutes of break', () => timer.addMinutes(5)))
  }
  choices.push(btn('Stop for now', () => timer.stop(), 'quiet'))
  overlay.replaceChildren(
    h(
      'div',
      { class: 'alert-box' },
      h('h2', {}, heading),
      task ? h('p', { class: 'alert-task' }, task.title) : null,
      h('p', { class: 'alert-ask' }, settings.mode === 'silent' ? "What's next? Pick one to close this." : "What's next? Pick one to silence the alert."),
      h('div', { class: 'alert-choices' }, ...choices),
    ),
  )
  overlay.hidden = false
  document.body.classList.add('alerting')
  clearTimeout(urgentTimer)
  overlay.classList.remove('urgent')
  // Ignored for 30 seconds: the flashing gets stronger (on top of any sound).
  if (settings.escalate) urgentTimer = window.setTimeout(() => overlay.classList.add('urgent'), 30_000)
  ;(choices[0] as HTMLButtonElement).focus()
  alerter.start(heading, task ? task.title : 'Pick what to do next.')
}

function hideOverlay() {
  clearTimeout(urgentTimer)
  overlay.classList.remove('urgent')
  overlay.hidden = true
  document.body.classList.remove('alerting')
  alerter.stop()
}

// Escape must not quietly dismiss the alert.
overlay.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') e.preventDefault()
})

// ---------- render loop ----------
let titleFlip = false
function render() {
  const s = timer.state
  const remaining = timer.remaining()
  document.body.dataset.phase = s.phase
  document.body.dataset.status = s.status
  phaseEl.textContent = s.status === 'idle' ? 'Ready' : s.phase === 'focus' ? 'Focus' : 'Break'
  roundEl.textContent = s.plan.rounds > 1 && s.status !== 'idle' ? `Round ${s.round} of ${s.plan.rounds}` : s.plan.name
  const task = tasks.get(s.taskId)
  taskNowEl.replaceChildren(
    h(
      'span',
      {},
      task ? h('span', {}, task.title) : h('span', { class: 'muted' }, 'No task picked. Press ▶ on a task, or just start.'),
      task ? labelChip(task.label) : null,
    ),
  )
  timeEl.textContent = formatMs(remaining)
  visual?.update(timer.fraction(), s.status === 'running')

  if (s.status === 'alerting') {
    titleFlip = !titleFlip
    document.title = titleFlip ? "⏰ Time's up!" : '👉 Pick what is next'
  } else if (s.status === 'idle') {
    document.title = 'Focus Timer'
  } else {
    const label = s.phase === 'focus' ? task?.title ?? 'Focus' : 'Break'
    document.title = `${formatMs(remaining)} ${s.status === 'paused' ? '⏸ ' : ''}· ${label}`
  }
}

timer.onChange((s, prev) => {
  save('timer', s)
  if (prev.status === 'running' && s.status === 'alerting' && s.phase === 'focus') {
    const task = tasks.get(s.taskId)
    logSession({
      start: s.startedAt,
      end: Date.now(),
      minutes: Math.round(s.durationMs / 60_000),
      taskId: s.taskId,
      title: task?.title ?? '',
      label: task?.label ?? '',
    })
  }
  if (s.status === 'alerting' && prev.status !== 'alerting') showOverlay()
  if (s.status !== 'alerting' && prev.status === 'alerting') hideOverlay()
  if (s.status !== prev.status || s.taskId !== prev.taskId || s.plan !== prev.plan) {
    renderControls()
    renderPresets()
    renderTasks()
  }
  render()
})

tasks.onChange(() => {
  renderTasks()
  render()
})

// Hidden windows throttle timers to about once a second, which is still fine:
// the engine works from the stored end time.
setInterval(() => {
  timer.tick()
  render()
}, 250)

// ---------- boot ----------
renderStyles()
renderControls()
renderPresets()
renderCustomForm()
renderSettings()
renderTaskForm()
renderTasks()
mountVisual()
timer.tick()
if (timer.state.status === 'alerting') showOverlay()
