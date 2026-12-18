"""The extracted validation needs no PostgreSQL or HTTP application."""

import unittest
from copy import deepcopy
from uuid import UUID, uuid4

from backend.app.trip_document import validate_document
from backend.app.trip_errors import TripNotFound


class TripDocumentTests(unittest.TestCase):
    def setUp(self):
        self.trip_id = uuid4()
        self.legacy = {
            'id': str(self.trip_id),
            'title': '  Đà Lạt  ',
            'mode': 'parts',
            'sectionOrder': ['itinerary', 'people'],
            'columns': {},
            'customSections': [],
            'days': [],
            'people': [],
            'expenses': [],
            'hotels': [],
            'transit': [],
            'rentalVehicles': [],
        }

    def test_normalizes_title_without_injecting_optional_fields_into_legacy_input(self):
        original = deepcopy(self.legacy)
        validated = validate_document(self.trip_id, self.legacy)
        self.assertEqual(validated.title, 'Đà Lạt')
        self.assertEqual(validated.order, ['itinerary', 'people'])
        self.assertEqual(validated.check_ins, [])
        self.assertEqual(validated.food_places, [])
        self.assertEqual(self.legacy, original)

    def test_rejects_section_replacement_with_leftover_rows(self):
        bad_documents = (
            {**self.legacy, 'expenses': [{'name': 'Meal'}]},
            {**self.legacy, 'transit': [{'name': 'Bus'}]},
            {**self.legacy, 'checkIns': [{'place': 'Map pin'}]},
        )
        for content in bad_documents:
            with (
                self.subTest(content=content),
                self.assertRaisesRegex(ValueError, 'Removed'),
            ):
                validate_document(self.trip_id, content)

    def test_keeps_distinct_malformed_and_different_trip_identity_errors(self):
        with self.assertRaises(TripNotFound):
            validate_document(self.trip_id, {**self.legacy, 'id': 'bad'})
        with self.assertRaisesRegex(ValueError, 'Trip identity mismatch'):
            validate_document(self.trip_id, {**self.legacy, 'id': str(UUID(int=0))})
