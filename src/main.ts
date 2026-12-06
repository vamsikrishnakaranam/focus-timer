import './style.css'

// Step 1 skeleton: the real timer, tasks and animation styles arrive in step 2.
const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <main class="shell">
    <h1>Focus Timer</h1>
    <div class="dial" aria-label="Countdown placeholder">25:00</div>
    <p class="hint">Timer, tasks and animation styles are coming next.</p>
  </main>
`
