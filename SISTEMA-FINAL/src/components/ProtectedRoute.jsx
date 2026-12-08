import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from './Layout'
import { destinoInternoSeguro } from '../utils/navegacao'

export default function ProtectedRoute({ children, adminOnly = false, allowPrimeiroAcesso = false }) {
  const { user, loading, isAdmin, precisaDefinirSenha } = useAuth()

  if (loading) {
    return (
      <div className="full-screen-loader">
        <div className="spinner" />
      </div>
    )
  }

  if (!user) return <Navigate to={destinoInternoSeguro('/login')} replace />

  if (precisaDefinirSenha && !allowPrimeiroAcesso) {
    return <Navigate to={destinoInternoSeguro('/definir-senha')} replace />
  }

  if (!precisaDefinirSenha && allowPrimeiroAcesso) {
    return <Navigate to={destinoInternoSeguro('/')} replace />
  }

  if (adminOnly && !isAdmin) return <Navigate to={destinoInternoSeguro('/')} replace />

  if (allowPrimeiroAcesso) {
    return children
  }

  return <Layout>{children}</Layout>
}
