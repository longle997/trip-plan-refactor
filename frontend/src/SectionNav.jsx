import Icon from './Icons.jsx'
import { sectionList } from './TripDialogs.jsx'
import { useEffect, useRef } from 'react'
import { MoreMenu } from './ui.jsx'

export function tripNavigationActions({ role, busy, onImport, onManageLinks, onDelete }) {
  const actions = []
  if (role === 'owner' || role === 'editor') actions.push({ label: 'Nhập Excel', disabled: busy, onClick: onImport })
  if (role === 'owner') {
    actions.push({ label: 'Quản lý liên kết', disabled: false, onClick: onManageLinks })
    actions.push({ label: 'Xóa chuyến đi', icon: 'delete', disabled: busy, onClick: onDelete })
  }
  return actions
}

export default function SectionNav({ sidebar, trip, selected, select, add, manage }) {
  const navRef = useRef(null)
  useEffect(() => {
    if (sidebar) return
    const nav = navRef.current
    const active = nav?.querySelector('[aria-current="page"]')
    if (!nav || !active) return
    const revealActive = () => {
      const viewport = nav.getBoundingClientRect()
      const tab = active.getBoundingClientRect()
      if (tab.left < viewport.left) nav.scrollLeft -= viewport.left - tab.left
      else if (tab.right > viewport.right) nav.scrollLeft += tab.right - viewport.right
    }
    revealActive()
    window.addEventListener('resize', revealActive)
    return () => window.removeEventListener('resize', revealActive)
  }, [sidebar, selected, trip.sectionOrder, trip.customSections])
  const nav = <nav ref={navRef} className={sidebar ? 'nav-list' : 'sections'} aria-label={sidebar ? 'Điều hướng các mục' : 'Các mục trong chuyến đi'} tabIndex={sidebar ? undefined : 0}>
    {[...sectionList(trip), ['vote', 'vote', 'Bình chọn']].map(([id, icon, name]) => <button key={id} type="button"
      className={`${sidebar ? 'nav-item' : 'section-button'} section-nav${selected === id ? ' active' : ''}`}
      data-section={id} aria-current={selected === id ? 'page' : undefined} onClick={() => select(id)}>
      <Icon name={id} className={sidebar ? 'nav-icon' : ''} />{name}
    </button>)}
    {!sidebar && add && <>
      <button className="section-button add-section section-secondary" type="button" onClick={add}><Icon name="add" /> Thêm mục</button>
      <button className="section-button section-secondary" type="button" onClick={manage}>Sắp xếp mục</button>
    </>}
  </nav>
  if (sidebar) return nav
  return <div className="sections-bar">{nav}</div>
}

export function SectionMore({ add, manage, mobileActions = [] }) {
  if (!add && !mobileActions.length) return null
  return <MoreMenu className="section-more">
      <summary className="button more-button" aria-label="Tùy chọn chuyến đi" title="Tùy chọn chuyến đi"><Icon name="caretSquare" /></summary>
      <div className="section-more-menu" onClick={event => {
        if (event.target.closest('button')) event.currentTarget.parentElement.open = false
      }}>
        {add && <><button className="button button-small" type="button" onClick={add}><Icon name="add" /> Thêm mục</button>
        <button className="button button-small" type="button" onClick={manage}>Sắp xếp mục</button></>}
        {mobileActions.map(action => <button key={action.label} className="button button-small" type="button" disabled={action.disabled} onClick={action.onClick}>{action.icon && <Icon name={action.icon} />}{action.label}</button>)}
      </div>
    </MoreMenu>
}

