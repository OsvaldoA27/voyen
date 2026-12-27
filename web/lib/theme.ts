export const setTheme = (v: string) => {
  localStorage.theme = v
  if (v === 'auto') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = v
}
setTheme(localStorage.theme ?? 'auto')
