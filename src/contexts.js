import { createContext, useContext } from 'react'

export const SessionContext = createContext(null)
export const PreferencesContext = createContext(null)
export const useSession = () => useContext(SessionContext)
export const usePreferences = () => useContext(PreferencesContext)
