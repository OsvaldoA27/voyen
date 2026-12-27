// ---------- Idioma: ambos textos viven juntos; TypeScript obliga a escribir los dos ----------
let lang: 'es' | 'en' =
  (localStorage.lang ?? (navigator.language.startsWith('es') ? 'es' : 'en')) === 'en' ? 'en' : 'es'
export const getLang = () => lang
export const setLang = (l: 'es' | 'en') => {
  lang = l
  localStorage.lang = l
  document.documentElement.lang = l
}
document.documentElement.lang = lang
export const t = (es: string, en: string) => (lang === 'es' ? es : en)
