import './style.css'
import { Timer, idleState, formatMs, type Plan, type TimerState } from './timer'
import { VISUALS, type Visual, type VisualId } from './visuals'
import { BUILTIN_PRESETS, describePlan, loadCustomPresets, saveCustomPresets } from './presets'
import { TaskStore, labelColor, type Task } from './tasks'
import { Alerter, type AlertSettings } from './alerts'
import { logSession, loadSessions, clearSessions, summarize, rangeStart, type Range } from './history'
import { miniSupported, openMini, type MiniParts } from './mini'
import { load, save } from './storage'
import * as desktop from './desktop'
import { h } from './dom'

// ---------- state ----------
interface Settings extends AlertSettings {
  visual: VisualId
  nudgeMin: number // 0 = off
  idleRemindMin: number // 0 = off
  awayReminder: boolean // notify when leaving the app while a focus block runs
  awayMin: number // desktop: ask "still with me?" after this long without input during focus; 0 = off
}
const settings: Settings = {
  visual: 'pie',
  mode: 'gentle',
  escalate: true,
  volume: 0.6,
  nudgeMin: 0,
  idleRemindMin: 15,
  // On by default on phones and tablets, where leaving the app is the usual way to drift.
  awayReminder: window.matchMedia('(pointer: coarse)').matches,
  awayMin: 5,
  ...load('settings', {}),
}
if (!(settings.visual in VISUALS)) settings.visual = 'pie'

let customPresets = loadCustomPresets()
const savedTimer = load<TimerState | null>('timer', null)
const timer = new Timer(savedTimer ?? idleState(BUILTIN_PRESETS[2]))
const tasks = new TaskStore()
const alerter = new Alerter(settings)
let historyRange: Range = 'today'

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
const toastEl = h('div', { class: 'toast', role: 'status', hidden: true })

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
const tasksCard = h('section', { class: 'card tasks-card' }, h('h2', {}, 'Tasks'), taskForm, labelOptions, taskList, doneDetails)
const historyCard = h('section', { class: 'card history-card' })

const overlay = h('div', { class: 'alert-overlay', hidden: true, role: 'alertdialog', 'aria-modal': 'true' })

app.append(
  h('main', { class: 'layout' }, timerCard, h('div', { class: 'side' }, tasksCard, historyCard)),
  overlay,
  toastEl,
)

// ---------- countdown visual ----------
let visual: Visual
let mini: MiniParts | null = null
let miniVisual: Visual | null = null

function mountVisual() {
  visual = VISUALS[settings.visual].create()
  visualWrap.replaceChildren(visual.el)
  if (mini) {
    miniVisual = VISUALS[settings.visual].create()
    mini.visualWrap.replaceChildren(miniVisual.el)
  }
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
  idleReminder = false
  timer.start(plan)
}

type Btn = { label: string; run: () => void; cls?: string }

function controlButtons(compact: boolean): Btn[] {
  const s = timer.state
  if (s.status === 'idle') return [{ label: compact ? 'Start' : `Start ${s.plan.name}`, run: () => startPlan(s.plan), cls: 'primary big' }]
  if (s.status === 'running')
    return [
      { label: 'Pause', run: () => timer.pause(), cls: 'big' },
      { label: '+5', run: () => timer.addMinutes(5) },
      ...(compact ? [] : [{ label: 'Stop', run: () => timer.stop(), cls: 'quiet' }]),
    ]
  if (s.status === 'paused')
    return [
      { label: 'Resume', run: () => (alerter.unlock(), timer.resume()), cls: 'primary big' },
      ...(compact ? [] : [{ label: 'Stop', run: () => timer.stop(), cls: 'quiet' }]),
    ]
  return []
}

function buttonsIn(doc: Document, list: Btn[], extraCls = ''): HTMLButtonElement[] {
  return list.map((b) => {
    const el = doc.createElement('button')
    el.type = 'button'
    el.className = `btn ${b.cls ?? ''} ${extraCls}`.trim()
    el.textContent = b.label
    el.addEventListener('click', () => {
      alerter.unlock()
      b.run()
    })
    return el
  })
}

