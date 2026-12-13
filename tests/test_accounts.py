from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


class AuthAndPermsTest(APITestCase):
    def setUp(self):
        self.register_url = "/api/auth/register/"
        self.login_url = "/api/auth/login/"
        self.refresh_url = "/api/auth/token/refresh/"
        self.current_user_url = "/api/auth/me/"
        self.events_url = "/api/events/"
        self.user_data = {
            "username": "testuser",
            "password": "testpassword123",
        }
        self.admin_data = {
            "username": "adminuser",
            "password": "adminpassword123",
        }
        self.user = User.objects.create_user(**self.user_data)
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
            "name": "Test Event",
            "venue": "Main Hall",
            "category": "conference",
            "date_time": "2027-05-10T10:00:00Z",
            "ticket_price": "50.00",
            "seats_available": 100,
        }
        payload.update(overrides)
        response = self.client.post(self.events_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data

    def test_register_user(self):
        payload = {
            "username": "newuser",
            "password": "newpassword123",
        }
        response = self.client.post(self.register_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(username="newuser").exists())

    def test_register_duplicate_or_invalid_user_fails(self):
        invalid_payloads = [
            self.user_data,
            {"username": "missingpassword"},
        ]
        for payload in invalid_payloads:
            with self.subTest(payload=payload):
                response = self.client.post(
                    self.register_url, payload, format="json"
                )
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_returns_jwt_tokens(self):
        response = self.client.post(
            self.login_url, self.user_data, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

    def test_refresh_returns_access_token(self):
        login_response = self.client.post(
            self.login_url, self.user_data, format="json"
        )
        response = self.client.post(
            self.refresh_url,
            {"refresh": login_response.data["refresh"]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)

    def test_current_user_returns_staff_role(self):
        self._authenticate(**self.user_data)
        response = self.client.get(self.current_user_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {"username": self.user_data["username"], "is_staff": False},
        )

        self._authenticate(**self.admin_data)
        response = self.client.get(self.current_user_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {"username": self.admin_data["username"], "is_staff": True},
        )

    def test_login_invalid_credentials_fails(self):
        invalid_credentials = [
            {
                "username": self.user_data["username"],
                "password": "wrongpassword",
            },
            {
                "username": "nonexistentuser",
                "password": "testpassword123",
            },
        ]
        for credentials in invalid_credentials:
            with self.subTest(username=credentials["username"]):
                response = self.client.post(
                    self.login_url, credentials, format="json"
                )
                self.assertIn(
                    response.status_code,
                    [status.HTTP_400_BAD_REQUEST, status.HTTP_401_UNAUTHORIZED],
                )

    def test_non_admin_cannot_add_event_with_jwt(self):
        self._authenticate(**self.user_data)
        payload = {
            "event_code": "EVT-101",
            "name": "Tech Summit",
            "venue": "Main Hall",
            "category": "conference",
            "date_time": "2027-05-10T10:00:00Z",
            "ticket_price": "50.00",
            "seats_available": 100,
        }
        response = self.client.post(self.events_url, payload, format="json")
        self.assertIn(
            response.status_code,
            [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN],
        )

    def test_admin_can_add_event_with_jwt(self):
        self._authenticate(**self.admin_data)
        payload = {
            "event_code": "EVT-108",
            "name": "Tech Summit",
            "venue": "Main Hall",
            "category": "conference",
            "date_time": "2027-05-10T10:00:00Z",
            "ticket_price": "50.00",
            "seats_available": 100,
        }
        response = self.client.post(self.events_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_non_admin_cannot_update_event_with_jwt(self):
        event = self._create_event_as_admin("EVT-102")
        self._authenticate(**self.user_data)
        update_payload = {
            "event_code": event["event_code"],
            "name": "Updated Test Event",
            "venue": "Updated Exhibition Center",
            "category": "exhibition",
            "date_time": "2027-06-20T10:00:00Z",
            "ticket_price": "35.00",
            "seats_available": 250,
        }
        response = self.client.put(
            f"{self.events_url}{event['id']}/",
            update_payload,
            format="json",
        )
        self.assertIn(
            response.status_code,
            [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN],
        )

    def test_admin_can_update_event_with_jwt(self):
        event = self._create_event_as_admin("EVT-103")
        update_payload = {
            "event_code": event["event_code"],
            "name": "Updated Tech Conference",
            "venue": "Updated Conference Hall",
            "category": "conference",
            "date_time": "2027-07-25T10:00:00Z",
            "ticket_price": "45.00",
            "seats_available": 180,
        }
        response = self.client.put(
            f"{self.events_url}{event['id']}/",
            update_payload,
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["name"], update_payload["name"])
        self.assertEqual(
            str(response.data["ticket_price"]), update_payload["ticket_price"]
        )

    def test_non_admin_cannot_delete_event_with_jwt(self):
        event = self._create_event_as_admin("EVT-104")
        self._authenticate(**self.user_data)
        response = self.client.delete(f"{self.events_url}{event['id']}/")
        self.assertIn(
            response.status_code,
            [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN],
        )

    def test_admin_can_delete_event_with_jwt(self):
        event = self._create_event_as_admin("EVT-105")
        response = self.client.delete(f"{self.events_url}{event['id']}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_non_admin_cannot_add_seats(self):
        event = self._create_event_as_admin("EVT-106")
        self._authenticate(**self.user_data)
        response = self.client.post(
            f"{self.events_url}{event['id']}/add-seats/",
            {"seats": 40},
            format="json",
        )
        self.assertIn(
            response.status_code,
            [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN],
        )

    def test_admin_can_add_seats(self):
        event = self._create_event_as_admin(
            "EVT-107", seats_available=80
        )
        response = self.client.post(
            f"{self.events_url}{event['id']}/add-seats/",
            {"seats": 40},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["seats_available"], 120)

    def test_add_seats_rejects_invalid_values(self):
        event = self._create_event_as_admin("EVT-111", seats_available=80)
        for seats in (0, -1, 1.5, "not-an-integer"):
            with self.subTest(seats=seats):
                response = self.client.post(
                    f"{self.events_url}{event['id']}/add-seats/",
                    {"seats": seats},
                    format="json",
                )
                self.assertEqual(
                    response.status_code, status.HTTP_400_BAD_REQUEST
                )
        event_response = self.client.get(
            f"{self.events_url}{event['id']}/"
        )
        self.assertEqual(event_response.data["seats_available"], 80)

    def test_unauthenticated_user_cannot_modify_events(self):
        event = self._create_event_as_admin("EVT-109")
        self.client.credentials()

        requests = [
            (
                "create",
                lambda: self.client.post(
                    self.events_url,
                    {
                        "event_code": "EVT-110",
                        "name": "Unauthenticated Event",
                        "venue": "Main Hall",
                        "category": "conference",
                        "date_time": "2027-05-10T10:00:00Z",
                        "ticket_price": "50.00",
                        "seats_available": 100,
                    },
                    format="json",
                ),
            ),
            (
                "update",
                lambda: self.client.put(
                    f"{self.events_url}{event['id']}/",
                    {
                        "event_code": event["event_code"],
                        "name": "Updated Test Event",
                        "venue": "Main Hall",
                        "category": "conference",
                        "date_time": "2027-05-10T10:00:00Z",
                        "ticket_price": "50.00",
                        "seats_available": 100,
                    },
                    format="json",
                ),
            ),
            (
                "delete",
                lambda: self.client.delete(
                    f"{self.events_url}{event['id']}/"
                ),
            ),
            (
                "add-seats",
                lambda: self.client.post(
                    f"{self.events_url}{event['id']}/add-seats/",
                    {"seats": 40},
                    format="json",
                ),
            ),
        ]
        for endpoint, request in requests:
            with self.subTest(endpoint=endpoint):
                response = request()
                self.assertIn(
                    response.status_code,
                    [
                        status.HTTP_401_UNAUTHORIZED,
                        status.HTTP_403_FORBIDDEN,
                    ],
                )
