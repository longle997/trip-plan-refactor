import { useEffect, useState } from 'react'
import Icon from './Icons.jsx'
import { formatDate } from './model.js'
import * as service from './service.js'
import { loadTripList } from './tripListLoader.js'
import heroImage from './assets/mountain-header.png'

function accountName(user) {
  const meta = user?.user_metadata || {}
  const named = String(meta.full_name || meta.name || '').trim()
  if (named) return named
  const email = String(user?.email || '').trim()
  return email.split('@')[0] || 'bạn'
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  const letters = ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase()
  return letters || '?'
}

function roleLabel(role) {
  if (role === 'owner') return 'Chủ chuyến đi'
  if (role === 'viewer') return 'Chỉ xem'
  return 'Thành viên'
}

function HomeBrand({ onClick }) {
  return <button type="button" className="home-wordmark" onClick={onClick}>
    <Icon name="brand" />
    TripPlan
  </button>
}

function OpenTripForm({ id, link, setLink, openTrip, error, clearError, compact }) {
  return <form id={id} className={`home-open-form${compact ? ' home-open-form-compact' : ''}`} onSubmit={event => { event.preventDefault(); openTrip(link) }}>
    <label className="home-open-label" htmlFor={`${id}-input`}>{compact ? <span className="visually-hidden">Liên kết chia sẻ chuyến đi</span> : 'Liên kết chia sẻ chuyến đi'}</label>
    <div className="home-open-row">
      <div className="home-open-field">
        <Icon name="link" />
        <input id={`${id}-input`} name="trip-link" value={link} onChange={event => { setLink(event.target.value); if (error) clearError?.() }} placeholder="#/trip/ten-chuyen-di" autoComplete="off" />
      </div>
      <button className="button button-primary" type="submit" disabled={!link.trim()}>
        Mở chuyến đi{compact ? null : <Icon name="arrow" />}
      </button>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!compact && <p className="home-open-hint">Dán liên kết chia sẻ TripPlan, gồm phần #/trip/…</p>}
  </form>
}

