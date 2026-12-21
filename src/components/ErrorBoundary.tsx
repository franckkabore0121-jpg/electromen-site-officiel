import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Une erreur inattendue a interrompu l’affichage.', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-[#FAF7EE] px-6 text-[#1A1A1A]">
          <section className="max-w-md rounded-2xl border border-[#E6DEC8] bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold">La page n’a pas pu être affichée</h1>
            <p className="mt-3 text-sm text-stone-600">
              Une erreur inattendue est survenue. Rechargez la page pour réessayer.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-gold-bright mt-6 rounded-lg px-5 py-2.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
            >
              Recharger
            </button>
          </section>
        </main>
      )
    }

    return this.props.children
  }
}
