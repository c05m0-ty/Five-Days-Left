import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles/base.css'
import './styles/dashboard.css'
import './styles/map.css'
import './styles/modal.css'
import './styles/actions.css'
import './styles/mobile.css'
import './styles/navigation.css'
import './styles/second.css'
import './styles/launch.css'
import './styles/third.css'
import './styles/grid.css'

const root = createRoot(document.getElementById('root')!)
if (import.meta.env.MODE === 'review') {
  void import('./Review').then(({ Review }) => root.render(<Review />))
} else root.render(<App />)
