import { useState } from 'react'
import Icon from './Icons.jsx'
import { EditorForm, Field, useFlashRow } from './ui.jsx'
import { newId } from './model.js'
import { pollCategories, validatePollDraft } from './polls.js'

function PollGlyph({ name }) {
  const shapes = {
    activity: <><circle cx="15.5" cy="4" r="2"/><path d="m9 20 2-6 2-2 2 3 2 5M11 14l-2-3 2-4 3-1 2 3 3 1M7 8l3-1M6 20l2-6"/></>,
    import: <><path d="M12 3v11m-4-4 4 4 4-4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></>,
    leader: <><path d="m3 8 4 3 5-6 5 6 4-3-2 10H5L3 8ZM5 21h14"/></>,
  }
  return <svg className="app-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{shapes[name]}</svg>
}

function PollForm({ poll, close, onSave }) {
  const locked = !!poll?.optionsLocked
  return <EditorForm close={close} submitLabel={poll ? 'Lưu bình chọn' : 'Tạo bình chọn'} onSave={data => {
    const category = locked ? poll.category : String(data.get('category') || '')
    const names = locked ? poll.options : String(data.get('options') || '').split('\n').map(name => ({ id: newId(), name }))
    return onSave(validatePollDraft({ title: data.get('title'), category, options: names }))
  }}>
    <Field label="Tên bình chọn" required><input name="title" defaultValue={poll?.title || ''} maxLength={120} required /></Field>
    <Field label="Loại bình chọn"><select name="category" defaultValue={poll?.category || 'activity'} disabled={locked}>{Object.entries(pollCategories).map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></Field>
    <Field label="Các lựa chọn (mỗi dòng một lựa chọn)" required><textarea name="options" rows="5" disabled={locked} required={!locked} defaultValue={poll?.options.map(option => option.name).join('\n') || ''} /></Field>
    {locked && <p className="field-help">Không thể thay đổi loại và lựa chọn sau khi có phiếu.</p>}
  </EditorForm>
}

function BallotForm({ poll, member, close, onVote }) {
  const [optionId, setOption] = useState('')
  const [confirming, setConfirming] = useState(false)
  const option = poll.options.find(item => item.id === optionId)
  if (confirming && member && option) return <EditorForm close={close} submitLabel="Xác nhận bình chọn" onSave={() => onVote(option.id)}>
    <p>Bạn đang bình chọn cho <strong>{member.name}</strong>: <strong>{option.name}</strong>. Xác nhận gửi phiếu?</p>
    <button type="button" className="button button-small" onClick={() => setConfirming(false)}>Chọn lại</button>
  </EditorForm>
  return <form onSubmit={event => { event.preventDefault(); if (member && option) setConfirming(true) }}>
    <p>Bình chọn với tư cách <strong>{member.name}</strong>.</p>
    <Field label="Lựa chọn"><select value={optionId} onChange={event => setOption(event.target.value)} required><option value="">Chọn một lựa chọn</option>{poll.options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
    <div className="modal-actions"><button type="button" className="button" onClick={close}>Hủy</button><button className="button button-primary" type="submit">Tiếp tục</button></div>
  </form>
}

export default function Vote({ trip, role, user, busy, modal, pollAction, onImport }) {
  const [expandedPolls, setExpandedPolls] = useState(() => new Set())
  const [newRowId, markRow] = useFlashRow()
  function togglePoll(id) {
    setExpandedPolls(previous => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const editable = role === 'owner' || role === 'editor'
  const polls = trip.polls || []
  const categoryIcons = { activity: 'itinerary', hotel: 'hotel', transit: 'transit', rentalVehicles: 'transit' }
  const showForm = poll => modal.open(poll ? 'Sửa bình chọn' : 'Thêm bình chọn', <PollForm poll={poll} close={modal.close} onSave={async draft => {
    await pollAction(poll ? 'edit' : 'create', poll?.id, draft)
    if (!poll) markRow(draft.title)
  }} />)
  const remove = poll => modal.open('Xóa bình chọn?', <EditorForm close={modal.close} submitLabel="Xóa bình chọn" onSave={() => pollAction('delete', poll.id)} />, `Xóa “${poll.title}” cùng các phiếu?`)
  const reset = (poll, member) => modal.open('Đặt lại phiếu?', <EditorForm close={modal.close} submitLabel="Đặt lại phiếu" onSave={() => pollAction('reset', poll.id, { memberId: member.id })} />, `Đặt lại phiếu của ${member.name}?`)
  return <>
    <div className="work-heading"><div><h2 className="work-title"><Icon name="vote" className="section-title-icon" />Bình chọn</h2><p className="work-subtitle">Cùng chọn hoạt động, khách sạn và phương tiện cho chuyến đi.</p></div>{editable && <div className="heading-actions sticky-add"><button className="button button-primary button-small" type="button" disabled={busy} onClick={() => showForm()}><Icon name="add" />Thêm bình chọn</button></div>}</div>
    {!polls.length && <p>Chưa có bình chọn nào.</p>}
    <div className="poll-list">{polls.map(poll => {
      const members = poll.members || [], options = poll.options || []
      const self = editable && user?.id ? members.find(member => member.id === user.id) : null
      const voted = members.filter(member => member.optionId).length
      const counts = Object.fromEntries(options.map(option => [option.id, members.filter(person => person.optionId === option.id).length]))
      const max = Math.max(0, ...Object.values(counts))
      const collapsed = !expandedPolls.has(poll.id)
      const contentId = `poll-content-${poll.id}`
      return <article key={poll.id} className={`poll-card${poll.completed ? ' poll-complete' : ''}${newRowId === poll.title || newRowId === poll.id ? ' motion-new-row' : ''}`}>
        <div className="poll-heading">
          <div className="poll-heading-main"><span className="poll-category-icon">{poll.category === 'activity' ? <PollGlyph name="activity" /> : <Icon name={categoryIcons[poll.category]} />}</span><div><h3>{poll.title}</h3><span className="poll-category">{pollCategories[poll.category]}</span></div></div>
          <div className="poll-heading-actions">{poll.completed && <span className="poll-status">Hoàn tất</span>}{editable && <div className="poll-actions"><button type="button" className="button button-small" aria-label={`Sửa bình chọn ${poll.title}`} disabled={busy} onClick={() => showForm(poll)}><Icon name="edit" />Sửa</button><button type="button" className="button button-small poll-delete" aria-label={`Xóa bình chọn ${poll.title}`} disabled={busy} onClick={() => remove(poll)}><Icon name="delete" />Xóa</button></div>}<button type="button" className="button button-small poll-collapse" aria-label={`${collapsed ? 'Mở rộng' : 'Thu gọn'} bình chọn ${poll.title}`} aria-expanded={!collapsed} aria-controls={contentId} onClick={() => togglePoll(poll.id)}><Icon name="caretSquare" /></button></div>
        </div>
        <div id={contentId} className="poll-content" hidden={collapsed}>
        <div className="poll-body">
          <section className="poll-results" aria-label={`Kết quả bình chọn ${poll.title}`}><div className="poll-section-heading"><h4>Kết quả bình chọn</h4><span><span aria-hidden="true">{voted}/{members.length}<span className="poll-progress-label"> thành viên đã bình chọn</span></span><span style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }}>{voted}/{members.length} thành viên đã bình chọn</span></span></div>
            <ul className="poll-options">{options.map(option => {
              const count = counts[option.id], percent = voted ? Math.round(count / voted * 100) : 0, leading = max > 0 && count === max
              return <li key={option.id} className={leading ? 'poll-option-leading' : undefined}><div className="poll-option-content"><div className="poll-option-title">{self?.optionId === option.id && <span className="poll-option-picked" role="img" aria-label="Lựa chọn của bạn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span>}<strong>{option.name}</strong>{leading && <span className="poll-leader" role="img" aria-label="Dẫn đầu" title="Dẫn đầu"><PollGlyph name="leader" /></span>}<span className="poll-option-count">{count} phiếu ({percent}%)</span></div><span className="poll-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></span></div>{editable && <button type="button" className="button button-small poll-import" aria-label={`Nhập ${option.name} từ bình chọn ${poll.title}`} title={`Nhập ${option.name}`} disabled={busy} onClick={() => onImport(poll.category, option.name)}><PollGlyph name="import" /></button>}</li>
            })}</ul>
          </section>
          <section className="poll-members" aria-label={`Thành viên bình chọn ${poll.title}`}><div className="poll-section-heading"><h4>Thành viên</h4><span>{voted}/{members.length}</span></div>{members.length ? members.map(member => <div className="poll-member" key={member.id}><span className="poll-member-avatar" aria-hidden="true">{Array.from(member.name || '?')[0].toLocaleUpperCase()}</span><span className="poll-member-identity"><strong>{member.name}</strong>{editable && member.email && <span>{member.email}</span>}</span><span className="poll-member-choice">{member.optionId ? <><span className="poll-member-check" role="img" aria-label="Đã bình chọn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span><span>{options.find(option => option.id === member.optionId)?.name || '—'}</span></> : <span className="poll-member-pending">Chưa bình chọn</span>}</span>{role === 'owner' && member.optionId && <button type="button" className="button button-small poll-reset" aria-label={`Đặt lại phiếu của ${member.name} trong bình chọn ${poll.title}`} disabled={busy} onClick={() => reset(poll, member)}>Đặt lại phiếu</button>}</div>) : <p>Chưa có thành viên.</p>}</section>
        </div>
        {self && !self.optionId && <div className="poll-footer"><button type="button" className="button button-primary" aria-label={`Bình chọn ${poll.title}`} disabled={busy} onClick={() => modal.open('Bình chọn', <BallotForm poll={poll} member={self} close={modal.close} onVote={optionId => pollAction('vote', poll.id, { optionId })} />)}>Bình chọn</button></div>}
        </div>
      </article>
    })}</div>
  </>
}
