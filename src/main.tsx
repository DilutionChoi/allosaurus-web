import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/gentium-book-plus/400.css'
import './styles.css'
import './result.css'
import './dialogs.css'
import './mobile.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)
