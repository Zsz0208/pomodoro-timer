// ─── State ───
const state = {
  mode: 'work',        // 'work' | 'shortBreak' | 'longBreak'
  running: false,
  timeLeft: 25 * 60,
  totalTime: 25 * 60,
  pomodoroCount: 0,     // completed pomodoros in current cycle
  intervalId: null,

  settings: {
    work: 25,
    shortBreak: 5,
    longBreak: 15,
    longBreakInterval: 4,
    sound: true
  }
}

// ─── DOM refs ───
const $ = (s) => document.querySelector(s)
const timerTime = $('#timer-time')
const timerSub = $('#timer-sub')
const statusLabel = $('#status-label')
const ringProgress = $('#ring-progress')
const btnStart = $('#btn-start')
const btnReset = $('#btn-reset')
const btnSkip = $('#btn-skip')
const body = document.body

// ─── Ring math ───
const CIRCUMFERENCE = 2 * Math.PI * 115  // r=115
ringProgress.style.strokeDasharray = CIRCUMFERENCE
ringProgress.style.strokeDashoffset = 0

function updateRing() {
  const fraction = state.timeLeft / state.totalTime
  const offset = CIRCUMFERENCE * (1 - fraction)
  ringProgress.style.strokeDashoffset = offset
}

// ─── Display ───
function formatTime(seconds) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function updateDisplay() {
  timerTime.textContent = formatTime(state.timeLeft)
  const pomodoroNumber = state.pomodoroCount + 1
  timerSub.textContent = state.mode === 'work' ? `番茄 #${pomodoroNumber}` : '休息中'
  updateRing()
  updateDots()
}

function updateDots() {
  const dots = document.querySelectorAll('.dot')
  const interval = state.settings.longBreakInterval
  dots.forEach((dot, i) => {
    dot.classList.remove('active', 'done')
    if (i < state.pomodoroCount) dot.classList.add('done')
    else if (i === state.pomodoroCount && state.mode === 'work') dot.classList.add('active')
  })
  // adjust dot count if interval changed
  if (dots.length !== interval) {
    const container = $('#pomo-dots')
    container.innerHTML = ''
    for (let i = 0; i < interval; i++) {
      const span = document.createElement('span')
      span.className = 'dot'
      if (i < state.pomodoroCount) span.classList.add('done')
      else if (i === state.pomodoroCount && state.mode === 'work') span.classList.add('active')
      container.appendChild(span)
    }
  }
}

function setMode(mode) {
  state.mode = mode
  if (mode === 'work') {
    body.dataset.mode = 'work'
    statusLabel.textContent = '专注时间'
    state.totalTime = state.settings.work * 60
  } else if (mode === 'shortBreak') {
    body.dataset.mode = 'break'
    statusLabel.textContent = '短休息'
    state.totalTime = state.settings.shortBreak * 60
  } else {
    body.dataset.mode = 'break'
    statusLabel.textContent = '长休息'
    state.totalTime = state.settings.longBreak * 60
  }
  state.timeLeft = state.totalTime
  updateDisplay()
}

// ─── Timer logic ───
function startTimer() {
  if (state.running) return
  state.running = true
  btnStart.classList.add('running')
  btnStart.querySelector('.icon-play').style.display = 'none'
  btnStart.querySelector('.icon-pause').style.display = 'block'

  state.intervalId = setInterval(() => {
    state.timeLeft--
    if (state.timeLeft <= 0) {
      state.timeLeft = 0
      updateDisplay()
      onTimerComplete()
      return
    }
    updateDisplay()
  }, 1000)
}

function pauseTimer() {
  state.running = false
  clearInterval(state.intervalId)
  btnStart.classList.remove('running')
  btnStart.querySelector('.icon-play').style.display = 'block'
  btnStart.querySelector('.icon-pause').style.display = 'none'
}

function resetTimer() {
  pauseTimer()
  state.pomodoroCount = 0
  setMode('work')
}

function skipPhase() {
  pauseTimer()
  advanceMode()
}

function advanceMode() {
  if (state.mode === 'work') {
    state.pomodoroCount++
    recordPomodoro()
    if (state.pomodoroCount >= state.settings.longBreakInterval) {
      state.pomodoroCount = 0
      setMode('longBreak')
    } else {
      setMode('shortBreak')
    }
  } else {
    setMode('work')
  }
}

function onTimerComplete() {
  pauseTimer()
  playSound()
  advanceMode()
  // Auto-start next phase after brief pause
  setTimeout(() => startTimer(), 1500)
}

// ─── Sound ───
function playSound() {
  if (!state.settings.sound) return
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const notes = [523.25, 659.25, 783.99]  // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.2)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.2 + 0.5)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + i * 0.2)
      osc.stop(ctx.currentTime + i * 0.2 + 0.5)
    })
  } catch (e) { /* audio not available */ }
}

