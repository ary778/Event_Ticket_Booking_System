from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Booking
from .serializers import BookingCreateSerializer, BookingSerializer
from .services import cancel_booking, create_booking


class BookEventView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, event_id):
        request_serializer = BookingCreateSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        tickets = request_serializer.validated_data['tickets']

        booking = create_booking(request.user, event_id, tickets)

        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_201_CREATED,
        )


class MyBookingsView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        bookings = Booking.objects.filter(user=request.user)
        return Response(BookingSerializer(bookings, many=True).data)


class CancelBookingView(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, booking_id):
        booking = cancel_booking(booking_id, request.user)

        return Response(
            BookingSerializer(booking).data,
            status=status.HTTP_200_OK,
        )
