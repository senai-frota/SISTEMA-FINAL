import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles/tokens.css'
import './styles/app.css'
import './styles/brand.css'

// Aplica tema persistido antes do shell autenticado (login/definir-senha ficam fora do Layout).
;(() => {
  const html = document.documentElement
  html.classList.remove('fo-theme')
  if (localStorage.getItem('theme') === 'dark') {
    html.classList.add('dark')
  } else {
    html.classList.remove('dark')
  }
})()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
