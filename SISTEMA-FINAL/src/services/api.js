import axios from 'axios'
import { clientFormFactor } from '../utils/device'
import { resolveApiBaseUrl } from './apiBaseUrl'

export { resolveApiBaseUrl }

export const API_BASE_URL = resolveApiBaseUrl()
export const MEDIA_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '') || ''

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
})

api.interceptors.request.use((config) => {
  const access = localStorage.getItem('access_token')
  if (access) {
    config.headers.Authorization = `Bearer ${access}`
  }
  config.headers['X-Client-Form-Factor'] = clientFormFactor()
  return config
})

let isRefreshing = false
let queue = []

function processQueue(error, token = null) {
  queue.forEach(({ resolve, reject }) => {
    if (error) reject(error)
    else resolve(token)
  })
  queue = []
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const url = originalRequest?.url || ''
    const isAuthRoute =
      url.includes('/usuarios/login/') ||
      url.includes('/usuarios/recuperacao-senha/solicitar/') ||
      url.includes('/usuarios/recuperacao-senha/redefinir/')

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRoute) {
      const refresh = localStorage.getItem('refresh_token')
      if (!refresh) {
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        window.location.href = '/login'
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          queue.push({ resolve, reject })
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`
          return api(originalRequest)
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const { data } = await axios.post(`${API_BASE_URL}/usuarios/refresh/`, { refresh })
        localStorage.setItem('access_token', data.access)
        // Com ROTATE_REFRESH_TOKENS o refresh antigo é invalidado; persistir o novo.
        if (data.refresh) {
          localStorage.setItem('refresh_token', data.refresh)
        }
        processQueue(null, data.access)
        originalRequest.headers.Authorization = `Bearer ${data.access}`
        return api(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError, null)
        localStorage.removeItem('access_token')
        localStorage.removeItem('refresh_token')
        window.location.href = '/login'
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  }
)

export default api