export default function Home({ user, openCreate, openTrip, openSample, signIn, signOut, error, clearError, home, busy, navigate }) {
  const [link, setLink] = useState('')
  const [list, setList] = useState({ userId: null, status: 'loading', trips: [] })
  const [retry, setRetry] = useState(0)
  const signedIn = Boolean(user)
  const name = signedIn ? accountName(user) : ''

  useEffect(() => {
    if (!user) return undefined
    return loadTripList(user, service.listTrips, setList)
  }, [user?.id, retry])

  return <section className={`home-screen react-home${signedIn ? ' home-signed-in' : ''}`} aria-label="Trang chủ TripPlan">
    <header className="home-bar">
      <div className="home-bar-inner">
        <HomeBrand onClick={home} />
        {signedIn ? <nav className="home-bar-links" aria-label="Điều hướng tài khoản">
          <a href="#my-trips">Chuyến đi của bạn</a>
          <a href="#open-trip">Mở từ liên kết</a>
        </nav> : <nav className="home-bar-links" aria-label="Điều hướng chính">
          <a href="#preview-itinerary">Lịch trình mẫu</a>
          <a href="#open-trip">Mở chuyến đi</a>
        </nav>}
        <div className="home-bar-actions">
          {signedIn && <span className="home-user" title={name}><span className="home-avatar" aria-hidden="true">{initials(name)}</span><span className="home-user-name">{name}</span></span>}
          <button type="button" className="button home-auth-button" onClick={user ? signOut : signIn}>
            <Icon name={user ? 'logout' : 'login'} />{user ? 'Đăng xuất' : 'Đăng nhập'}
          </button>
        </div>
      </div>
    </header>

    <main className="home-main">
      {signedIn ? <section className="home-welcome">
        <div>
          <h1>Chào {name}, sẵn sàng cho chuyến đi tiếp theo?</h1>
          <p>Tiếp tục chỉnh sửa lịch trình cùng nhóm hoặc khởi tạo một hành trình mới.</p>
        </div>
        <div className="home-welcome-actions">
          <button className="button button-primary" type="button" onClick={openCreate}><Icon name="add" />Tạo chuyến đi</button>
          <a className="button" href="#open-trip"><Icon name="link" />Mở chuyến đi</a>
        </div>
      </section> : <section className="home-hero">
        <div className="home-copy">
          <div className="home-kicker"><Icon name="pin" />Lên kế hoạch du lịch nhóm</div>
          <h1 className="home-title">Cùng nhau lên kế hoạch. Cùng nhau khám phá.</h1>
          <p>Tạo lịch trình, chia sẻ ý tưởng và chuẩn bị cho chuyến đi cùng những người bạn yêu quý.</p>
          <div className="home-hero-actions">
            <button className="button button-primary" type="button" onClick={openCreate}><Icon name="add" />Tạo chuyến đi</button>
            <a className="button" href="#open-trip"><Icon name="link" />Mở chuyến đi</a>
          </div>
          <div className="home-proof">
            <span><Icon name="share" />Chia sẻ qua liên kết chỉ xem</span>
            <span><Icon name="people" />Lưu trên trình duyệt hoặc đồng bộ tài khoản</span>
          </div>
        </div>
        <aside id="preview-itinerary" className="home-preview" aria-label="Xem trước lịch trình mẫu">
          <div className="home-preview-photo" style={{ backgroundImage: `url(${heroImage})` }}>
            <div className="home-preview-caption">
              <div>
                <span className="home-preview-kicker">Đà Lạt · 30/12/2026</span>
                <h2>Cuối tuần giữa rừng thông</h2>
              </div>
              <span className="home-preview-chip"><Icon name="people" />4<span className="home-preview-chip-label"> thành viên</span></span>
            </div>
          </div>
          <div className="home-preview-body">
            <div className="home-preview-meta">
              <span>Xem trước lịch trình</span>
              <span>4.500.000 ₫ dự kiến</span>
            </div>
            <div className="home-preview-row"><span className="home-slot home-slot-primary">Ngày 1 · Sáng</span><span>Đồi chè Cầu Đất &amp; cà phê sáng</span></div>
            <div className="home-preview-row"><span className="home-slot home-slot-secondary">Ngày 1 · Chiều</span><span>Nhận phòng homestay &amp; dạo hồ Tuyền Lâm</span></div>
          </div>
        </aside>
      </section>}

      {signedIn && <section id="my-trips" className="home-trips" aria-labelledby="my-trips-heading">
        <div className="home-trips-heading">
          <h2 id="my-trips-heading">Chuyến đi của bạn</h2>
          {list.userId === user.id && list.status === 'ready' && <span>{list.trips.length} chuyến đi</span>}
        </div>
        {(list.userId !== user.id || list.status === 'loading') && <p>Đang tải chuyến đi…</p>}
        {list.userId === user.id && list.status === 'error' && <p role="alert">Không thể tải chuyến đi. <button type="button" className="button button-small" onClick={() => setRetry(value => value + 1)}>Thử lại</button></p>}
        {list.userId === user.id && list.status === 'ready' && (list.trips.length
          ? <ul className="home-trip-grid">{list.trips.map(trip => <li key={trip.id}>
            <button type="button" className="home-trip-card" onClick={() => navigate({ id: trip.id })}>
              <span className="home-trip-cover" style={{ backgroundImage: `url(${heroImage})` }} aria-hidden="true" />
              <span className="home-trip-role">{roleLabel(trip.role)}</span>
              <span className="home-trip-body">
                <strong>{trip.title}</strong>
                <span className="home-trip-meta">{trip.date ? formatDate(trip.date) : 'Chưa đặt ngày'}</span>
                <span className="home-trip-open">Mở lịch trình <Icon name="arrow" /></span>
              </span>
            </button>
          </li>)}</ul>
          : <p className="motion-loaded-content">Bạn chưa có chuyến đi nào.</p>)}
      </section>}

      <section id="open-trip" className={`home-open${signedIn ? ' home-open-compact' : ''}`} aria-labelledby="open-trip-heading">
        <div className="home-open-copy">
          {!signedIn && <p className="home-open-kicker"><Icon name="link" />Truy cập nhanh</p>}
          <h2 id="open-trip-heading">{signedIn ? 'Mở chuyến đi từ liên kết chia sẻ' : 'Mở chuyến đi đã có'}</h2>
          <p>{signedIn ? 'Dán liên kết chia sẻ do bạn bè gửi để tham gia xem kế hoạch.' : 'Dán liên kết chia sẻ TripPlan để xem lịch trình ngay.'}</p>
        </div>
        <OpenTripForm id="home-open-trip" compact={signedIn} link={link} setLink={setLink} openTrip={openTrip} error={error} clearError={clearError} />
      </section>
    </main>

    <footer className="home-foot">
      <div className="home-foot-inner">
        <span>TripPlan · Lên kế hoạch du lịch cùng nhau</span>
        {service.demo && <span>Bản thử lưu dữ liệu trên trình duyệt này{openSample ? <> · <button type="button" className="home-text-link" onClick={openSample} disabled={busy}>Mở chuyến đi mẫu</button></> : null}</span>}
      </div>
    </footer>
  </section>
}
