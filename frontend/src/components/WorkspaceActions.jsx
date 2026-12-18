import Icon from '../Icons.jsx'
import { Button } from './ui/button'

export function WorkspaceHeading({ title, description, icon, children }) {
  return <div className="work-heading workspace-heading">
    <div className="workspace-heading-copy">
      <h2 className="work-title">{icon && <Icon name={icon} className="section-title-icon" />}{title}</h2>
      <p className="work-subtitle">{description}</p>
    </div>
    {children}
  </div>
}

export function WorkspaceActions({ children }) {
  return <div data-slot="workspace-actions" role="group" aria-label="Thao tác của mục" className="heading-actions sticky-add workspace-actions">
    {children}
  </div>
}

export function WorkspaceAction({ variant = 'outline', icon, desktopOnly, children, ...props }) {
  return <Button
    type="button"
    variant={variant}
    size="sm"
    className={`button button-small workspace-action${variant === 'default' ? ' button-primary' : ''}${desktopOnly ? ' day-settings-button' : ''}`}
    {...props}
  >
    {icon && <Icon name={icon} />}
    {children}
  </Button>
}
