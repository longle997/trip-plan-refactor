"""Replace trip sections using an already-authorized, revision-checked cursor.

These writes deliberately leave membership, version claims, and commit/rollback
with the TripStore transaction owner.
"""

import json
from uuid import uuid4

from .trip_document import (
    maps_url,
    money,
    optional_date,
    optional_time,
    string,
    trimmed,
    validate_custom_values,
)
from .trip_identity import record_id


def replace_trip_sections(
    cur,
    trip_id,
    content,
    document,
    *,
    image,
    cover,
    expense_times,
    transit_existing,
    old_checkin_locations,
    old_checkin_photos,
):
    order, custom_map = document.order, document.custom_sections
    check_ins, food_places = document.check_ins, document.food_places
    for table in (
        'trip_covers',
        'days',
        'people',
        'expenses',
        'hotels',
        'food_place_photos',
        'food_places',
        'check_in_photos',
        'check_ins',
        'transit',
        'rental_vehicles',
        'sections',
    ):
        cur.execute(f'DELETE FROM trip_plan.{table} WHERE trip_id=%s', (trip_id,))
    section_ids = {}
    for position, key in enumerate(
        order + (['rentalVehicles'] if content['columns'].get('rentalVehicles') else [])
    ):
        custom = key in custom_map
        name = string(custom_map[key].get('name'), 60, True) if custom else ''
        sid = uuid4()
        section_ids[key] = sid
        cur.execute(
            'INSERT INTO trip_plan.sections(id,trip_id,section_key,name,position,is_custom) VALUES (%s,%s,%s,%s,%s,%s)',
            (sid, trip_id, key, name, position, custom),
        )
    column_ids = {}
    for section, cols in content['columns'].items():
        if cols and section not in section_ids:
            raise ValueError('Unknown column section')
        for pos, col in enumerate(cols):
            if not isinstance(col, dict):
                raise ValueError('Invalid column')
            cid, kind = record_id(col.get('id')), col.get('type')
            if (
                kind not in ('text', 'time', 'selection', 'location')
                or cid in column_ids
            ):
                raise ValueError('Invalid column')
            choices = col.get('choices', [])
            if not isinstance(choices, list) or any(
                not isinstance(c, str) for c in choices
            ):
                raise ValueError('Invalid choices')
            column_ids[cid] = (section, kind, choices)
            cur.execute(
                'INSERT INTO trip_plan.custom_columns(id,trip_id,section_id,position,name,kind,choices) VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb)',
                (
                    cid,
                    trip_id,
                    section_ids[section],
                    pos,
                    string(col.get('name'), 40, True),
                    kind,
                    json.dumps(choices, ensure_ascii=False),
                ),
            )

    def values(item, section):
        data = item.get('values', {})
        validate_custom_values(data)
        for key, value in data.items():
            if key not in column_ids or column_ids[key][0] != section:
                raise ValueError('Invalid custom column reference')
            if (
                column_ids[key][1] == 'selection'
                and value
                and value not in column_ids[key][2]
            ):
                raise ValueError('Invalid selection')
        return json.dumps(data, ensure_ascii=False)

    for key, section in custom_map.items():
        if not isinstance(section.get('rows'), list):
            raise ValueError('Invalid custom rows')
        for pos, item in enumerate(section['rows']):
            cur.execute(
                'INSERT INTO trip_plan.custom_rows(id,trip_id,section_id,position,name,custom_values) VALUES (%s,%s,%s,%s,%s,%s::jsonb)',
                (
                    record_id(item['id']),
                    trip_id,
                    section_ids[key],
                    pos,
                    string(item.get('name', ''), 120),
                    values(item, key),
                ),
            )
    for pos, day in enumerate(content['days']):
        did = record_id(day['id'])
        cur.execute(
            'INSERT INTO trip_plan.days(id,trip_id,position,day_date) VALUES (%s,%s,%s,%s)',
            (did, trip_id, pos, optional_date(day.get('date'))),
        )
        if not isinstance(day.get('activities'), list):
            raise ValueError('Invalid activities')
        for a_pos, item in enumerate(day['activities']):
            part = item.get('part', 'Morning')
            if part not in ('Morning', 'Afternoon', 'Night'):
                raise ValueError('Invalid activity part')
            cur.execute(
                'INSERT INTO trip_plan.activities(id,trip_id,day_id,position,part,name,detail,location,map_url,start_time,note,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)',
                (
                    record_id(item['id']),
                    trip_id,
                    did,
                    a_pos,
                    part,
                    string(item.get('name'), 120, True),
                    string(item.get('detail', ''), 160),
                    string(item.get('location', ''), 160),
                    maps_url(item.get('map', '')),
                    optional_time(item.get('time')),
                    string(item.get('note', '')),
                    values(item, 'itinerary'),
                ),
            )
    for pos, item in enumerate(content['people']):
        cur.execute(
            'INSERT INTO trip_plan.people(id,trip_id,position,name,phone,custom_values) VALUES (%s,%s,%s,%s,%s,%s::jsonb)',
            (
                record_id(item['id']),
                trip_id,
                pos,
                string(item.get('name'), 120, True),
                string(item.get('phone', ''), 40),
                values(item, 'people'),
            ),
        )
    for pos, item in enumerate(content['expenses']):
        expense_time = (
            optional_time(item['time'])
            if 'time' in item
            else expense_times.get(record_id(item['id']))
        )
        cur.execute(
            'INSERT INTO trip_plan.expenses(id,trip_id,position,name,amount,payer,expense_date,expense_time,notes,receipt_asset_id,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)',
            (
                record_id(item['id']),
                trip_id,
                pos,
                string(item.get('name'), 120, True),
                money(item.get('amount')),
                string(item.get('payer'), 120, True),
                optional_date(item.get('date')),
                expense_time,
                string(item.get('notes', ''), 500),
                image(item.get('bill')),
                values(item, 'expenses'),
            ),
        )
    for pos, item in enumerate(content['hotels']):
        hid = record_id(item['id'])
        cur.execute(
            'INSERT INTO trip_plan.hotels(id,trip_id,position,name,location,phone,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb)',
            (
                hid,
                trip_id,
                pos,
                string(item.get('name'), 120, True),
                string(item.get('location'), 160, True),
                string(item.get('phone', ''), 40),
                values(item, 'hotel'),
            ),
        )
        for photo_pos, photo in enumerate(item.get('photos', [])):
            cur.execute(
                'INSERT INTO trip_plan.hotel_photos(trip_id,hotel_id,asset_id,position) VALUES (%s,%s,%s,%s)',
                (trip_id, hid, image(photo), photo_pos),
            )
    for pos, item in enumerate(check_ins):
        if not isinstance(item, dict):
            raise ValueError('Invalid check-in')
        checkin_id = record_id(item.get('id'))
        location = item.get('location', old_checkin_locations.get(str(checkin_id), ''))
        cur.execute(
            'INSERT INTO trip_plan.check_ins(id,trip_id,position,place,location,fee) VALUES (%s,%s,%s,%s,%s,%s)',
            (
                checkin_id,
                trip_id,
                pos,
                trimmed(item.get('place'), 160, True),
                trimmed(location, 160),
                trimmed(item.get('fee', ''), 160),
            ),
        )
        for photo_pos, photo in enumerate(
            item.get('photos', old_checkin_photos.get(str(checkin_id), []))
        ):
            cur.execute(
                'INSERT INTO trip_plan.check_in_photos(trip_id,check_in_id,asset_id,position) VALUES (%s,%s,%s,%s)',
                (trip_id, checkin_id, image(photo), photo_pos),
            )
    for pos, item in enumerate(food_places):
        if not isinstance(item, dict) or not isinstance(item.get('eaten', False), bool):
            raise ValueError('Invalid food place')
        fid = record_id(item.get('id'))
        cur.execute(
            'INSERT INTO trip_plan.food_places(id,trip_id,position,name,location,price_text,hours,eaten) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)',
            (
                fid,
                trip_id,
                pos,
                trimmed(item.get('name'), 120, True),
                trimmed(item.get('location', ''), 160),
                trimmed(item.get('priceText', ''), 160),
                trimmed(item.get('hours', ''), 160),
                item.get('eaten', False),
            ),
        )
        for photo_pos, photo in enumerate(item.get('photos', [])):
            cur.execute(
                'INSERT INTO trip_plan.food_place_photos(trip_id,food_place_id,asset_id,position) VALUES (%s,%s,%s,%s)',
                (trip_id, fid, image(photo), photo_pos),
            )
    for pos, item in enumerate(content['transit']):
        start = optional_time(item.get('start'))
        if not start or item.get('mode') not in ('Plane', 'Car'):
            raise ValueError('Invalid transit')
        transit_id = record_id(item['id'])
        previous_name, previous_arrival_date = transit_existing.get(
            transit_id, ('', '')
        )
        cur.execute(
            'INSERT INTO trip_plan.transit(id,trip_id,position,name,mode,start_time,arrival_time,arrival_date,pickup,phone,transit_date,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)',
            (
                transit_id,
                trip_id,
                pos,
                string(item.get('name', previous_name), 120),
                item['mode'],
                start,
                optional_time(item.get('arrival')),
                optional_date(item.get('arrivalDate', previous_arrival_date)),
                string(item.get('pickup'), 160, True),
                string(item.get('phone', ''), 40),
                optional_date(item.get('date')),
                values(item, 'transit'),
            ),
        )
    for pos, item in enumerate(content['rentalVehicles']):
        cur.execute(
            'INSERT INTO trip_plan.rental_vehicles(id,trip_id,position,name,phone,location,pickup_date,return_date,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)',
            (
                record_id(item['id']),
                trip_id,
                pos,
                string(item.get('name'), 120, True),
                string(item.get('phone', ''), 40),
                string(item.get('location', ''), 160),
                optional_date(item.get('pickupDate')),
                optional_date(item.get('returnDate')),
                values(item, 'rentalVehicles'),
            ),
        )
    if cover:
        cur.execute(
            'INSERT INTO trip_plan.trip_covers(trip_id,asset_id) VALUES (%s,%s)',
            (trip_id, cover),
        )
