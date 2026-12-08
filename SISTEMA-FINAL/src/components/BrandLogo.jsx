/**
 * Identidade visual SENAI (marca tipográfica institucional).
 * Mantém a API de variantes do FleetOps para não quebrar imports.
 */
export default function BrandLogo({
  variant = 'horizontal',
  className = '',
  alt = 'Frota SENAI',
  title = 'FROTA / SENAI',
  subtitle = 'Gestão de veículos',
}) {
  const isVertical = variant === 'vertical'
  const lockupClass = [
    'senai-brand-lockup',
    isVertical ? 'senai-brand-lockup-vertical' : '',
    `brand-logo brand-logo-${variant}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={lockupClass} role="img" aria-label={alt}>
      <span className={`brand-mark ${isVertical ? 'brand-mark-lg' : ''}`} aria-hidden>
        S
      </span>
      {isVertical ? (
        <>
          <strong>{title === 'FROTA / SENAI' ? 'Frota SENAI' : title}</strong>
          {subtitle ? <small className="login-side-copy">{subtitle}</small> : null}
        </>
      ) : (
        <div>
          <strong>{title}</strong>
          {subtitle ? <small>{subtitle}</small> : null}
        </div>
      )}
    </div>
  )
}
