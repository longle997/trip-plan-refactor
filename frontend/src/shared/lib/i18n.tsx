import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { english, vietnamese, type Language, type MessageKey } from './messages'

interface LanguageState {
  language: Language
  locale: string
  t: (key: MessageKey) => string
  setLanguage: (language: Language) => void
}

const LanguageContext = createContext<LanguageState | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('tripplan-language')
      if (saved === 'vi' || saved === 'en') return saved
    } catch {
      // Browsers may disable storage; fall back to the browser locale.
    }
    return navigator.language.toLowerCase().startsWith('vi') ? 'vi' : 'en'
  })
  useEffect(() => {
    document.documentElement.lang = language
    try {
      window.localStorage.setItem('tripplan-language', language)
    } catch {
      // The selected language remains available for the current page.
    }
  }, [language])
  return <LanguageContext value={{
    language, setLanguage, locale: language === 'vi' ? 'vi-VN' : 'en-GB',
    t: key => (language === 'vi' ? vietnamese : english)[key],
  }}>{children}</LanguageContext>
}

export function useLanguage() {
  const value = useContext(LanguageContext)
  if (!value) throw new Error('LanguageProvider is required')
  return value
}
