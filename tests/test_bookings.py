from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from events.models import Event

User = get_user_model()


class BookingsTest(APITestCase):
    def setUp(self):
        self.login_url = "/api/auth/login/"
        self.events_url = "/api/events/"
        self.my_bookings_url = "/api/bookings/me/"

        self.user_data = {
            "username": "testuser",
            "password": "testpassword123",
        }
        self.other_user_data = {
            "username": "otheruser",
            "password": "otherpassword123",
        }
        self.admin_data = {
            "username": "adminuser",
            "password": "adminpassword123",
        }

        self.user = User.objects.create_user(**self.user_data)
        self.other_user = User.objects.create_user(**self.other_user_data)
        self.admin = User.objects.create_superuser(
            username=self.admin_data["username"],
            email="admin@example.com",
            password=self.admin_data["password"],
        )

    def _authenticate(self, username, password):
        response = self.client.post(
            self.login_url,
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {response.data['access']}"
        )
        return response

    def _create_event_as_admin(self, event_code, **overrides):
        self._authenticate(**self.admin_data)
        payload = {
            "event_code": event_code,
            "name": "Booking Test Event",
            "venue": "Main Hall",
            "category": "concert",
            "date_time": (timezone.now() + timedelta(days=20)).isoformat(),
            "ticket_price": "50.00",
            "seats_available": 100,
        }
        payload.update(overrides)
        response = self.client.post(self.events_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data

    def _book_url(self, event_id):
        return f"{self.events_url}{event_id}/book/"

    def _cancel_url(self, booking_id):
        return f"/api/bookings/{booking_id}/cancel/"

    def _extract_items(self, response_data):
        if isinstance(response_data, dict) and "results" in response_data:
            return response_data["results"]
        return response_data

    def test_unauthenticated_user_cannot_access_bookings(self):
        event = self._create_event_as_admin("EVT-BKG-101")
        self.client.credentials()

        book_res = self.client.post(
            self._book_url(event["id"]), {"tickets": 2}, format="json"
        )
        list_res = self.client.get(self.my_bookings_url)
        cancel_res = self.client.post(self._cancel_url(1), format="json")

        for response in (book_res, list_res, cancel_res):
            with self.subTest(status_code=response.status_code):
                self.assertIn(
                    response.status_code,
                    [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN],
                )

    def test_user_can_book_tickets_and_seats_decrease(self):
        event = self._create_event_as_admin("EVT-BKG-102", seats_available=50)
        self._authenticate(**self.user_data)

        response = self.client.post(
            self._book_url(event["id"]), {"tickets": 3}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["total_price"], "150.00")
        self.assertEqual(response.data["status"], "confirmed")

        event_response = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(event_response.status_code, status.HTTP_200_OK)
        self.assertEqual(event_response.data["seats_available"], 47)

        Event.objects.filter(pk=event["id"]).update(ticket_price="99.00")
        booking_response = self.client.get(self.my_bookings_url)
        self.assertEqual(
            booking_response.data[0]["total_price"],
            "150.00",
        )

    def test_past_event_cannot_be_booked(self):
        event = self._create_event_as_admin(
            "EVT-BKG-107",
            date_time=(timezone.now() - timedelta(minutes=1)).isoformat(),
            seats_available=10,
        )
        self._authenticate(**self.user_data)

        response = self.client.post(
            self._book_url(event["id"]), {"tickets": 2}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        event_response = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(event_response.data["seats_available"], 10)

    def test_book_tickets_rejects_insufficient_seats_and_invalid_counts(self):
        event = self._create_event_as_admin("EVT-BKG-103", seats_available=2)
        self._authenticate(**self.user_data)

        for invalid_payload in (
            {"tickets": 3},
            {"tickets": 0},
            {"tickets": -2},
            {"tickets": "two"},
            {"tickets": True},
            {"tickets": 1.0},
            {"tickets": "2"},
        ):
            with self.subTest(payload=invalid_payload):
                response = self.client.post(
                    self._book_url(event["id"]), invalid_payload, format="json"
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        event_response = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(event_response.data["seats_available"], 2)

    def test_get_my_bookings_returns_only_logged_in_users_bookings(self):
        event = self._create_event_as_admin("EVT-BKG-104", seats_available=50)

        self._authenticate(**self.user_data)
        first_booking = self.client.post(
            self._book_url(event["id"]), {"tickets": 2}, format="json"
        )
        self.assertEqual(first_booking.status_code, status.HTTP_201_CREATED)

        self._authenticate(**self.other_user_data)
        second_booking = self.client.post(
            self._book_url(event["id"]), {"tickets": 1}, format="json"
        )
        self.assertEqual(second_booking.status_code, status.HTTP_201_CREATED)

        self._authenticate(**self.user_data)
        my_response = self.client.get(self.my_bookings_url)
        self.assertEqual(my_response.status_code, status.HTTP_200_OK)

        items = self._extract_items(my_response.data)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["id"], first_booking.data["id"])

    def test_user_can_cancel_own_booking_and_seats_restore(self):
        event = self._create_event_as_admin("EVT-BKG-105", seats_available=20)
        self._authenticate(**self.user_data)

        booking_res = self.client.post(
            self._book_url(event["id"]), {"tickets": 4}, format="json"
        )
        self.assertEqual(booking_res.status_code, status.HTTP_201_CREATED)
        booking_id = booking_res.data["id"]

        after_book_event = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(after_book_event.data["seats_available"], 16)

        cancel_res = self.client.post(self._cancel_url(booking_id), format="json")
        self.assertIn(
            cancel_res.status_code,
            [status.HTTP_200_OK, status.HTTP_204_NO_CONTENT],
        )
        self.assertEqual(cancel_res.data["status"], "cancelled")

        after_cancel_event = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(after_cancel_event.data["seats_available"], 20)

        repeated_cancel_res = self.client.post(
            self._cancel_url(booking_id), format="json"
        )
        self.assertEqual(
            repeated_cancel_res.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        final_event = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(final_event.data["seats_available"], 20)

    def test_booking_cannot_be_cancelled_after_event_starts(self):
        event = self._create_event_as_admin("EVT-BKG-108", seats_available=20)
        self._authenticate(**self.user_data)
        booking_res = self.client.post(
            self._book_url(event["id"]), {"tickets": 4}, format="json"
        )
        self.assertEqual(booking_res.status_code, status.HTTP_201_CREATED)

        Event.objects.filter(pk=event["id"]).update(
            date_time=timezone.now() - timedelta(seconds=1)
        )
        cancel_res = self.client.post(
            self._cancel_url(booking_res.data["id"]), format="json"
        )

        self.assertEqual(
            cancel_res.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        booking_response = self.client.get(self.my_bookings_url)
        self.assertEqual(booking_response.data[0]["status"], "confirmed")
        event_response = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(event_response.data["seats_available"], 16)

    def test_other_user_cannot_cancel_someone_elses_booking(self):
        event = self._create_event_as_admin("EVT-BKG-106", seats_available=20)
        self._authenticate(**self.user_data)

        booking_res = self.client.post(
            self._book_url(event["id"]), {"tickets": 2}, format="json"
        )
        self.assertEqual(booking_res.status_code, status.HTTP_201_CREATED)
        booking_id = booking_res.data["id"]

        self._authenticate(**self.other_user_data)
        cancel_res = self.client.post(self._cancel_url(booking_id), format="json")
        self.assertIn(
            cancel_res.status_code,
            [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND],
        )

        event_res = self.client.get(f"{self.events_url}{event['id']}/")
        self.assertEqual(event_res.data["seats_available"], 18)