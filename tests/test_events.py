from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


class EventsListingAndSearchTest(APITestCase):
    def setUp(self):
        self.login_url = "/api/auth/login/"
        self.events_url = "/api/events/"
        self.search_url = "/api/events/search/"

        self.admin_data = {
            "username": "adminuser",
            "password": "adminpassword123",
        }
        self.admin = User.objects.create_superuser(
            username=self.admin_data["username"],
            email="admin@example.com",
            password=self.admin_data["password"],
        )

        now = timezone.now()
        self.past_event = self._create_event(
            event_code="EVT-PAST-1",
            name="Past Archival Talk",
            venue="Old Hall",
            category="conference",
            date_time=(now - timedelta(days=5)).isoformat(),
            ticket_price="20.00",
            seats_available=50,
        )
        self.upcoming_concert = self._create_event(
            event_code="EVT-UP-1",
            name="Indie Rock Night",
            venue="City Arena",
            category="concert",
            date_time=(now + timedelta(days=10)).isoformat(),
            ticket_price="75.00",
            seats_available=200,
        )
        self.upcoming_conference = self._create_event(
            event_code="EVT-UP-2",
            name="Cloud Architecture Summit",
            venue="Convention Center",
            category="conference",
            date_time=(now + timedelta(days=30)).isoformat(),
            ticket_price="120.00",
            seats_available=150,
        )
        self.upcoming_sports = self._create_event(
            event_code="EVT-UP-3",
            name="City Marathon Finals",
            venue="Central Stadium",
            category="sports",
            date_time=(now + timedelta(days=60)).isoformat(),
            ticket_price="25.00",
            seats_available=500,
        )

        # Clear auth credentials so public read/search tests run unauthenticated
        self.client.credentials()

    def _authenticate_admin(self):
        response = self.client.post(
            self.login_url,
            self.admin_data,
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {response.data['access']}"
        )

    def _create_event(self, **overrides):
        self._authenticate_admin()
        payload = {
            "event_code": "EVT-BASE",
            "name": "Base Event",
            "venue": "Main Hall",
            "category": "conference",
            "date_time": (timezone.now() + timedelta(days=15)).isoformat(),
            "ticket_price": "50.00",
            "seats_available": 100,
        }
        payload.update(overrides)
        response = self.client.post(self.events_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data

    def _extract_codes(self, response_data):
        items = (
            response_data["results"]
            if isinstance(response_data, dict) and "results" in response_data
            else response_data
        )
        return [item["event_code"] for item in items]

    def test_list_events_returns_only_upcoming_events(self):
        response = self.client.get(self.events_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        codes = self._extract_codes(response.data)
        self.assertIn("EVT-UP-1", codes)
        self.assertIn("EVT-UP-2", codes)
        self.assertIn("EVT-UP-3", codes)
        self.assertNotIn("EVT-PAST-1", codes)

    def test_search_by_name(self):
        response = self.client.get(self.search_url, {"name": "Indie"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = self._extract_codes(response.data)
        self.assertEqual(codes, ["EVT-UP-1"])

    def test_search_by_venue(self):
        response = self.client.get(
            self.search_url, {"venue": "Convention Center"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = self._extract_codes(response.data)
        self.assertEqual(codes, ["EVT-UP-2"])

    def test_search_by_category(self):
        response = self.client.get(self.search_url, {"category": "sports"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = self._extract_codes(response.data)
        self.assertEqual(codes, ["EVT-UP-3"])

    def test_search_by_date_range(self):
        now = timezone.now()
        start_dt = (now + timedelta(days=20)).isoformat()
        end_dt = (now + timedelta(days=45)).isoformat()

        response = self.client.get(
            self.search_url,
            {"start_date": start_dt, "end_date": end_dt},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = self._extract_codes(response.data)
        self.assertEqual(codes, ["EVT-UP-2"])

    def test_search_by_price_range(self):
        response = self.client.get(
            self.search_url,
            {"min_price": "30.00", "max_price": "100.00"},
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = self._extract_codes(response.data)
        self.assertEqual(codes, ["EVT-UP-1"])

    def test_search_combines_multiple_filters(self):
        response = self.client.get(
            self.search_url,
            {
                "category": "conference",
                "venue": "Convention",
                "min_price": "100.00",
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = self._extract_codes(response.data)
        self.assertEqual(codes, ["EVT-UP-2"])

    def test_search_no_matches_returns_empty_list(self):
        response = self.client.get(
            self.search_url, {"name": "NonExistentEventTitle"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self._extract_codes(response.data), [])

    def test_search_rejects_invalid_date_and_price(self):
        for query_params in (
            {"start_date": "not-a-date"},
            {"min_price": "not-a-decimal"},
        ):
            with self.subTest(query_params=query_params):
                response = self.client.get(self.search_url, query_params)
                self.assertEqual(
                    response.status_code, status.HTTP_400_BAD_REQUEST
                )