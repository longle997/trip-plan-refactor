"""Read the browser trip projection using the caller's existing cursor."""

from .trip_errors import UnsupportedTripContent


def read_trip_snapshot(cursor, trip_id, row, role, viewer_id=None, *, asset_url=None):
    def query(sql, params=(trip_id,)):
        cursor.execute(sql, params)
        return cursor.fetchall()

    def text_date(value):
        return value.isoformat() if value is not None else ''

    def text_time(value):
        return value.strftime('%H:%M') if value is not None else ''

    # Only expose an authorized proxy URL, never an object key.
    asset_meta = {
        str(asset_id): name
        for asset_id, name in query(
            'SELECT id, original_name FROM trip_plan.assets WHERE trip_id=%s'
        )
    }

    def asset(asset_id):
        if asset_id is None:
            return None
        key = str(asset_id)
        if key not in asset_meta or asset_url is None:
            raise UnsupportedTripContent()
        return {'id': key, 'name': asset_meta[key], 'url': asset_url(str(trip_id), key)}

    activities = {}
    for aid, did, part, name, detail, location, maps, start, note, values in query(
        'SELECT id,day_id,part,name,detail,location,map_url,start_time,note,custom_values FROM trip_plan.activities WHERE trip_id=%s ORDER BY position'
    ):
        activities.setdefault(str(did), []).append(
            {
                'id': str(aid),
                'part': part,
                'name': name,
                'detail': detail,
                'location': location,
                'map': maps,
                'time': text_time(start),
                'note': note,
                'values': values,
            }
        )
    days = [
        {
            'id': str(did),
            'date': text_date(day_date),
            'activities': activities.get(str(did), []),
        }
        for did, day_date in query(
            'SELECT id,day_date FROM trip_plan.days WHERE trip_id=%s ORDER BY position'
        )
    ]
    sections = query(
        'SELECT id,section_key,name,is_custom FROM trip_plan.sections WHERE trip_id=%s ORDER BY position'
    )
    by_section = {str(sid): key for sid, key, _name, _custom in sections}
    columns = {}
    for cid, sid, name, kind, choices in query(
        'SELECT id,section_id,name,kind,choices FROM trip_plan.custom_columns WHERE trip_id=%s ORDER BY position'
    ):
        columns.setdefault(by_section[str(sid)], []).append(
            {'id': str(cid), 'name': name, 'type': kind, 'choices': choices}
        )
    custom_rows = {}
    for rid, sid, name, values in query(
        'SELECT id,section_id,name,custom_values FROM trip_plan.custom_rows WHERE trip_id=%s ORDER BY position'
    ):
        custom_rows.setdefault(str(sid), []).append(
            {'id': str(rid), 'name': name, 'values': values}
        )
    custom_sections = [
        {'id': key, 'name': name, 'rows': custom_rows.get(str(sid), [])}
        for sid, key, name, custom in sections
        if custom
    ]
    people = [
        {'id': str(pid), 'name': name, 'phone': phone, 'values': values}
        for pid, name, phone, values in query(
            'SELECT id,name,phone,custom_values FROM trip_plan.people WHERE trip_id=%s ORDER BY position'
        )
    ]
    expenses = []
    for (
        eid,
        name,
        amount,
        payer,
        expense_date,
        expense_time,
        notes,
        receipt,
        values,
    ) in query(
        'SELECT id,name,amount,payer,expense_date,expense_time,notes,receipt_asset_id,custom_values FROM trip_plan.expenses WHERE trip_id=%s ORDER BY position'
    ):
        entry = {
            'id': str(eid),
            'name': name,
            'amount': amount,
            'payer': payer,
            'date': text_date(expense_date),
            'time': text_time(expense_time),
            'notes': notes,
            'values': values,
        }
        if receipt:
            entry['bill'] = asset(receipt)
        expenses.append(entry)
    photos = {}
    for hotel_id, aid in query(
        'SELECT hotel_id,asset_id FROM trip_plan.hotel_photos WHERE trip_id=%s ORDER BY position'
    ):
        photos.setdefault(str(hotel_id), []).append(asset(aid))
    hotels = [
        {
            'id': str(hid),
            'name': name,
            'location': location,
            'phone': phone,
            'photos': photos.get(str(hid), []),
            'values': values,
        }
        for hid, name, location, phone, values in query(
            'SELECT id,name,location,phone,custom_values FROM trip_plan.hotels WHERE trip_id=%s ORDER BY position'
        )
    ]
    # Kept as an empty compatibility field; hotel-specific voting is retired.
    votes = {}
    transit = [
        {
            'id': str(tid),
            'name': name,
            'mode': mode,
            'start': text_time(start),
            'arrival': text_time(arrival),
            'arrivalDate': text_date(arrival_date),
            'pickup': pickup,
            'phone': phone,
            'date': text_date(travel_date),
            'values': values,
        }
        for tid, name, mode, start, arrival, arrival_date, pickup, phone, travel_date, values in query(
            'SELECT id,name,mode,start_time,arrival_time,arrival_date,pickup,phone,transit_date,custom_values FROM trip_plan.transit WHERE trip_id=%s ORDER BY position'
        )
    ]
    rentals = [
        {
            'id': str(rid),
            'name': name,
            'phone': phone,
            'location': location,
            'pickupDate': text_date(pickup),
            'returnDate': text_date(ret),
            'values': values,
        }
        for rid, name, phone, location, pickup, ret, values in query(
            'SELECT id,name,phone,location,pickup_date,return_date,custom_values FROM trip_plan.rental_vehicles WHERE trip_id=%s ORDER BY position'
        )
    ]
    checkin_photos = {}
    for checkin_id, aid in query(
        'SELECT check_in_id,asset_id FROM trip_plan.check_in_photos WHERE trip_id=%s ORDER BY position'
    ):
        checkin_photos.setdefault(str(checkin_id), []).append(asset(aid))
    check_ins = [
        {
            'id': str(cid),
            'place': place,
            'location': location,
            'fee': fee,
            'photos': checkin_photos.get(str(cid), []),
        }
        for cid, place, location, fee in query(
            'SELECT id,place,location,fee FROM trip_plan.check_ins WHERE trip_id=%s ORDER BY position'
        )
    ]
    menu_photos = {}
    for food_id, aid in query(
        'SELECT food_place_id,asset_id FROM trip_plan.food_place_photos WHERE trip_id=%s ORDER BY position'
    ):
        menu_photos.setdefault(str(food_id), []).append(asset(aid))
    food_places = [
        {
            'id': str(fid),
            'name': name,
            'location': location,
            'priceText': price,
            'hours': hours,
            'eaten': eaten,
            'photos': menu_photos.get(str(fid), []),
        }
        for fid, name, location, price, hours, eaten in query(
            'SELECT id,name,location,price_text,hours,eaten FROM trip_plan.food_places WHERE trip_id=%s ORDER BY position'
        )
    ]
    trip = {
        'id': str(trip_id),
        'title': row[1],
        'mode': row[2],
        'revision': row[3],
        'days': days,
        'people': people,
        'expenses': expenses,
        'hotels': hotels,
        'votes': votes,
        'transit': transit,
        'rentalVehicles': rentals,
        'checkIns': check_ins,
        'foodPlaces': food_places,
        'customSections': custom_sections,
        'columns': columns,
        'sectionOrder': [
            key for _sid, key, _name, _custom in sections if key != 'rentalVehicles'
        ],
    }
    cover = query('SELECT asset_id FROM trip_plan.trip_covers WHERE trip_id=%s')
    if cover:
        trip['coverImage'] = asset(cover[0][0])
    fund = query('SELECT initial_amount FROM trip_plan.funds WHERE trip_id=%s')
    if fund:
        additions = [
            {'id': str(aid), 'amount': amount, 'date': text_date(added_date)}
            for aid, amount, added_date in query(
                'SELECT id,amount,contribution_date FROM trip_plan.fund_additions WHERE trip_id=%s ORDER BY position'
            )
        ]
        trip['fund'] = {'initial': fund[0][0], 'contributions': additions}
    if query("SELECT to_regclass('trip_plan.trip_settlement') IS NOT NULL", ())[0][0]:
        settlement = query(
            'SELECT content FROM trip_plan.trip_settlement WHERE trip_id=%s'
        )
        if settlement:
            trip['settlement'] = settlement[0][0]
    if role != 'viewer':
        trip['ownerId'] = str(row[0])
        emails = query(
            'SELECT u.email FROM trip_plan.trip_editors e JOIN auth.users u ON u.id=e.user_id WHERE e.trip_id=%s AND u.email IS NOT NULL ORDER BY u.email'
        )
        pending = query(
            'SELECT email FROM trip_plan.pending_editors WHERE trip_id=%s ORDER BY email'
        )
        trip['members'] = sorted(
            {email.lower() for (email,) in emails + pending if email}
        )
    from .polls import snapshot as poll_snapshot

    trip['polls'] = poll_snapshot(
        cursor,
        trip_id,
        role == 'editor' or (viewer_id is not None and str(row[0]) == str(viewer_id)),
    )
    return {'trip': trip, 'role': role}