function renderControls() {
  const items = buttonsIn(document, controlButtons(false))
  if (desktop.isDesktop) {
    const on = desktop.isCompact()
    items.push(
      h(
        'button',
        {
          type: 'button',
          class: on ? 'btn active-toggle mini-toggle' : 'btn mini-toggle',
          title: 'Shrink to a small window that stays on top of your other windows',
          onClick: () => void toggleCompact(),
        },
        on ? 'Full window' : 'Mini mode ⧉',
      ),
    )
  } else if (miniSupported()) {
    items.push(
      h(
        'button',
        {
          type: 'button',
          class: mini ? 'btn active-toggle' : 'btn',
          title: 'A small timer window that stays on top of your other windows',
          onClick: () => void toggleMini(),
        },
        mini ? 'Close mini timer' : 'Mini timer ⧉',
      ),
    )
  }
  controlsEl.replaceChildren(...items)
  if (mini) mini.controls.replaceChildren(...buttonsIn(mini.win.document, controlButtons(true), 'small'))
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
  presetsEl.replaceChildren(...BUILTIN_PRESETS.map((p) => chip(p, false)), ...customPresets.map((p) => chip(p, true)))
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

function minuteSelect(label: string, value: number, options: number[], onPick: (v: number) => void, offLabel = 'Off') {
  return h(
    'label',
    { class: 'setting' },
    h('span', {}, label),
    h(
      'select',
      {
        onChange: (e: Event) => {
          onPick(Number((e.target as HTMLSelectElement).value))
          saveSettings()
        },
      },
      ...options.map((m) => h('option', { value: m, selected: m === value }, m === 0 ? offLabel : `${m} min`)),
    ),
  )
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
    ...nodes(
    h(
      'div',
      { class: 'setting' },
      h('span', {}, 'Alert'),
      h('div', { class: 'segmented' }, modeBtn('gentle', 'Gentle chime'), modeBtn('loud', 'Loud beeps'), modeBtn('silent', 'Silent')),
    ),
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
    desktop.isDesktop &&
      h(
        'label',
        { class: 'setting check' },
        h('input', {
          type: 'checkbox',
          checked: autostartOn,
          onChange: (e: Event) => {
            autostartOn = (e.target as HTMLInputElement).checked
            void desktop.setAutostart(autostartOn)
          },
        }),
        h('span', {}, 'Start with Windows (in the tray)'),
      ),
    desktop.isDesktop &&
      minuteSelect("Ask if I'm away from the PC during focus for", settings.awayMin, [0, 2, 5, 10, 15], (v) => (settings.awayMin = v)),
    !desktop.isDesktop &&
    h(
      'label',
      { class: 'setting check' },
      h('input', {
        type: 'checkbox',
        checked: settings.awayReminder,
        onChange: (e: Event) => {
          settings.awayReminder = (e.target as HTMLInputElement).checked
          saveSettings()
          if (settings.awayReminder) alerter.unlock() // asks for notification permission
        },
      }),
      h('span', {}, 'Remind me to come back if I leave during focus'),
    ),
    minuteSelect('Nudge me every', settings.nudgeMin, [0, 5, 10, 15, 20, 30], (v) => (settings.nudgeMin = v)),
    minuteSelect('Remind me if nothing is running for', settings.idleRemindMin, [0, 5, 10, 15, 30, 60], (v) => {
      settings.idleRemindMin = v
      scheduleIdleReminder()
    }),
  ),
  )
}

