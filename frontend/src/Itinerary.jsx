import { WorkspaceAction, WorkspaceActions, WorkspaceHeading } from './components/WorkspaceActions.jsx'
import Icon, { ColumnLabel } from './Icons.jsx'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDate, formatDate, mapUrl, newId } from './model.js';
import {
  ColumnControls,
  CustomCells,
  CustomFields,
  CustomHeaders,
  EditorForm,
  Field,
  FieldGroup,
  ImportTrigger,
  MobileCustomDetails,
  RowMoreMenu,
  RemoveButton,
  readCustomValues,
} from './ui.jsx';

const periods = [
  ['Morning', 'Sáng'],
  ['Afternoon', 'Chiều'],
  ['Night', 'Tối'],
];
const periodNames = Object.fromEntries(periods);

function periodForTime(time) {
  if (!time || time < '12:00') return 'Morning';
  return time < '18:00' ? 'Afternoon' : 'Night';
}

function dayLabel(day, index) {
  return day.date ? `Ngày ${index + 1} · ${formatDate(day.date)}` : `Ngày ${index + 1}`;
}

export function DayGroup({ day, index, allDays, columnCount, children }) {
  return <tbody>
    {allDays && <tr className="itinerary-day-heading"><th scope="rowgroup" colSpan={columnCount}>
      <Icon name="itinerary" /> <span>Ngày {index + 1}</span>
      {day.date && <time dateTime={day.date}>{formatDate(day.date)}</time>}
    </th></tr>}
    {children}
  </tbody>
}