// ─── Stats / Persistence ───
function getTodayKey() {
  return new Date().toISOString().slice(0, 10)
}

function loadStats() {
  try { return JSON.parse(localStorage.getItem('pomodoro-stats') || '{}') } catch { return {} }
}

function saveStats(stats) {
  localStorage.setItem('pomodoro-stats', JSON.stringify(stats))
}

function recordPomodoro() {
  const stats = loadStats()
  const key = getTodayKey()
  if (!stats[key]) stats[key] = { count: 0, minutes: 0 }
  stats[key].count++
  stats[key].minutes += state.settings.work
  saveStats(stats)
  updateStatsUI()
}

function updateStatsUI() {
  const stats = loadStats()
  const key = getTodayKey()
  const today = stats[key] || { count: 0, minutes: 0 }
  $('#stat-today-count').textContent = today.count
  $('#stat-today-minutes').textContent = today.minutes

  // Last 7 days chart
  const days = []
  const dayNames = ['日', '一', '二', '三', '四', '五', '六']
  for (let i = 0; i < 7; i++) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const dKey = d.toISOString().slice(0, 10)
    const entry = stats[dKey] || { count: 0, minutes: 0 }
    days.push({ key: dKey, count: entry.count, label: i === 0 ? '今天' : dayNames[d.getDay()] })
  }

  const maxCount = Math.max(...days.map(d => d.count), 1)
  const bars = document.querySelectorAll('.chart-bar-group')
  bars.forEach((bar, i) => {
    if (i < days.length) {
      const height = days[i].count > 0 ? Math.max((days[i].count / maxCount) * 80, 4) : 4
      bar.querySelector('.chart-bar').style.height = height + 'px'
      bar.querySelector('.chart-label').textContent = days[i].label
    }
  })
}

// ─── Settings persistence ───
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('pomodoro-settings'))
    if (saved) Object.assign(state.settings, saved)
  } catch { /* ignore */ }
  syncSettingsUI()
}

function saveSettings() {
  localStorage.setItem('pomodoro-settings', JSON.stringify(state.settings))
}

function syncSettingsUI() {
  $('#val-work').textContent = state.settings.work
  $('#val-shortBreak').textContent = state.settings.shortBreak
  $('#val-longBreak').textContent = state.settings.longBreak
  $('#val-longBreakInterval').textContent = state.settings.longBreakInterval
  $('#toggle-sound').checked = state.settings.sound
}

// ─── Event bindings ───

// Start/Pause
btnStart.addEventListener('click', () => {
  state.running ? pauseTimer() : startTimer()
})

// Reset
btnReset.addEventListener('click', resetTimer)

// Skip
btnSkip.addEventListener('click', skipPhase)

// Stepper buttons
document.querySelectorAll('.stepper-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const field = btn.dataset.field
    const dir = parseInt(btn.dataset.dir)
    const limits = { work: [1, 90], shortBreak: [1, 30], longBreak: [1, 60], longBreakInterval: [2, 10] }
    const [min, max] = limits[field]
    state.settings[field] = Math.min(max, Math.max(min, state.settings[field] + dir))
    syncSettingsUI()
    saveSettings()
    // If not running, reflect changes immediately
    if (!state.running) {
      if (field === 'work' && state.mode === 'work') setMode('work')
      if (field === 'shortBreak' && state.mode === 'shortBreak') setMode('shortBreak')
      if (field === 'longBreak' && state.mode === 'longBreak') setMode('longBreak')
    }
  })
})

// Sound toggle
$('#toggle-sound').addEventListener('change', (e) => {
  state.settings.sound = e.target.checked
  saveSettings()
})

// Panels
$('#btn-settings').addEventListener('click', () => $('#settings-panel').classList.add('open'))
$('#btn-stats').addEventListener('click', () => { updateStatsUI(); $('#stats-panel').classList.add('open') })
$('#close-settings').addEventListener('click', () => $('#settings-panel').classList.remove('open'))
$('#close-stats').addEventListener('click', () => $('#stats-panel').classList.remove('open'))

// Close panels on overlay click
$('.panel-overlay').forEach = [].forEach
document.querySelectorAll('.panel-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('open')
  })
})

// Title bar buttons
$('#btn-minimize').addEventListener('click', () => window.electronAPI.minimize())
$('#btn-close').addEventListener('click', () => window.electronAPI.close())

// Keyboard
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.target.closest('.panel-overlay')) {
    e.preventDefault()
    state.running ? pauseTimer() : startTimer()
  }
})

// ─── Init ───
loadSettings()
setMode('work')
updateStatsUI()