function nodes(...items: (Node | false | null | undefined)[]): Node[] {
  return items.filter((x): x is Node => !!x)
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

function startTask(t: Task) {
  timer.setTask(t.id)
  if (timer.state.status === 'idle') startPlan(timer.state.plan)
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
          onClick: () => startTask(t),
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
  taskList.replaceChildren(...(open.length ? open.map(taskItem) : [h('li', { class: 'empty' }, 'Add one small task. Then press ▶ Start.')]))
  doneList.replaceChildren(...done.slice().reverse().map(taskItem))
  doneDetails.hidden = done.length === 0
  doneDetails.querySelector('summary')!.textContent = `Done (${done.length})`
  labelOptions.replaceChildren(...tasks.labels().map((l) => h('option', { value: l })))
}

// ---------- history ----------
let confirmClear = false
let confirmTimer = 0
function renderHistory() {
  const from = rangeStart(historyRange)
  const sum = summarize(loadSessions(), from)
  const tasksDone = tasks.tasks.filter((t) => t.done && (t.doneAt ?? 0) >= from).length
  const hours = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`)
  const rangeBtn = (r: Range, label: string) =>
    h(
      'button',
      {
        type: 'button',
        class: historyRange === r ? 'seg active' : 'seg',
        'aria-pressed': String(historyRange === r),
        onClick: () => {
          historyRange = r
          renderHistory()
        },
      },
      label,
    )
  const max = Math.max(1, ...sum.byLabel.map((l) => l.minutes))
  const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
  const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

  historyCard.replaceChildren(h('div', { class: 'history-inner' },
    h('div', { class: 'history-head' }, h('h2', {}, 'History'), h('div', { class: 'segmented' }, rangeBtn('today', 'Today'), rangeBtn('week', '7 days'), rangeBtn('all', 'All'))),
    h(
      'div',
      { class: 'stats' },
      h('div', { class: 'stat' }, h('strong', {}, hours(sum.minutes)), h('span', {}, 'focused')),
      h('div', { class: 'stat' }, h('strong', {}, String(sum.blocks)), h('span', {}, sum.blocks === 1 ? 'block' : 'blocks')),
      h('div', { class: 'stat' }, h('strong', {}, String(tasksDone)), h('span', {}, tasksDone === 1 ? 'task done' : 'tasks done')),
    ),
    sum.byLabel.length > 0 &&
      h(
        'div',
        { class: 'by-label' },
        ...sum.byLabel.map((l) =>
          h(
            'div',
            { class: 'label-row' },
            h('span', { class: 'label-name' }, l.label),
            h('span', { class: 'label-bar' }, h('span', { style: { width: `${(100 * l.minutes) / max}%`, '--c': l.label === 'No label' ? '#8a8da6' : labelColor(l.label) } })),
            h('span', { class: 'label-min' }, hours(l.minutes)),
          ),
        ),
      ),
    sum.blocks === 0
      ? h('p', { class: 'empty' }, historyRange === 'today' ? 'No focus blocks yet today. A 5 minute one counts!' : 'No focus blocks in this range yet.')
      : h(
          'div',
          { class: 'days' },
          ...sum.byDay.map((d) =>
            h(
              'div',
              { class: 'day' },
              h('h4', {}, dayFmt.format(new Date(d.day))),
              h(
                'ul',
                { class: 'session-list' },
                ...d.sessions.map((s) =>
                  h(
                    'li',
                    {},
                    h('span', { class: 'session-time' }, timeFmt.format(new Date(s.start))),
                    h('span', { class: 'session-min' }, `${s.minutes} min`),
                    h('span', { class: 'session-title' }, s.title || 'Focus block'),
                    labelChip(s.label),
                  ),
                ),
              ),
            ),
          ),
        ),
    loadSessions().length > 0 &&
      h(
        'button',
        {
          type: 'button',
          class: confirmClear ? 'btn small danger' : 'btn small quiet',
          onClick: () => {
            if (confirmClear) clearSessions()
            confirmClear = !confirmClear
            renderHistory()
            // The "are you sure" state only lasts a few seconds.
            clearTimeout(confirmTimer)
            if (confirmClear)
              confirmTimer = window.setTimeout(() => {
                confirmClear = false
                renderHistory()
              }, 5000)
          },
        },
        confirmClear ? 'Click again to erase all history' : 'Clear history',
      ),
  ))
}

// ---------- prompts (timer alert and idle reminder) ----------
interface Prompt {
  kind: 'timer' | 'idle' | 'away'
  heading: string
  task?: string
  ask: string
  choices: Btn[]
}

let idleReminder = false
let awayPrompt = false
let userPresent = true // desktop: false while the PC has had no input for a while
let autostartOn = false
let nextIdleAt = 0

function scheduleIdleReminder(fromNow = settings.idleRemindMin) {
  nextIdleAt = fromNow > 0 ? Date.now() + fromNow * 60_000 : 0
}

function currentPrompt(): Prompt | null {
  const s = timer.state
  const ask = settings.mode === 'silent' ? "What's next? Pick one to close this." : "What's next? Pick one to silence the alert."
  if (s.status === 'alerting') {
    const task = tasks.get(s.taskId)
    const choices: Btn[] = []
    let heading: string
    if (s.phase === 'focus') {
      const last = !timer.hasMoreRounds()
      heading = last && s.plan.rounds > 1 ? 'Cycle complete! 🎉' : 'Focus block done 🎉'
      if (s.plan.breakMin > 0) choices.push({ label: `Take a ${s.plan.breakMin} min break`, run: () => timer.startBreak(), cls: 'primary' })
      choices.push({ label: `Keep going: ${s.plan.focusMin} more min`, run: () => timer.startNextFocus(), cls: s.plan.breakMin > 0 ? '' : 'primary' })
      if (s.plan.focusMin !== 5) choices.push({ label: '5 more minutes', run: () => timer.addMinutes(5) })
      if (task && !task.done)
        choices.push({
          label: 'Task finished ✓',
          run: () => {
            tasks.setDone(task.id, true)
            timer.setTask(null)
            timer.stop()
          },
        })
    } else {
      heading = 'Break is over ⏰'
      const next = Math.min(s.round + 1, s.plan.rounds)
      choices.push({ label: `Start focus (round ${next} of ${s.plan.rounds})`, run: () => timer.startNextFocus(), cls: 'primary' })
      choices.push({ label: '5 more minutes of break', run: () => timer.addMinutes(5) })
    }
    choices.push({ label: 'Stop for now', run: () => timer.stop(), cls: 'quiet' })
    return { kind: 'timer', heading, task: task?.title, ask, choices }
  }
  if (awayPrompt && s.status === 'running') {
    const task = tasks.get(s.taskId)
    const close = () => {
      awayPrompt = false
      syncPrompt()
    }
    return {
      kind: 'away',
      heading: 'Still with me? 👋',
      task: task ? `Focus: ${task.title}` : undefined,
      ask: `No keyboard or mouse for ${settings.awayMin}+ min, and the timer is still running (${formatMs(timer.remaining())} left).`,
      choices: [
        { label: "I'm back, keep going", run: close, cls: 'primary' },
        { label: 'Pause the timer', run: () => (timer.pause(), close()) },
        { label: 'Stop for now', run: () => (timer.stop(), close()), cls: 'quiet' },
      ],
    }
  }
  if (idleReminder && s.status === 'idle') {
    const next = tasks.tasks.find((t) => !t.done)
    const dismiss = (minutes: number) => () => {
      idleReminder = false
      scheduleIdleReminder(minutes)
      syncPrompt()
    }
    const choices: Btn[] = [{ label: 'Just start: 5 min', run: () => startPlan(BUILTIN_PRESETS[0]), cls: 'primary' }]
    if (next) choices.push({ label: `Start “${next.title.slice(0, 40)}”`, run: () => startTask(next) })
    choices.push({ label: 'Remind me in 15 min', run: dismiss(15) })
    choices.push({
      label: 'Turn these reminders off',
      cls: 'quiet',
      run: () => {
        settings.idleRemindMin = 0
        saveSettings()
        renderSettings()
        dismiss(0)()
      },
    })
    return {
      kind: 'idle',
      heading: `Nothing running for ${settings.idleRemindMin} min 👀`,
      task: next ? `Next up: ${next.title}` : undefined,
      ask: 'Want to start something small?',
      choices,
    }
  }
  return null
}

let urgentTimer = 0
let promptShown = false
function syncPrompt() {
  const p = currentPrompt()
  if (!p) {
    if (promptShown) {
      promptShown = false
      clearTimeout(urgentTimer)
      overlay.classList.remove('urgent')
      overlay.hidden = true
      document.body.classList.remove('alerting')
      alerter.stop()
      void desktop.releaseFront()
    }
    if (mini) {
      mini.prompt.replaceChildren()
      mini.root.classList.remove('alerting')
    }
    return
  }
  const box = (doc: Document, compact: boolean) => {
    const wrap = doc.createElement('div')
    wrap.className = compact ? 'mini-alert' : 'alert-box'
    const head = doc.createElement(compact ? 'strong' : 'h2')
    head.textContent = p.heading
    wrap.append(head)
    if (p.task && !compact) {
      const t = doc.createElement('p')
      t.className = 'alert-task'
      t.textContent = p.task
      wrap.append(t)
    }
    if (!compact) {
      const a = doc.createElement('p')
      a.className = 'alert-ask'
      a.textContent = p.ask
      wrap.append(a)
    }
    const c = doc.createElement('div')
    c.className = 'alert-choices'
    c.append(...buttonsIn(doc, compact ? p.choices.filter((x) => x.cls !== 'quiet').slice(0, 3) : p.choices, compact ? 'small' : 'big'))
    wrap.append(c)
    return wrap
  }
  overlay.replaceChildren(box(document, false))
  if (mini) {
    mini.prompt.replaceChildren(box(mini.win.document, true))
    mini.root.classList.add('alerting')
  }
  if (!promptShown) {
    promptShown = true
    overlay.hidden = false
    document.body.classList.add('alerting')
    overlay.querySelector<HTMLButtonElement>('button')?.focus()
    clearTimeout(urgentTimer)
    overlay.classList.remove('urgent')
    void desktop.bringToFront(p.kind === 'timer')
    if (p.kind !== 'timer') {
      // A reminder, not an alarm: one soft ping and a notification, no repeating sound.
      alerter.nudge(p.heading, p.task ?? p.ask, true)
      return
    }
    alerter.start(p.heading, p.task ?? p.ask)
    overlay.classList.remove('urgent')
    // Ignored for 30 seconds: the flashing gets stronger (on top of any sound).
    if (settings.escalate) urgentTimer = window.setTimeout(() => overlay.classList.add('urgent'), 30_000)
  }
}

// Escape must not quietly dismiss the alert.
overlay.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') e.preventDefault()
})

// ---------- mini timer ----------
async function toggleMini() {
  if (mini) {
    mini.win.close()
    return
  }
  mini = await openMini(() => {
    mini = null
    miniVisual = null
    renderControls()
  })
  if (!mini) return
  mountVisual()
  renderControls()
  syncPrompt()
}

// ---------- nudges ----------
let nudgeKey = ''
let nudgeCount = 0
let toastTimer = 0

function showToast(text: string) {
  toastEl.textContent = text
  toastEl.hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 7000)
}

function flash(el: HTMLElement) {
  el.classList.remove('flash')
  void el.offsetWidth // restart the animation
  el.classList.add('flash')
}

function checkNudge() {
  const s = timer.state
  if (s.status !== 'running' || settings.nudgeMin <= 0) return
  const remaining = timer.remaining()
  const elapsedMin = (s.durationMs - remaining) / 60_000
  const count = Math.floor(elapsedMin / settings.nudgeMin)
  const key = `${s.startedAt}:${s.durationMs}:${settings.nudgeMin}`
  if (key !== nudgeKey) {
    nudgeKey = key
    nudgeCount = count
    return
  }
  if (count > nudgeCount) {
    nudgeCount = count
    if (remaining < 60_000) return // the end alert is about to fire anyway
    const passed = Math.round(elapsedMin)
    const text = `⏳ ${passed} min passed · ${formatMs(remaining)} left`
    showToast(text)
    flash(timerCard)
    if (mini) flash(mini.root)
    alerter.nudge(s.phase === 'focus' ? 'Focus check-in' : 'Break check-in', text, document.hidden && !mini)
  }
}

// ---------- "come back" reminder ----------
// A phone pauses this page as soon as you switch apps, so the reminder is shown
// right when you leave, through the service worker, and removed when you return.
const AWAY_TAG = 'focus-timer-away'
async function swRegistration() {
  return 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined
}
document.addEventListener('visibilitychange', async () => {
  const reg = await swRegistration()
  if (!reg) return
  if (document.visibilityState === 'visible') {
    for (const n of await reg.getNotifications({ tag: AWAY_TAG })) n.close()
    return
  }
  const s = timer.state
  if (!settings.awayReminder || s.status !== 'running' || s.phase !== 'focus' || mini) return
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const task = tasks.get(s.taskId)
  const end = new Date(s.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  void reg.showNotification(task ? `Back to: ${task.title}` : 'Back to your focus block', {
    body: `${formatMs(timer.remaining())} left, until ${end}. Tap to return.`,
    tag: AWAY_TAG,
    requireInteraction: true,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
  })
})

// ---------- render loop ----------
let titleFlip = false
function render() {
  const s = timer.state
  const remaining = timer.remaining()
  const running = s.status === 'running'
  for (const body of [document.body, mini?.win.document.body]) {
    if (!body) continue
    body.dataset.phase = s.phase
    body.dataset.status = s.status
  }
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
  visual?.update(timer.fraction(), running)

  if (mini) {
    mini.time.textContent = formatMs(remaining)
    mini.task.textContent = s.phase === 'break' && s.status !== 'idle' ? 'Break' : task?.title ?? (s.status === 'idle' ? 'Ready' : 'Focus')
    miniVisual?.update(timer.fraction(), running)
  }

  if (promptShown) {
    titleFlip = !titleFlip
    document.title = titleFlip ? (s.status === 'alerting' ? "⏰ Time's up!" : '👀 Check in') : '👉 Pick what is next'
  } else if (s.status === 'idle') {
    document.title = 'Focus Timer'
  } else {
    const label = s.phase === 'focus' ? task?.title ?? 'Focus' : 'Break'
    document.title = `${formatMs(remaining)} ${s.status === 'paused' ? '⏸ ' : ''}· ${label}`
  }
  if (desktop.isDesktop) {
    const tip =
      s.status === 'idle'
        ? 'Focus Timer: ready'
        : s.status === 'alerting'
          ? "Focus Timer: time's up!"
          : `${formatMs(remaining)} left · ${s.phase === 'focus' ? task?.title ?? 'Focus' : 'Break'}${s.status === 'paused' ? ' (paused)' : ''}`
    void desktop.setTrayTooltip(tip)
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
    renderHistory()
  }
  if (s.status === 'idle' && prev.status !== 'idle') scheduleIdleReminder()
  if (s.status !== 'idle') idleReminder = false
  if (s.status !== 'running') awayPrompt = false
  if (s.status !== prev.status || s.taskId !== prev.taskId || s.plan !== prev.plan) {
    renderControls()
    renderPresets()
    renderTasks()
  }
  syncPrompt()
  render()
})

tasks.onChange(() => {
  renderTasks()
  renderHistory()
  render()
})

// Hidden windows throttle timers to about once a second, which is still fine:
// the engine works from the stored end time.
setInterval(() => {
  timer.tick()
  checkNudge()
  // On the desktop, wait until you are back at the PC before reminding you.
  if (timer.state.status === 'idle' && !idleReminder && userPresent && nextIdleAt > 0 && Date.now() >= nextIdleAt) {
    idleReminder = true
    nextIdleAt = 0
    syncPrompt()
  }
  render()
}, 250)

// ---------- desktop app ----------
async function toggleCompact() {
  await desktop.setCompact(!desktop.isCompact())
  renderControls()
}

if (desktop.isDesktop) {
  document.body.classList.add('desktop')
  desktop.onTrayAction((action) => {
    const s = timer.state
    if (action === 'start5' && s.status === 'idle') startPlan(BUILTIN_PRESETS[0])
    else if (action === 'pause') s.status === 'running' ? timer.pause() : s.status === 'paused' && timer.resume()
    else if (action === 'mini') void toggleCompact()
  })
  void desktop.getAutostart().then((on) => {
    autostartOn = on
    renderSettings()
  })
  // Check every 5 seconds how long the PC has had no keyboard or mouse input.
  setInterval(async () => {
    const idle = await desktop.systemIdleSeconds()
    userPresent = idle < 60
    const s = timer.state
    if (!awayPrompt && settings.awayMin > 0 && s.status === 'running' && s.phase === 'focus' && idle >= settings.awayMin * 60) {
      awayPrompt = true
      syncPrompt()
    }
  }, 5000)
}

// ---------- boot ----------
renderStyles()
renderControls()
renderPresets()
renderCustomForm()
renderSettings()
renderTaskForm()
renderTasks()
renderHistory()
mountVisual()
scheduleIdleReminder()
timer.tick()
syncPrompt()