export function ActivityForm({ days, dayId, activity, draftName, columns, hourly, onSave, close }) {
  return (
    <EditorForm onSave={onSave} close={close} submitLabel={activity ? 'Lưu hoạt động' : 'Thêm hoạt động'}>
      <FieldGroup title="KHI NÀO">
        <Field label="Ngày" required>
          <select name="dayId" defaultValue={dayId} required>
            {days.map((day, index) => <option key={day.id} value={day.id}>{dayLabel(day, index)}</option>)}
          </select>
        </Field>
        {!hourly && (
          <Field label="Buổi">
            <select name="part" defaultValue={activity?.part || 'Morning'}>
              {periods.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Giờ bắt đầu" optional>
          <input name="time" type="time" defaultValue={activity?.time} />
        </Field>
      </FieldGroup>
      <FieldGroup title="Ở ĐÂU">
        <Field label="Địa điểm">
          <input name="location" defaultValue={activity?.location} maxLength={160} />
        </Field>
      </FieldGroup>
      <FieldGroup title="LÀM GÌ">
        <Field label="Hoạt động" required>
          <input name="name" defaultValue={activity?.name || draftName || ''} required maxLength={120} />
        </Field>
        <Field label="Ghi chú" optional>
          <textarea name="note" defaultValue={activity?.note} rows={3} />
        </Field>
      </FieldGroup>
      <CustomFields columns={columns} values={activity?.values || {}} />
    </EditorForm>
  );
}

function NoteDisclosure({ note, className }) {
  if (!note) return <div className={className}>—</div>
  return (
    <details className={['itinerary-note-disclosure', className].filter(Boolean).join(' ')}>
      <summary>
        <span>Ghi chú</span>
        <span className="note-toggle"><Icon name="caretSquare" /></span>
      </summary>
      <span>{note}</span>
    </details>
  )
}

export default function Itinerary({ trip, editable, busy, save, modal, importDraft, sectionId = 'itinerary' }) {
  const days = trip.days;
  const columns = trip.columns[sectionId] || [];
  const activities = days.flatMap(day => day.activities);
  const [layout, setLayout] = useState(() => ({ tripId: trip.id, mode: trip.mode }));
  const displayMode = layout.tripId === trip.id ? layout.mode : trip.mode;
  const hourly = displayMode === 'hourly';
  const [selectedDay, setSelectedDay] = useState(() => days[0]?.id || 'all');
  const [newActivityId, setNewActivityId] = useState(null);
  const tableRef = useRef(null);
  const dayStripRef = useRef(null);
  const previousView = useRef({ selectedDay, displayMode });
  useLayoutEffect(() => {
    const previous = previousView.current;
    previousView.current = { selectedDay, displayMode };
    if (previous.selectedDay === selectedDay && previous.displayMode === displayMode) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const table = tableRef.current;
    if (!table?.animate) return;
    table.getAnimations().forEach(animation => animation.cancel());
    table.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 180,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards',
    });
  }, [selectedDay, displayMode]);
  useEffect(() => {
    if (!newActivityId) return undefined;
    const day = days.find(item => item.activities.some(row => row.id === newActivityId));
    const shownDay = days.find(item => item.id === selectedDay) || days[0];
    if (!day || (selectedDay !== 'all' && shownDay?.id !== day.id)) return undefined;
    const timer = window.setTimeout(() => setNewActivityId(null), 800);
    return () => window.clearTimeout(timer);
  }, [newActivityId, selectedDay, days]);
  const selectedIndex = days.findIndex(day => day.id === selectedDay);
  const effectiveIndex = selectedDay === 'all' ? -1 : Math.max(0, selectedIndex);
  const visibleDays = effectiveIndex < 0 ? days : days.slice(effectiveIndex, effectiveIndex + 1);
  useLayoutEffect(() => {
    const centerSelected = () => {
      const strip = dayStripRef.current;
      const selected = strip?.querySelector('[aria-pressed="true"]');
      if (!strip || !selected || !strip.clientWidth) return;
      const viewport = strip.getBoundingClientRect();
      const button = selected.getBoundingClientRect();
      strip.scrollLeft += (button.left + button.right - viewport.left - viewport.right) / 2;
    };
    centerSelected();
    window.addEventListener('resize', centerSelected);
    return () => window.removeEventListener('resize', centerSelected);
  }, [effectiveIndex, selectedDay, days.length]);

  const saveDays = (nextDays, message) => save({ ...trip, days: nextDays }, message);

  function changeColumns(nextColumns, updateRow = row => row) {
    return save({
      ...trip,
      columns: { ...trip.columns, [sectionId]: nextColumns },
      days: days.map(day => ({ ...day, activities: day.activities.map(updateRow) })),
    }, 'Đã cập nhật cột.');
  }

  function editActivity(day, activity, draftName) {
    const availableDays = days.length ? days : [{ id: newId(), date: '', activities: [] }];

    async function submit(data) {
      const name = data.get('name').trim();
      const location = data.get('location').trim();
      if (!name) throw new Error('Nhập tên hoạt động.');

      const dayId = data.get('dayId');
      const time = data.get('time');
      const updated = {
        ...activity,
        id: activity?.id || newId(),
        name,
        detail: '',
        location,
        map: '',
        time,
        part: data.get('part') || activity?.part || periodForTime(time),
        note: data.get('note').trim(),
        values: readCustomValues(data, columns),
      };
      const nextDays = availableDays.map(item => {
        if (item.id === dayId && item.id === day?.id && activity) {
          return { ...item, activities: item.activities.map(row => row.id === updated.id ? updated : row) };
        }
        if (item.id === dayId) return { ...item, activities: [...item.activities, updated] };
        if (activity && item.id === day?.id) {
          return { ...item, activities: item.activities.filter(row => row.id !== updated.id) };
        }
        return item;
      });
      await saveDays(nextDays, activity ? 'Đã lưu hoạt động.' : 'Đã thêm hoạt động.');
      if (!activity) {
        setNewActivityId(updated.id);
      }
    }

    modal.open(
      activity ? 'Sửa hoạt động' : 'Thêm hoạt động',
      <ActivityForm
        days={availableDays}
        dayId={day?.id || availableDays[0].id}
        activity={activity}
        draftName={draftName}
        columns={columns}
        hourly={trip.mode === 'hourly'}
        onSave={submit}
        close={modal.close}
      />,
    );
  }

  function deleteActivity(day, activity) {
    modal.open('Xóa hoạt động?', <EditorForm close={modal.close} submitLabel="Xóa hoạt động" onSave={() =>
      saveDays(days.map(item => (
        item.id === day.id
          ? { ...item, activities: item.activities.filter(row => row.id !== activity.id) }
          : item
      )), 'Đã xóa hoạt động.')
    } />, `Bạn có muốn xóa “${activity.name}” khỏi lịch trình?`);
  }

  function addDay() {
    const lastDate = days.at(-1)?.date;
    const defaultDate = lastDate ? addDate(lastDate, 1) : '';
    modal.open(
      'Thêm ngày',
      <EditorForm close={modal.close} submitLabel="Thêm ngày" onSave={async data => {
        const day = { id: newId(), date: data.get('date'), activities: [] };
        await saveDays([...days, day], 'Đã thêm ngày.');
        setSelectedDay(day.id);
      }}>
        <Field label="Ngày" optional>
          <input name="date" type="date" max="9999-12-31" defaultValue={defaultDate || ''} />
        </Field>
      </EditorForm>,
    );
  }

  function openDaySettings() {
    modal.open(
      'Cài đặt ngày',
      <EditorForm close={modal.close} onSave={data => saveDays(
        days
          .filter(day => !data.has(`remove-${day.id}`))
          .map(day => ({ ...day, date: data.get(`date-${day.id}`) })),
        'Đã lưu cài đặt ngày.',
      )}>
        {days.map((day, index) => (
          <div key={day.id}>
            <Field label={`Ngày ${index + 1}`}>
              <input name={`date-${day.id}`} type="date" max="9999-12-31" defaultValue={day.date} />
            </Field>
            <label className="itinerary-remove-day">
              <input name={`remove-${day.id}`} type="checkbox" />
              Xóa ngày {index + 1} và các hoạt động trong ngày
            </label>
          </div>
        ))}
      </EditorForm>,
      'Bạn có thể đổi hoặc để trống ngày trên lịch. Khi lưu, các ngày được chọn để xóa sẽ mất toàn bộ hoạt động.',
    );
  }

  const columnProps = { columns, editable, busy, modal, onChange: changeColumns };
  const allDays = effectiveIndex < 0;
  const visibleColumnCount = 4 + columns.length + Number(editable);

  function renderDay(day, dayIndex) {
    const displayedActivities = hourly ? day.activities : [...day.activities].sort((a, b) => {
      const rank = activity => {
        const index = periods.findIndex(([id]) => id === (activity.part || periodForTime(activity.time)));
        return index < 0 ? periods.length : index;
      };
      return rank(a) - rank(b);
    });
    return (
      <DayGroup key={day.id} day={day} index={dayIndex} allDays={allDays} columnCount={visibleColumnCount}>
        {day.activities.length === 0 && (
          <tr>
            <td className="empty-table-message" colSpan={visibleColumnCount}>
              {editable ? (
                <button className="button button-small button-quiet" type="button" disabled={busy} onClick={() => editActivity(day)}>
                  <Icon name="add" /> Thêm hoạt động
                </button>
              ) : 'Chưa có hoạt động'}
            </td>
          </tr>
        )}
        {displayedActivities.map((activity, index) => {
          const part = activity.part || periodForTime(activity.time);
          const previous = displayedActivities[index - 1];
          const previousPart = previous && (previous.part || periodForTime(previous.time));
          const locationUrl = mapUrl(activity.location);
          return (
            <Fragment key={activity.id}>
            {!hourly && part !== previousPart && <tr className="period-heading"><th scope="row" colSpan={visibleColumnCount}>{['Morning', 'Afternoon', 'Night'].includes(part) && <Icon name={part.toLowerCase()} className="period-icon" />}Buổi {periodNames[part]?.toLocaleLowerCase('vi-VN') || part}</th></tr>}
            <tr className={`mobile-card-row${newActivityId === activity.id ? ' motion-new-row' : ''}`}>
              <td className="itinerary-desktop-time"><span className="time-value">{activity.time || '—'}</span></td>
              <td className="mobile-card-main">
                <span className="itinerary-mobile-time">{activity.time || 'Chưa đặt giờ'}</span>
                {editable ? (
                  <button
                    className="activity-name cell-edit"
                    type="button"
                    aria-label={`Sửa hoạt động ${activity.name}`}
                    onClick={() => editActivity(day, activity)}
                    disabled={busy}
                  >
                    {activity.name}
                  </button>
                ) : <span className="activity-name">{activity.name}</span>}
                <div className="itinerary-mobile-summary">
                  <div className="itinerary-mobile-location">
                    <Icon name="pin" />
                    <span className="itinerary-location-content">
                      <span>{activity.location || 'Chưa có địa điểm'}</span>
                    </span>
                  </div>
                </div>
                {(locationUrl || activity.note) && <div className="itinerary-mobile-actions">
                  {locationUrl && <a className="map-link" href={locationUrl} target="_blank" rel="noreferrer" aria-label={`Bản đồ: ${activity.location || activity.name}`}><Icon name="pin" /> Xem bản đồ</a>}
                  {activity.note && <NoteDisclosure note={activity.note} className="itinerary-mobile-note" />}
                </div>}
                {columns.length > 0 && <dl className="itinerary-mobile-fields"><MobileCustomDetails columns={columns} row={activity} /></dl>}
              </td>
              <td className="itinerary-desktop-location">
                <span className="location-value">{activity.location || '—'}</span>
                {locationUrl && (
                  <a
                    className="map-link"
                    href={locationUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Bản đồ: ${activity.location || activity.name}`}
                  >
                    <Icon name="pin" /> Xem bản đồ
                  </a>
                )}
              </td>
              <td className="notes-value">{activity.note ? <NoteDisclosure note={activity.note} /> : '—'}</td>
              <CustomCells columns={columns} row={activity} editable={editable && !busy} onEdit={() => editActivity(day, activity)} />
              {editable && (
                <td className="row-action-cell">
                  <div className="section-row-actions itinerary-desktop-actions">
                    <button className="button button-small" type="button" disabled={busy} aria-label={`Sửa hoạt động ${activity.name}`} onClick={() => editActivity(day, activity)}><Icon name="edit" /></button>
                    <RemoveButton label={`Xóa hoạt động ${activity.name}`} disabled={busy} onClick={() => deleteActivity(day, activity)} />
                  </div>
                  <RowMoreMenu label={`Tùy chọn hoạt động ${activity.name}`} title="Tùy chọn hoạt động">
                      <button className="button button-small" type="button" disabled={busy} onClick={() => editActivity(day, activity)}><Icon name="edit" />Sửa hoạt động</button>
                      <button className="button button-small" type="button" disabled={busy} onClick={() => deleteActivity(day, activity)}><Icon name="delete" />Xóa hoạt động</button>
                  </RowMoreMenu>
                </td>
              )}
            </tr>
            </Fragment>
          );
        })}
      </DayGroup>
    );
  }

  return (
    <>
      {editable && <ImportTrigger draft={importDraft} category="activity" onImport={name => editActivity(days[0], null, name)} />}
      <WorkspaceHeading title="Kế hoạch từng ngày" description="Cả nhóm có thể bổ sung và điều chỉnh lịch trình khi cần.">
        {editable && <WorkspaceActions>
          <WorkspaceAction desktopOnly disabled={busy || !days.length} onClick={openDaySettings}>Cài đặt ngày</WorkspaceAction>
          <WorkspaceAction icon="add" disabled={busy} onClick={addDay}>Thêm ngày</WorkspaceAction>
          <WorkspaceAction icon="add" variant="default" disabled={busy} onClick={() => editActivity(days[effectiveIndex < 0 ? 0 : effectiveIndex])}>Thêm hoạt động</WorkspaceAction>
        </WorkspaceActions>}
      </WorkspaceHeading>

      <div className="table-tools">
        <div className="table-tools-left">
          {days.length ? <div className="day-navigation" aria-label="Chọn ngày lịch trình">
            <div className="day-stepper">
            <button className="button button-small day-arrow" type="button" aria-label="Ngày trước" disabled={effectiveIndex <= 0} onClick={() => setSelectedDay(days[effectiveIndex - 1].id)}>‹</button>
            <span className="day-current" aria-live="polite">{effectiveIndex < 0 ? 'Tất cả ngày' : <>{`Ngày ${effectiveIndex + 1}`}{days[effectiveIndex]?.date && <small>{formatDate(days[effectiveIndex].date)}</small>}</>}</span>
            <button className="button button-small day-arrow" type="button" aria-label="Ngày tiếp theo" disabled={effectiveIndex < 0 || effectiveIndex >= days.length - 1} onClick={() => setSelectedDay(days[effectiveIndex + 1].id)}>›</button>
            </div>
            <button className="button button-small day-desktop-all" type="button" aria-pressed={effectiveIndex < 0} onClick={() => setSelectedDay(effectiveIndex < 0 ? days[0].id : 'all')}>{effectiveIndex < 0 ? 'Chọn ngày đầu' : 'Tất cả ngày'}</button>
            <div className="mobile-day-navigation">
              <button className="button button-small mobile-day-all" type="button" aria-pressed={effectiveIndex < 0} onClick={() => setSelectedDay('all')}>Tất cả ngày</button>
              <div ref={dayStripRef} className={`mobile-day-strip${effectiveIndex >= 0 ? ' has-selected-day' : ''}`} role="group" aria-label="Chọn ngày lịch trình">
                {days.map((day, index) => <button className="mobile-day-button" key={day.id} type="button" aria-pressed={effectiveIndex === index} onClick={() => setSelectedDay(day.id)}>
                  <span>Ngày {index + 1}</span>{day.date && <small>{formatDate(day.date)}</small>}
                </button>)}
              </div>
            </div>
          </div> : <span className="day-range">Chưa có ngày</span>}
          <div className="schedule-toggle" role="group" aria-label="Kiểu lịch trình">
            {[['parts', 'Theo buổi'], ['hourly', 'Theo giờ']].map(([mode, name]) => (
              <button
                key={mode}
                type="button"
                className={displayMode === mode ? 'active' : ''}
                aria-pressed={displayMode === mode}
                onClick={() => setLayout({ tripId: trip.id, mode })}
              >
                <Icon name={mode === 'parts' ? 'morning' : 'clock'} />{name}
              </button>
            ))}
          </div>
        </div>
        <ColumnControls {...columnProps} rows={activities} mobileExtra={{ label: 'Cài đặt ngày', disabled: busy || !days.length, onClick: openDaySettings }} />
      </div>

      <div ref={tableRef} className="table-scroll mobile-card-table" tabIndex={0} aria-label="Bảng lịch trình có thể cuộn ngang">
        <table className={`itinerary-table single-day${hourly ? ' hourly' : ''}`}>
          <colgroup>
            <col className="time-col" />
            <col className="activity-col" />
            <col className="location-col" />
            <col className="notes-col" />
            {columns.map(column => <col key={column.id} style={{ width: 190 }} />)}
            {editable && <col style={{ width: 120 }} />}
          </colgroup>
          <thead>
            <tr>
              <th scope="col"><ColumnLabel icon="clock">Giờ bắt đầu</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="itinerary">Hoạt động</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="pin">Địa điểm</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="custom">Ghi chú</ColumnLabel></th>
              <CustomHeaders {...columnProps} />
              {editable && <th scope="col" className="row-actions-heading"><ColumnLabel icon="edit">Thao tác</ColumnLabel></th>}
            </tr>
          </thead>
          {visibleDays.map(day => renderDay(day, days.indexOf(day)))}
          {!days.length && (
            <tbody><tr><td className="empty-table-message" colSpan={visibleColumnCount}>Chưa có ngày trong lịch trình.</td></tr></tbody>
          )}
        </table>
      </div>

      <div className="work-footer">
        <span className="desktop-table-hint">Cuộn ngang để xem thêm cột</span>
        <span className="mobile-table-hint">Cuộn ngang để xem thêm cột</span>
      </div>
    </>
  );
}
