(() => {
  let preference = 'system'
  try {
    const stored = localStorage.getItem('gramsetu-theme-v1')
    if (stored === 'light' || stored === 'dark' || stored === 'system') preference = stored
  } catch {
    // System preference remains available when storage is blocked.
  }
  const resolved = preference === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : preference
  const root = document.documentElement
  root.dataset.theme = resolved
  root.dataset.themePreference = preference
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#050810' : '#1F5F3F')
})()
